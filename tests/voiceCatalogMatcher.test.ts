import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeUtteranceText,
  parsePackSize,
  parseVoiceQuery,
} from '../src/services/voiceQueryParser.ts';
import { rankCatalogItemsForParsedQuery } from '../src/services/voicePriceRanking.ts';
import type { CatalogueItem } from '../src/api-client/types.ts';

test('removes ek/do/teen stop-word bug and parses Hindi quantities cleanly', () => {
  const res1 = parseVoiceQuery('ek kilo aloo');
  assert.equal(res1.length, 1);
  assert.equal(res1[0].quantityValue, 1);
  assert.equal(res1[0].quantityUnit, 'kg');
  assert.equal(res1[0].requestedBaseAmount, 1000);
  assert.equal(res1[0].requestedBaseUnit, 'g');
  assert.ok(res1[0].canonicalConcepts.includes('potato'));

  const res2 = parseVoiceQuery('do packet doodh');
  assert.equal(res2.length, 1);
  assert.equal(res2[0].quantityValue, 2);
  assert.equal(res2[0].quantityUnit, 'pkt');
  assert.ok(res2[0].canonicalConcepts.includes('milk'));

  const res3 = parseVoiceQuery('teen darjan kela');
  assert.equal(res3.length, 1);
  assert.equal(res3[0].quantityValue, 36);
  assert.equal(res3[0].quantityUnit, 'pc');
  assert.ok(res3[0].canonicalConcepts.includes('banana'));
});

test('does not misread trailing verb "do" ("tamatar de do") as quantity 2', () => {
  const res = parseVoiceQuery('tamatar de do');
  assert.equal(res.length, 1);
  assert.equal(res[0].quantityValue, undefined);
  assert.ok(res[0].canonicalConcepts.includes('tomato'));
});

test('parses Hindi fractions aadha, paav, dedh, dhai, and differentiates paav weight vs bread pav', () => {
  const aadha = parseVoiceQuery('aadha kilo pyaaz')[0];
  assert.equal(aadha.quantityValue, 0.5);
  assert.equal(aadha.requestedBaseAmount, 500);
  assert.equal(aadha.requestedBaseUnit, 'g');
  assert.ok(aadha.canonicalConcepts.includes('onion'));

  const paav = parseVoiceQuery('paav dhaniya')[0];
  assert.equal(paav.quantityValue, 0.25);
  assert.equal(paav.requestedBaseAmount, 250);
  assert.equal(paav.requestedBaseUnit, 'g');
  assert.ok(paav.canonicalConcepts.includes('coriander'));

  const dedh = parseVoiceQuery('dedh litre doodh')[0];
  assert.equal(dedh.quantityValue, 1.5);
  assert.equal(dedh.requestedBaseAmount, 1500);
  assert.equal(dedh.requestedBaseUnit, 'ml');

  const dhai = parseVoiceQuery('dhai kilo atta')[0];
  assert.equal(dhai.quantityValue, 2.5);
  assert.equal(dhai.requestedBaseAmount, 2500);
  assert.equal(dhai.requestedBaseUnit, 'g');
  assert.ok(dhai.canonicalConcepts.includes('flour'));

  const pavBread = parseVoiceQuery('2 packet pav')[0];
  assert.equal(pavBread.quantityValue, 2);
  assert.equal(pavBread.quantityUnit, 'pkt');
  assert.ok(pavBread.canonicalConcepts.includes('bread'));
});

test('normalizes Devanagari numerals and words accurately', () => {
  assert.equal(normalizeUtteranceText('१ किलो टमाटर'), '1 kg टमाटर');

  const q1 = parseVoiceQuery('१ किलो टमाटर')[0];
  assert.equal(q1.quantityValue, 1);
  assert.equal(q1.quantityUnit, 'kg');
  assert.equal(q1.requestedBaseAmount, 1000);
  assert.ok(q1.canonicalConcepts.includes('tomato'));

  const q2 = parseVoiceQuery('एक किलो आलू')[0];
  assert.equal(q2.quantityValue, 1);
  assert.equal(q2.quantityUnit, 'kg');
  assert.ok(q2.canonicalConcepts.includes('potato'));
});

test('splits multi-item utterances across aur / and / , / &', () => {
  const items = parseVoiceQuery('1kg tamatar, aadha kilo pyaaz aur 2 packet doodh & 1 dozen anda');
  assert.equal(items.length, 4);

  assert.deepEqual(
    items.map((i) => ({ concepts: i.canonicalConcepts, qty: i.quantityValue, unit: i.quantityUnit })),
    [
      { concepts: ['tomato'], qty: 1, unit: 'kg' },
      { concepts: ['onion'], qty: 0.5, unit: 'kg' },
      { concepts: ['milk'], qty: 2, unit: 'pkt' },
      { concepts: ['egg'], qty: 12, unit: 'pc' },
    ]
  );
});

test('parsePackSize parses weight, volume, count, and packet units consistently', () => {
  assert.deepEqual(parsePackSize('500 g'), {
    rawUnit: '500 g',
    amount: 500,
    unit: 'g',
    baseAmount: 500,
    baseUnit: 'g',
    comparisonUnitLabel: 'kg',
    comparisonDivisor: 0.5,
  });
  assert.equal(parsePackSize('250ml').comparisonDivisor, 0.25);
  assert.equal(parsePackSize('1 L').comparisonUnitLabel, 'L');
});

test('prefers 500g pack or 2x250g pack over 1kg pack for "aadha kilo pyaaz"', () => {
  const parsed = parseVoiceQuery('aadha kilo pyaaz')[0];
  const catalog: CatalogueItem[] = [
    {
      id: 'onion-1kg',
      vendorId: 'v1',
      vendorName: 'Shop 1',
      vendorIsOpen: true,
      categoryId: 'veg',
      nameEn: 'Fresh Red Onion',
      unit: '1 kg',
      stepQuantity: 1,
      pricePaise: 3800,
      isInStock: true,
    },
    {
      id: 'onion-250g',
      vendorId: 'v2',
      vendorName: 'Shop 2',
      vendorIsOpen: true,
      categoryId: 'veg',
      nameEn: 'Fresh Red Onion',
      unit: '250 g',
      stepQuantity: 1,
      pricePaise: 1200,
      isInStock: true,
    },
    {
      id: 'onion-500g',
      vendorId: 'v3',
      vendorName: 'Shop 3',
      vendorIsOpen: true,
      categoryId: 'veg',
      nameEn: 'Fresh Red Onion',
      unit: '500 g',
      stepQuantity: 1,
      pricePaise: 2000,
      isInStock: true,
    },
  ];

  const ranked = rankCatalogItemsForParsedQuery(parsed, catalog);
  assert.equal(ranked.length, 3);
  assert.equal(ranked[0].item.id, 'onion-500g');
  assert.equal(ranked[0].recommendedPackCount, 1);
  assert.equal(ranked[1].item.id, 'onion-250g');
  assert.equal(ranked[1].recommendedPackCount, 2);
  assert.equal(ranked[2].item.id, 'onion-1kg');
  assert.equal(ranked[2].isOversizedPack, true);
});

test('retains unseeded/dynamic backend alias matches via matchScore passthrough', () => {
  const parsed = parseVoiceQuery('bedana')[0];
  const catalog: CatalogueItem[] = [
    {
      id: 'pomegranate-1',
      vendorId: 'v1',
      vendorName: 'Fruit Mart',
      vendorIsOpen: true,
      categoryId: 'fruits',
      nameEn: 'Fresh Pomegranate',
      unit: '1 kg',
      stepQuantity: 1,
      pricePaise: 14000,
      isInStock: true,
      matchScore: 0.9,
    },
    {
      id: 'unrelated-1',
      vendorId: 'v1',
      vendorName: 'Fruit Mart',
      vendorIsOpen: true,
      categoryId: 'fruits',
      nameEn: 'Fresh Mango',
      unit: '1 kg',
      stepQuantity: 1,
      pricePaise: 12000,
      isInStock: true,
    },
  ];

  const ranked = rankCatalogItemsForParsedQuery(parsed, catalog);
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].item.id, 'pomegranate-1');
  assert.ok(ranked[0].matchScore >= 4.0);
});
