import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeIntentTranscript,
  parseVoiceIntent,
} from '../src/services/voiceIntentParser.ts';
import { formatTranscriptToRomanDisplay } from '../src/services/voiceQueryParser.ts';

test('parses SHOW_CART commands across Hinglish, English, and Devanagari', () => {
  for (const phrase of [
    'cart dikhao',
    'cart kholo',
    'show cart',
    'open my cart',
    'view cart',
    'कार्ट दिखाओ',
    'कार्ट खोलो',
  ]) {
    const parsed = parseVoiceIntent(phrase);
    assert.equal(parsed.type, 'SHOW_CART', `Expected SHOW_CART for "${phrase}"`);
    assert.equal(parsed.isNoiseOrEmpty, false);
  }
});

test('parses CLEAR_CART commands across Hinglish, English, and Devanagari', () => {
  for (const phrase of [
    'cart khali karo',
    'clear cart',
    'empty my cart',
    'sab hata do',
    'cart delete karo',
    'कार्ट खाली करो',
  ]) {
    const parsed = parseVoiceIntent(phrase);
    assert.equal(parsed.type, 'CLEAR_CART', `Expected CLEAR_CART for "${phrase}"`);
  }
});

test('parses UNDO commands', () => {
  for (const phrase of ['wapas karo', 'undo', 'pehle jaisa karo', 'वापस करो']) {
    const parsed = parseVoiceIntent(phrase);
    assert.equal(parsed.type, 'UNDO', `Expected UNDO for "${phrase}"`);
  }
});

test('parses REMOVE item commands in Hinglish, English, and Devanagari', () => {
  const r1 = parseVoiceIntent('pyaaz hata do');
  assert.equal(r1.type, 'REMOVE');
  assert.equal(r1.targetItemQuery, 'pyaaz');
  assert.ok(r1.targetParsedQuery?.canonicalConcepts.includes('onion'));

  const r2 = parseVoiceIntent('remove onion');
  assert.equal(r2.type, 'REMOVE');
  assert.equal(r2.targetItemQuery, 'onion');
  assert.ok(r2.targetParsedQuery?.canonicalConcepts.includes('onion'));

  const r3 = parseVoiceIntent('tamatar nikal do');
  assert.equal(r3.type, 'REMOVE');
  assert.ok(r3.targetParsedQuery?.canonicalConcepts.includes('tomato'));

  const r4 = parseVoiceIntent('प्याज़ हटा दो');
  assert.equal(r4.type, 'REMOVE');
  assert.ok(r4.targetParsedQuery?.canonicalConcepts.includes('onion'));
});

test('parses UPDATE_QTY pronoun, relative ek aur, and explicit item commands', () => {
  const u1 = parseVoiceIntent('isko 3 kar do');
  assert.equal(u1.type, 'UPDATE_QTY');
  assert.equal(u1.usesPronoun, true);
  assert.equal(u1.targetQuantity, 3);

  const u2 = parseVoiceIntent('isko 2 kilo kar do');
  assert.equal(u2.type, 'UPDATE_QTY');
  assert.equal(u2.usesPronoun, true);
  assert.equal(u2.targetQuantity, 2);
  assert.equal(u2.targetUnit, 'kg');
  assert.equal(u2.targetRequestedBaseAmount, 2000);
  assert.equal(u2.targetRequestedBaseUnit, 'g');

  const u3 = parseVoiceIntent('make it 2 kg');
  assert.equal(u3.type, 'UPDATE_QTY');
  assert.equal(u3.usesPronoun, true);
  assert.equal(u3.targetQuantity, 2);
  assert.equal(u3.targetUnit, 'kg');

  const u4 = parseVoiceIntent('ek aur');
  assert.equal(u4.type, 'UPDATE_QTY');
  assert.equal(u4.usesPronoun, true);
  assert.equal(u4.quantityDelta, 1);

  const u5 = parseVoiceIntent('एक और');
  assert.equal(u5.type, 'UPDATE_QTY');
  assert.equal(u5.quantityDelta, 1);

  const u6 = parseVoiceIntent('इसको 3 कर दो');
  assert.equal(u6.type, 'UPDATE_QTY');
  assert.equal(u6.usesPronoun, true);
  assert.equal(u6.targetQuantity, 3);

  const u7 = parseVoiceIntent('aloo 4 kar do');
  assert.equal(u7.type, 'UPDATE_QTY');
  assert.equal(u7.usesPronoun, false);
  assert.equal(u7.targetQuantity, 4);
  assert.ok(u7.targetParsedQuery?.canonicalConcepts.includes('potato'));

  const u8 = parseVoiceIntent('change to 5');
  assert.equal(u8.type, 'UPDATE_QTY');
  assert.equal(u8.usesPronoun, true);
  assert.equal(u8.targetQuantity, 5);
});

test('parses ADD commands without stealing mid-sentence multi-item searches', () => {
  const a1 = parseVoiceIntent('aur 2 packet doodh');
  assert.equal(a1.type, 'ADD');
  assert.equal(a1.parsedItems.length, 1);
  assert.equal(a1.parsedItems[0].quantityValue, 2);
  assert.ok(a1.parsedItems[0].canonicalConcepts.includes('milk'));

  const a2 = parseVoiceIntent('ek bread bhi');
  assert.equal(a2.type, 'ADD');
  assert.equal(a2.parsedItems.length, 1);
  assert.equal(a2.parsedItems[0].quantityValue, 1);
  assert.ok(a2.parsedItems[0].canonicalConcepts.includes('bread'));

  const a3 = parseVoiceIntent('add 2 eggs');
  assert.equal(a3.type, 'ADD');
  assert.equal(a3.parsedItems.length, 1);
  assert.equal(a3.parsedItems[0].quantityValue, 2);
  assert.ok(a3.parsedItems[0].canonicalConcepts.includes('egg'));

  const a4 = parseVoiceIntent('aur doodh daalo');
  assert.equal(a4.type, 'ADD');
  assert.ok(a4.parsedItems[0].canonicalConcepts.includes('milk'));

  // Mid-list "aur" must stay SEARCH with all 3 items preserved
  const s1 = parseVoiceIntent('1kg tamatar, aadha kilo pyaaz aur 2 packet doodh');
  assert.equal(s1.type, 'SEARCH');
  assert.equal(s1.parsedItems.length, 3);

  const s2 = parseVoiceIntent('1 kilo aloo');
  assert.equal(s2.type, 'SEARCH');
  assert.equal(s2.parsedItems.length, 1);
  assert.equal(s2.parsedItems[0].quantityValue, 1);
  assert.equal(s2.parsedItems[0].quantityUnit, 'kg');
});

test('rejects short or noise-only transcripts cleanly', () => {
  for (const noise of ['', ' ', 'a', 'hmm', 'uh uhh']) {
    const res = parseVoiceIntent(noise);
    assert.equal(res.isNoiseOrEmpty, true, `Expected noise rejection for "${noise}"`);
  }
  assert.ok(normalizeIntentTranscript('कार्ट दिखाओ').includes('cart'));
});

test('formats Devanagari speech transcripts into Roman Hinglish display text while leaving English untouched', () => {
  assert.equal(formatTranscriptToRomanDisplay('1 किलो आलू'), '1 kg aloo');
  assert.equal(formatTranscriptToRomanDisplay('१ किलो टमाटर'), '1 kg tamatar');
  assert.equal(formatTranscriptToRomanDisplay('इसको 3 कर दो'), 'isko 3 kar do');
  assert.equal(formatTranscriptToRomanDisplay('Tamatar 1 kg'), 'Tamatar 1 kg');
});
