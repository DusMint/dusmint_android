import test from 'node:test';
import assert from 'node:assert/strict';
import type { CatalogueItem } from '../src/api-client/types.ts';
import {
  type BasketItemSearchSlot,
  rankShopBaskets,
} from '../src/services/shopBasketRanker.ts';
import { rankCatalogItemsForParsedQuery } from '../src/services/voicePriceRanking.ts';
import { parseVoiceQuery } from '../src/services/voiceQueryParser.ts';

function makeItem(partial: Partial<CatalogueItem> & Pick<CatalogueItem, 'id' | 'vendorId' | 'nameEn' | 'unit' | 'pricePaise'>): CatalogueItem {
  return {
    categoryId: 'groceries',
    stepQuantity: 1,
    isInStock: true,
    vendorIsOpen: true,
    deliveryTimeMins: 10,
    vendorDistanceKm: 0.4,
    ...partial,
  };
}

test('ranks all-items shop above cheaper partial shop with missing items', () => {
  const catalog: CatalogueItem[] = [
    // Shop A (Full basket: Aloo ₹32 + Pyaaz ₹20 + Doodh 2x₹28 = ₹108)
    makeItem({ id: 'a-aloo', vendorId: 'shop-a', vendorName: 'Apna Mart', nameEn: 'Fresh Potato', unit: '1 kg', pricePaise: 3200 }),
    makeItem({ id: 'a-pyaaz', vendorId: 'shop-a', vendorName: 'Apna Mart', nameEn: 'Red Onion', unit: '500 g', pricePaise: 2000 }),
    makeItem({ id: 'a-doodh', vendorId: 'shop-a', vendorName: 'Apna Mart', nameEn: 'Amul Taaza Milk', unit: '500 ml', pricePaise: 2800 }),
    // Shop B (Cheaper on aloo+pyaaz = ₹44, but missing doodh!)
    makeItem({ id: 'b-aloo', vendorId: 'shop-b', vendorName: 'Sasta Sabzi', nameEn: 'Fresh Potato', unit: '1 kg', pricePaise: 2600 }),
    makeItem({ id: 'b-pyaaz', vendorId: 'shop-b', vendorName: 'Sasta Sabzi', nameEn: 'Red Onion', unit: '500 g', pricePaise: 1800 }),
    // Shop C (Also full basket, more expensive than Shop A)
    makeItem({ id: 'c-aloo', vendorId: 'shop-c', vendorName: 'Metro Needs', nameEn: 'Fresh Potato', unit: '1 kg', pricePaise: 4000 }),
    makeItem({ id: 'c-pyaaz', vendorId: 'shop-c', vendorName: 'Metro Needs', nameEn: 'Red Onion', unit: '500 g', pricePaise: 2500 }),
    makeItem({ id: 'c-doodh', vendorId: 'shop-c', vendorName: 'Metro Needs', nameEn: 'Amul Taaza Milk', unit: '500 ml', pricePaise: 3000 }),
  ];

  const parsedItems = parseVoiceQuery('1kg aloo, aadha kilo pyaaz aur 2 packet doodh');
  assert.equal(parsedItems.length, 3);

  const slots: BasketItemSearchSlot[] = parsedItems.map((parsedItem) => ({
    parsedItem,
    matches: rankCatalogItemsForParsedQuery(parsedItem, catalog),
    status: 'matched',
  }));

  const ranked = rankShopBaskets(slots, null);
  assert.equal(ranked.length, 3);

  // Cheapest complete basket (Shop A) comes first
  assert.equal(ranked[0].vendorId, 'shop-a');
  assert.equal(ranked[0].hasAllItems, true);
  assert.equal(ranked[0].totalRupees, 108);
  assert.equal(ranked[0].badgeLabel, 'Lowest Basket');
  assert.deepEqual(ranked[0].missingItems, []);

  // Pricier complete basket (Shop C) beats partial cheaper shop (Shop B)
  assert.equal(ranked[1].vendorId, 'shop-c');
  assert.equal(ranked[1].hasAllItems, true);
  assert.equal(ranked[1].totalRupees, 125);

  // Partial shop (Shop B) shows missing item clearly
  assert.equal(ranked[2].vendorId, 'shop-b');
  assert.equal(ranked[2].hasAllItems, false);
  assert.equal(ranked[2].matchedCount, 2);
  assert.deepEqual(ranked[2].missingItems, ['Doodh']);
});

test('ranks active cart shop first with Current Cart Shop badge even if missing an item', () => {
  const catalog: CatalogueItem[] = [
    // Cart Shop B has Aloo only
    makeItem({ id: 'b-aloo', vendorId: 'shop-b', vendorName: 'Kirana Corner', nameEn: 'Fresh Potato', unit: '1 kg', pricePaise: 3500 }),
    // Shop A has both Aloo and Onion cheaper
    makeItem({ id: 'a-aloo', vendorId: 'shop-a', vendorName: 'Apna Mart', nameEn: 'Fresh Potato', unit: '1 kg', pricePaise: 3000 }),
    makeItem({ id: 'a-pyaaz', vendorId: 'shop-a', vendorName: 'Apna Mart', nameEn: 'Red Onion', unit: '1 kg', pricePaise: 3200 }),
  ];

  const parsedItems = parseVoiceQuery('1kg aloo aur 1kg pyaaz');
  const slots: BasketItemSearchSlot[] = parsedItems.map((parsedItem) => ({
    parsedItem,
    matches: rankCatalogItemsForParsedQuery(parsedItem, catalog),
    status: 'matched',
  }));

  const ranked = rankShopBaskets(slots, 'shop-b');
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].vendorId, 'shop-b');
  assert.equal(ranked[0].isCartShop, true);
  assert.equal(ranked[0].badgeLabel, 'Current Cart Shop');
  assert.deepEqual(ranked[0].missingItems, ['Pyaaz']);

  assert.equal(ranked[1].vendorId, 'shop-a');
  assert.equal(ranked[1].hasAllItems, true);
  assert.equal(ranked[1].badgeLabel, 'Lowest Basket');
});
