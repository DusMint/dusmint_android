import AsyncStorage from '@react-native-async-storage/async-storage';
import { dusmintApi } from '../api-client';
import type { CatalogueItem, VendorShop } from '../api-client/types';
import { DUMMY_PRODUCTS, LOCAL_SHOPS, resolveProductVendor } from '../screens/home/data/homeData';
import { useAuthStore } from '../state/useAuthStore';
import { useLocationStore } from '../state/useLocationStore';
import {
  type ExtractedQuery,
  parseSingleVoiceClause,
  parseVoiceQuery,
} from './voiceQueryParser';
import { type MatchedCatalogItem, rankCatalogItemsForParsedQuery } from './voicePriceRanking';

export {
  calculateLevenshteinDistance,
  calculateSimilarity,
  MULTILINGUAL_SYNONYMS,
  normalizeUtteranceText,
  parsePackSize,
  parseSingleVoiceClause,
  parseVoiceQuery,
  scorePackCompatibility,
  splitMultiItemUtterance,
} from './voiceQueryParser';
export type { ExtractedQuery, PackCompatibilityResult, ParsedPackSize } from './voiceQueryParser';
export { rankCatalogItemsForParsedQuery } from './voicePriceRanking';
export type { MatchedCatalogItem } from './voicePriceRanking';

const VOICE_USER_KEY_STORAGE = 'dusmint-voice-user-key';
const MAX_CONTEXTUAL_VOCAB = 40;
let cachedAnonUserKey: string | null = null;

/**
 * Resolves a stable user identifier for distinct-user voice learning logs.
 */
export async function getVoiceUserKey(): Promise<string> {
  const authUserId = useAuthStore.getState().user?.id;
  if (authUserId) return authUserId;
  if (cachedAnonUserKey) return cachedAnonUserKey;

  try {
    const existing = await AsyncStorage.getItem(VOICE_USER_KEY_STORAGE);
    if (existing) {
      cachedAnonUserKey = existing;
      return existing;
    }
    const generated = `anon-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    await AsyncStorage.setItem(VOICE_USER_KEY_STORAGE, generated);
    cachedAnonUserKey = generated;
    return generated;
  } catch {
    return 'anon-fallback';
  }
}

/**
 * Loads up to ~40 top live product names and open store/brand names from the active cluster
 * to feed into speech recognition contextualStrings.
 */
export async function loadContextualVocabulary(clusterId?: string): Promise<string[]> {
  const seen = new Set<string>();
  const vocab: string[] = [];

  const pushTerm = (raw?: string | null) => {
    const clean = (raw || '').trim();
    if (clean.length < 2) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    vocab.push(clean);
  };

  let items: CatalogueItem[] = [];
  let vendors: VendorShop[] = [];

  try {
    const [liveItems, liveVendors] = await Promise.all([
      dusmintApi.getAllItems().catch(() => []),
      clusterId ? dusmintApi.getVendors(clusterId).catch(() => []) : Promise.resolve([]),
    ]);
    items = Array.isArray(liveItems) ? liveItems : [];
    vendors = Array.isArray(liveVendors) ? liveVendors : [];
  } catch {
    // Fall back safely
  }

  const openVendorIds = new Set(
    vendors.filter((v) => v.isOpen !== false).map((v) => v.id)
  );

  for (const item of items) {
    if (vocab.length >= MAX_CONTEXTUAL_VOCAB) break;
    if (item.isInStock === false) continue;
    if (openVendorIds.size > 0 && !openVendorIds.has(item.vendorId)) continue;
    pushTerm(item.nameEn);
    if (item.nameHi && item.nameHi.toLowerCase() !== item.nameEn.toLowerCase()) {
      pushTerm(item.nameHi);
    }
  }

  for (const v of vendors) {
    if (vocab.length >= MAX_CONTEXTUAL_VOCAB) break;
    if (v.isOpen !== false) {
      pushTerm(v.shopName);
    }
  }

  if (vocab.length === 0) {
    for (const p of DUMMY_PRODUCTS) {
      if (vocab.length >= MAX_CONTEXTUAL_VOCAB) break;
      pushTerm(p.name);
    }
    for (const s of LOCAL_SHOPS) {
      if (vocab.length >= MAX_CONTEXTUAL_VOCAB) break;
      if (s.isOpen !== false) pushTerm(s.shopName);
    }
  }

  return vocab.slice(0, MAX_CONTEXTUAL_VOCAB);
}

/**
 * Logs voice searches (zero results & cart conversions) non-blockingly for the learning loop.
 */
export function reportVoiceQueryLog(params: {
  spokenText: string;
  normalizedText?: string;
  matchedItemId?: string | null;
  wasAddedToCart: boolean;
  clusterId?: string | null;
}): void {
  const spoken = (params.spokenText || '').trim();
  if (!spoken) return;

  const parsed = parseVoiceQuery(spoken)[0] || parseSingleVoiceClause(spoken);
  const normalized =
    (params.normalizedText || parsed.cleanedQuery || spoken).trim().toLowerCase();

  void (async () => {
    try {
      const userId = await getVoiceUserKey();
      await dusmintApi.logVoiceQuery({
        spokenText: spoken,
        normalizedText: normalized,
        matchedItemId: params.matchedItemId ?? null,
        wasAddedToCart: params.wasAddedToCart,
        clusterId: params.clusterId ?? null,
        userId,
      });
    } catch {
      // Never affect UX
    }
  })();
}

/**
 * Fetches candidate catalog items from cluster search (preferred), full items endpoint,
 * or local fallback products, then ranks them against the parsed clause.
 */
export async function matchCatalogItemsForParsedQuery(
  parsed: ExtractedQuery
): Promise<MatchedCatalogItem[]> {
  if (!parsed.cleanedQuery && parsed.canonicalConcepts.length === 0) {
    return [];
  }

  const clusterId = useLocationStore.getState().currentCluster?.clusterId;
  const vendorMap = new Map<string, VendorShop>();
  let candidateItems: CatalogueItem[] = [];

  if (clusterId) {
    try {
      const vendors = await dusmintApi.getVendors(clusterId);
      for (const v of vendors || []) {
        vendorMap.set(v.id, v);
      }
    } catch {
      // Ignore vendor metadata failure
    }
  }

  // 1. Prefer backend cluster search endpoint with canonical/cleaned query
  if (clusterId) {
    const searchTerms = Array.from(
      new Set([parsed.cleanedQuery, ...parsed.canonicalConcepts].filter(Boolean))
    );
    try {
      const batches = await Promise.all(
        searchTerms.slice(0, 3).map((term) => dusmintApi.searchItems(clusterId, term))
      );
      const deduped = new Map<string, CatalogueItem>();
      for (const list of batches) {
        for (const item of list || []) {
          deduped.set(item.id, item);
        }
      }
      candidateItems = Array.from(deduped.values());
    } catch {
      // Fall back to getAllItems
    }
  }

  // 2. Fallback to live full catalog if cluster search returned empty
  if (candidateItems.length === 0) {
    try {
      const live = await dusmintApi.getAllItems();
      if (live && live.length > 0) {
        candidateItems = live;
      }
    } catch {
      // Fall back to local catalog
    }
  }

  // 3. Final fallback to bundled DUMMY_PRODUCTS + LOCAL_SHOPS
  if (candidateItems.length === 0) {
    candidateItems = DUMMY_PRODUCTS.map((p) => {
      const shop = resolveProductVendor(p);
      return {
        id: p.id,
        vendorId: shop.id,
        vendorName: shop.shopName,
        vendorIsOpen: shop.isOpen,
        vendorDistanceKm: shop.distanceKm,
        deliveryTimeMins: shop.deliveryTimeMins,
        categoryId: p.category,
        nameEn: p.name,
        nameHi: undefined,
        unit: p.quantityLabel,
        stepQuantity: 1,
        pricePaise: p.price * 100,
        mrpPaise: p.mrp * 100,
        photoUrl: p.imageUrl,
        isInStock: p.inStock,
      };
    });
  }

  return rankCatalogItemsForParsedQuery(parsed, candidateItems, vendorMap, LOCAL_SHOPS);
}

/**
 * Matches catalog items for a single-item query string (or primary clause of a sentence).
 */
export async function matchCatalogItems(queryText: string): Promise<MatchedCatalogItem[]> {
  const parsedList = parseVoiceQuery(queryText);
  const primary = parsedList[0] || parseSingleVoiceClause(queryText);
  return matchCatalogItemsForParsedQuery(primary);
}
