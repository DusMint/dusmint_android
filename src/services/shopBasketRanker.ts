import type { CatalogueItem } from '../api-client/types';
import {
  buildPriceComparisonFromMatches,
  type MatchedCatalogItem,
  type StorePriceOption,
} from './voicePriceRanking';
import { type ExtractedQuery, parsePackSize } from './voiceQueryParser';

export interface BasketItemSearchSlot {
  parsedItem: ExtractedQuery;
  matches: MatchedCatalogItem[];
  status: 'matched' | 'zero_results' | 'failed';
  errorMessage?: string;
  alternatives?: CatalogueItem[];
}

export interface BasketShopMatchedLine {
  slotIndex: number;
  requestedLabel: string;
  option: StorePriceOption;
  quantity: number;
  lineTotalPaise: number;
}

export interface ShopBasketOption {
  vendorId: string;
  storeName: string;
  distanceKm: number;
  deliveryTimeMins: number;
  isCartShop: boolean;
  hasAllItems: boolean;
  matchedCount: number;
  totalRequestedCount: number;
  totalPaise: number;
  totalRupees: number;
  matchedLines: BasketShopMatchedLine[];
  missingItems: string[];
  badgeLabel?: 'Current Cart Shop' | 'Lowest Basket';
}

function formatRequestedLabel(parsedItem: ExtractedQuery): string {
  const raw = parsedItem.cleanedQuery || parsedItem.rawQuery;
  if (!raw) return 'Item';
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

/**
 * Determines how many packs of a given SKU satisfy a spoken quantity/unit request.
 * Handles weight/volume sub-packs (e.g. "aadha kilo" on 250g -> 2) as well as packet/count asks
 * ("2 packet doodh" on a "500 ml" pouch -> 2).
 */
export function resolveRequestedPackUnits(
  parsedItem: ExtractedQuery,
  match: MatchedCatalogItem
): number {
  if (match.recommendedPackCount > 1) {
    return match.recommendedPackCount;
  }

  const reqVal = parsedItem.quantityValue;
  const reqUnit = parsedItem.quantityUnit;
  if (typeof reqVal === 'number' && Number.isFinite(reqVal) && reqVal > 0) {
    if (reqUnit === 'pkt' || reqUnit === 'pc' || !reqUnit) {
      return Math.max(1, Math.round(reqVal));
    }
    const skuPack = parsePackSize(match.item.unit);
    if (
      parsedItem.requestedBaseAmount &&
      parsedItem.requestedBaseUnit &&
      skuPack.baseUnit === parsedItem.requestedBaseUnit &&
      skuPack.baseAmount > 0
    ) {
      return Math.max(1, Math.round(parsedItem.requestedBaseAmount / skuPack.baseAmount));
    }
  }

  return 1;
}

function selectBestShopOptionForSlot(
  parsedItem: ExtractedQuery,
  shopMatches: MatchedCatalogItem[]
): { option: StorePriceOption; quantity: number } | null {
  const comparison = buildPriceComparisonFromMatches(
    parsedItem.rawQuery,
    shopMatches,
    parsedItem.quantityStr
  );
  if (!comparison) return null;

  const candidates = [comparison.winner, ...comparison.competitors];
  let best: { option: StorePriceOption; quantity: number; costPaise: number } | null = null;

  for (const opt of candidates) {
    const matchedRecord =
      shopMatches.find((m) => m.item.id === opt.item.id) || shopMatches[0];
    const quantity = resolveRequestedPackUnits(parsedItem, matchedRecord);
    const costPaise = opt.item.pricePaise * quantity;

    if (
      !best ||
      opt.unitPriceRupees < best.option.unitPriceRupees ||
      (opt.unitPriceRupees === best.option.unitPriceRupees && costPaise < best.costPaise)
    ) {
      best = { option: opt, quantity, costPaise };
    }
  }

  return best ? { option: best.option, quantity: best.quantity } : null;
}

/**
 * Aggregates parallel item search slots into ranked single-shop baskets.
 * Rules:
 *  1. If `cartVendorId` is set and has >= 1 matched item, rank it first as "Current Cart Shop".
 *  2. Rank shops with ALL requested items ahead of partial shops.
 *  3. Within each tier, sort cheapest total basket cost first.
 */
export function rankShopBaskets(
  slots: BasketItemSearchSlot[],
  cartVendorId?: string | null
): ShopBasketOption[] {
  const totalRequestedCount = slots.length;
  if (totalRequestedCount === 0) return [];

  const vendorMeta = new Map<
    string,
    { storeName: string; distanceKm: number; deliveryTimeMins: number }
  >();

  for (const slot of slots) {
    for (const m of slot.matches) {
      if (m.item.isInStock === false || m.vendorIsOpen === false) continue;
      if (!vendorMeta.has(m.item.vendorId)) {
        vendorMeta.set(m.item.vendorId, {
          storeName: m.storeName,
          distanceKm: m.distanceKm,
          deliveryTimeMins: m.deliveryTimeMins,
        });
      }
    }
  }

  const baskets: ShopBasketOption[] = [];

  for (const [vendorId, meta] of vendorMeta.entries()) {
    const matchedLines: BasketShopMatchedLine[] = [];
    const missingItems: string[] = [];

    slots.forEach((slot, slotIndex) => {
      const shopMatches = slot.matches.filter(
        (m) =>
          m.item.vendorId === vendorId &&
          m.item.isInStock !== false &&
          m.vendorIsOpen !== false
      );

      if (shopMatches.length === 0) {
        missingItems.push(formatRequestedLabel(slot.parsedItem));
        return;
      }

      const chosen = selectBestShopOptionForSlot(slot.parsedItem, shopMatches);
      if (!chosen) {
        missingItems.push(formatRequestedLabel(slot.parsedItem));
        return;
      }

      matchedLines.push({
        slotIndex,
        requestedLabel: formatRequestedLabel(slot.parsedItem),
        option: chosen.option,
        quantity: chosen.quantity,
        lineTotalPaise: chosen.option.item.pricePaise * chosen.quantity,
      });
    });

    if (matchedLines.length === 0) continue;

    const totalPaise = matchedLines.reduce((sum, l) => sum + l.lineTotalPaise, 0);
    const hasAllItems = matchedLines.length === totalRequestedCount;
    const isCartShop = Boolean(cartVendorId && vendorId === cartVendorId);

    baskets.push({
      vendorId,
      storeName: meta.storeName,
      distanceKm: meta.distanceKm,
      deliveryTimeMins: meta.deliveryTimeMins,
      isCartShop,
      hasAllItems,
      matchedCount: matchedLines.length,
      totalRequestedCount,
      totalPaise,
      totalRupees: Math.round(totalPaise / 100),
      matchedLines,
      missingItems,
    });
  }

  baskets.sort((a, b) => {
    if (a.isCartShop !== b.isCartShop) {
      return a.isCartShop ? -1 : 1;
    }
    if (a.hasAllItems !== b.hasAllItems) {
      return a.hasAllItems ? -1 : 1;
    }
    if (a.matchedCount !== b.matchedCount) {
      return b.matchedCount - a.matchedCount;
    }
    if (a.totalPaise !== b.totalPaise) {
      return a.totalPaise - b.totalPaise;
    }
    return a.deliveryTimeMins - b.deliveryTimeMins;
  });

  let markedLowestFull = false;
  for (const basket of baskets) {
    if (basket.isCartShop) {
      basket.badgeLabel = 'Current Cart Shop';
    } else if (!markedLowestFull && basket.hasAllItems) {
      basket.badgeLabel = 'Lowest Basket';
      markedLowestFull = true;
    }
  }

  return baskets;
}
