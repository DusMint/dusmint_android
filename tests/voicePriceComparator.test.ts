import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVoiceQuery } from '../src/services/voiceQueryParser.ts';
import {
  buildPriceComparisonFromMatches,
  rankCatalogItemsForParsedQuery,
} from '../src/services/voicePriceRanking.ts';
import type { CatalogueItem } from '../src/api-client/types.ts';

test('compares by normalized ₹/kg so 1kg @ ₹42 beats 250g @ ₹15 (₹60/kg)', () => {
  const parsed = parseVoiceQuery('tamatar')[0];
  const catalog: CatalogueItem[] = [
    {
      id: 'small-250g',
      vendorId: 'shop-a',
      vendorName: 'Mini Mart',
      vendorIsOpen: true,
      categoryId: 'veg',
      nameEn: 'Desi Tomato',
      unit: '250 g',
      stepQuantity: 1,
      pricePaise: 1500, // ₹15 for 250g -> ₹60/kg
      isInStock: true,
    },
    {
      id: 'pack-1kg',
      vendorId: 'shop-b',
      vendorName: 'Mandi Fresh',
      vendorIsOpen: true,
      categoryId: 'veg',
      nameEn: 'Desi Tomato',
      unit: '1 kg',
      stepQuantity: 1,
      pricePaise: 4200, // ₹42 for 1kg -> ₹42/kg
      mrpPaise: 5000,
      isInStock: true,
    },
  ];

  const matches = rankCatalogItemsForParsedQuery(parsed, catalog);
  const result = buildPriceComparisonFromMatches('tamatar', matches);

  assert.ok(result);
  assert.equal(result.winner.item.id, 'pack-1kg');
  assert.equal(result.winner.priceRupees, 42);
  assert.equal(result.winner.unitPriceRupees, 42);
  assert.equal(result.winner.unitPriceDisplay, '₹42/kg');
  assert.equal(result.winner.mrpRupees, 50);
  assert.equal(result.winner.discountPercent, 16);

  assert.equal(result.competitors.length, 1);
  assert.equal(result.competitors[0].item.id, 'small-250g');
  assert.equal(result.competitors[0].unitPriceRupees, 60);
  assert.equal(result.competitors[0].unitPriceDisplay, '₹60/kg');
  assert.equal(result.winner.savingsVsCompetitorRupees, 18);
});

test('never synthesizes fake 1.25x MRP when mrpPaise is missing', () => {
  const parsed = parseVoiceQuery('pyaaz')[0];
  const catalog: CatalogueItem[] = [
    {
      id: 'no-mrp',
      vendorId: 'shop-a',
      vendorName: 'Kisan Sabzi',
      vendorIsOpen: true,
      categoryId: 'veg',
      nameEn: 'Fresh Onion',
      unit: '1 kg',
      stepQuantity: 1,
      pricePaise: 4000,
      isInStock: true,
    },
  ];

  const matches = rankCatalogItemsForParsedQuery(parsed, catalog);
  const result = buildPriceComparisonFromMatches('pyaaz', matches);

  assert.ok(result);
  assert.equal(result.winner.mrpRupees, undefined);
  assert.equal(result.winner.discountPercent, 0);
  assert.equal(result.winner.savingsVsCompetitorRupees, 0);
});

test('excludes closed shops and out-of-stock items completely', () => {
  const parsed = parseVoiceQuery('1kg aloo')[0];
  const catalog: CatalogueItem[] = [
    {
      id: 'closed-cheap',
      vendorId: 'shop-closed',
      vendorName: 'Closed Store',
      vendorIsOpen: false,
      categoryId: 'veg',
      nameEn: 'Fresh Potato',
      unit: '1 kg',
      stepQuantity: 1,
      pricePaise: 1000,
      isInStock: true,
    },
    {
      id: 'oos-cheap',
      vendorId: 'shop-open-1',
      vendorName: 'No Stock Store',
      vendorIsOpen: true,
      categoryId: 'veg',
      nameEn: 'Fresh Potato',
      unit: '1 kg',
      stepQuantity: 1,
      pricePaise: 1200,
      isInStock: false,
    },
    {
      id: 'open-valid',
      vendorId: 'shop-open-2',
      vendorName: 'Shree Kirana',
      vendorIsOpen: true,
      categoryId: 'veg',
      nameEn: 'Fresh Potato',
      unit: '1 kg',
      stepQuantity: 1,
      pricePaise: 2600,
      isInStock: true,
    },
  ];

  const matches = rankCatalogItemsForParsedQuery(parsed, catalog);
  const result = buildPriceComparisonFromMatches('1kg aloo', matches, parsed.quantityStr);

  assert.ok(result);
  assert.equal(result.totalStoresCount, 1);
  assert.equal(result.winner.item.id, 'open-valid');
  assert.equal(result.winner.unitPriceDisplay, '₹26/kg');
});
