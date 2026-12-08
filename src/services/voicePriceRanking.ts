import type { CatalogueItem, VendorShop } from '../api-client/types';
import {
  calculateSimilarity,
  type ComparisonUnitLabel,
  type ExtractedQuery,
  MULTILINGUAL_SYNONYMS,
  parsePackSize,
  scorePackCompatibility,
} from './voiceQueryParser';

export interface MatchedCatalogItem {
  item: CatalogueItem;
  storeName: string;
  vendorIsOpen: boolean;
  distanceKm: number;
  deliveryTimeMins: number;
  matchScore: number;
  recommendedPackCount: number;
  isOversizedPack: boolean;
}

export interface StorePriceOption {
  item: CatalogueItem;
  storeName: string;
  distanceKm: number;
  deliveryTimeMins: number;
  priceRupees: number;
  unitPriceRupees: number;
  unitPriceLabel: ComparisonUnitLabel;
  unitPriceDisplay: string;
  recommendedPackCount: number;
  mrpRupees?: number;
  discountPercent: number;
  savingsVsCompetitorRupees: number;
  isLowestPrice: boolean;
}

export interface PriceComparisonResult {
  winner: StorePriceOption;
  competitors: StorePriceOption[];
  totalStoresCount: number;
  searchQuery: string;
  productName: string;
  requestedQuantityStr?: string;
}

export interface UtteranceComparisonResult {
  results: PriceComparisonResult[];
  unmatchedQueries: string[];
}

/**
 * Pure ranking helper operating on catalog items and optional vendor metadata.
 * Excludes out-of-stock SKUs and closed shops, scores Hinglish/Devanagari synonyms + typos,
 * and boosts matching pack sizes ("aadha kilo" prefers 500g / 2x250g over 1kg).
 */
export function rankCatalogItemsForParsedQuery(
  parsed: ExtractedQuery,
  allItems: CatalogueItem[],
  vendorMap?: Map<string, VendorShop>,
  fallbackShops: VendorShop[] = []
): MatchedCatalogItem[] {
  if (!parsed.cleanedQuery && parsed.canonicalConcepts.length === 0) {
    return [];
  }

  const results: MatchedCatalogItem[] = [];

  for (const item of allItems) {
    if (item.isInStock === false) continue;

    const liveVendor = vendorMap?.get(item.vendorId);
    const fallbackShop = fallbackShops.find(
      (s) => s.id === item.vendorId || s.shopName === item.vendorName
    );
    const vendorIsOpen = item.vendorIsOpen ?? liveVendor?.isOpen ?? fallbackShop?.isOpen ?? true;
    if (vendorIsOpen === false) continue;

    const nameEn = (item.nameEn || '').toLowerCase();
    const nameHi = (item.nameHi || '').toLowerCase();
    const vendorName = item.vendorName || liveVendor?.shopName || fallbackShop?.shopName || 'Local Store';

    let textScore = 0;

    for (const token of parsed.tokens) {
      if (nameEn.includes(token)) textScore += 3.0;
      if (nameHi.includes(token)) textScore += 3.0;
    }

    for (const concept of parsed.canonicalConcepts) {
      const synonyms = MULTILINGUAL_SYNONYMS[concept] || [];
      if (nameEn.includes(concept)) textScore += 4.0;
      if (nameHi.includes(concept)) textScore += 4.0;

      for (const syn of synonyms) {
        if (nameEn.includes(syn) || nameHi.includes(syn)) {
          textScore += 3.5;
          break;
        }
      }
    }

    const words = `${nameEn} ${nameHi}`.split(/\s+/).filter(Boolean);
    for (const token of parsed.tokens) {
      if (token.length < 3) continue;
      for (const w of words) {
        const sim = calculateSimilarity(token, w);
        if (sim >= 0.8) {
          textScore += sim * 2.0;
        }
      }
    }

    const backendScore =
      typeof item.matchScore === 'number' && item.matchScore > 0 ? item.matchScore * 5.0 : 0;

    if (textScore >= 1.5 || backendScore >= 1.25) {
      const packCompat = scorePackCompatibility(parsed, item.unit);
      const distanceKm =
        item.vendorDistanceKm ?? liveVendor?.distanceKm ?? fallbackShop?.distanceKm ?? 0.4;
      const deliveryTimeMins =
        item.deliveryTimeMins ?? liveVendor?.deliveryTimeMins ?? fallbackShop?.deliveryTimeMins ?? 12;
      const effectiveBaseScore =
        textScore > 0 && backendScore > 0
          ? Math.max(textScore, backendScore) + Math.min(textScore, backendScore) * 0.25
          : Math.max(textScore, backendScore);

      results.push({
        item,
        storeName: vendorName,
        vendorIsOpen,
        distanceKm,
        deliveryTimeMins,
        matchScore: effectiveBaseScore + packCompat.scoreDelta,
        recommendedPackCount: packCompat.recommendedPackCount,
        isOversizedPack: packCompat.isOversized,
      });
    }
  }

  return results.sort((a, b) => b.matchScore - a.matchScore);
}

/**
 * Normalizes unit prices (₹/kg, ₹/L, ₹/pc, ₹/pkt), excludes closed/out-of-stock stores,
 * avoids synthetic MRP fabrication, and sorts cheapest per-unit option first.
 */
export function buildPriceComparisonFromMatches(
  query: string,
  matches: MatchedCatalogItem[],
  requestedQuantityStr?: string
): PriceComparisonResult | null {
  if (!matches || matches.length === 0) {
    return null;
  }

  const activeMatches = matches.filter(
    (m) => m.item.isInStock !== false && m.vendorIsOpen !== false
  );
  if (activeMatches.length === 0) {
    return null;
  }

  const fittingMatches = activeMatches.filter((m) => !m.isOversizedPack);
  const pool =
    requestedQuantityStr && fittingMatches.length > 0 ? fittingMatches : activeMatches;

  const options: StorePriceOption[] = pool.map((m) => {
    const priceRupees = Math.round(m.item.pricePaise / 100);
    const pack = parsePackSize(m.item.unit);
    const divisor = pack.comparisonDivisor > 0 ? pack.comparisonDivisor : 1;
    const unitPriceRupees = Math.round(priceRupees / divisor);
    const unitPriceLabel = pack.comparisonUnitLabel;
    const unitPriceDisplay = `₹${unitPriceRupees}/${unitPriceLabel}`;

    const realMrpRupees =
      m.item.mrpPaise != null && m.item.mrpPaise > m.item.pricePaise
        ? Math.round(m.item.mrpPaise / 100)
        : undefined;
    const discountPercent =
      realMrpRupees !== undefined && realMrpRupees > priceRupees
        ? Math.round(((realMrpRupees - priceRupees) / realMrpRupees) * 100)
        : 0;

    return {
      item: m.item,
      storeName: m.storeName,
      distanceKm: m.distanceKm,
      deliveryTimeMins: m.deliveryTimeMins,
      priceRupees,
      unitPriceRupees,
      unitPriceLabel,
      unitPriceDisplay,
      recommendedPackCount: m.recommendedPackCount || 1,
      mrpRupees: realMrpRupees,
      discountPercent,
      savingsVsCompetitorRupees: 0,
      isLowestPrice: false,
    };
  });

  options.sort((a, b) => {
    if (a.unitPriceRupees !== b.unitPriceRupees) {
      return a.unitPriceRupees - b.unitPriceRupees;
    }
    if (a.priceRupees !== b.priceRupees) {
      return a.priceRupees - b.priceRupees;
    }
    return a.deliveryTimeMins - b.deliveryTimeMins;
  });

  const winner = options[0];
  winner.isLowestPrice = true;

  const competitors = options.slice(1);
  if (competitors.length > 0) {
    const sameUnitCompetitors = competitors.filter(
      (c) => c.unitPriceLabel === winner.unitPriceLabel
    );
    const comparable = sameUnitCompetitors.length > 0 ? sameUnitCompetitors : competitors;
    const highestCompetitorUnitPrice = Math.max(...comparable.map((c) => c.unitPriceRupees));
    winner.savingsVsCompetitorRupees = Math.max(
      0,
      highestCompetitorUnitPrice - winner.unitPriceRupees
    );
  } else if (winner.mrpRupees !== undefined && winner.mrpRupees > winner.priceRupees) {
    winner.savingsVsCompetitorRupees = winner.mrpRupees - winner.priceRupees;
  }

  return {
    winner,
    competitors,
    totalStoresCount: options.length,
    searchQuery: query,
    productName: winner.item.nameEn,
    requestedQuantityStr,
  };
}
