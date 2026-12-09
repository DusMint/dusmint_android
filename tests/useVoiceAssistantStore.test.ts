import test from 'node:test';
import assert from 'node:assert/strict';
import type { CatalogueItem } from '../src/api-client/types.ts';
import {
  applyAddBasketToCart,
  applyAddItemToCart,
  applyInventoryEventToCart,
  applyReplaceCartWithItems,
  applySetCartItemQuantity,
  type CartInventoryAlert,
  type CartItem,
  type CartSnapshot,
  createCartSnapshot,
} from '../src/state/cartLogic.ts';
import {
  ALLOWED_VOICE_TRANSITIONS,
  canTransitionVoiceState,
  createVoiceAssistantStore,
  type VoiceAssistantCartAdapter,
  type VoiceAssistantDeps,
  type VoiceSearchDetailedResult,
} from '../src/state/voiceAssistantStoreCore.ts';
import { rankCatalogItemsForParsedQuery } from '../src/services/voicePriceRanking.ts';
import type { ExtractedQuery } from '../src/services/voiceQueryParser.ts';

function makeItem(
  partial: Partial<CatalogueItem> &
    Pick<CatalogueItem, 'id' | 'vendorId' | 'vendorName' | 'nameEn' | 'unit' | 'pricePaise'>
): CatalogueItem {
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

function createHarness(
  catalog: CatalogueItem[],
  options?: {
    searchHandler?: (parsed: ExtractedQuery) => Promise<VoiceSearchDetailedResult>;
    autoConfirmPrompts?: boolean;
  }
) {
  let cartItems: CartItem[] = [];
  let currentVendorId: string | null = null;
  let currentVendorName: string | null = null;
  let prevSnapshot: CartSnapshot | null = null;
  let cartInventoryAlerts: Record<string, CartInventoryAlert> = {};

  const logs: Array<{ spokenText: string; correctedText?: string | null; eventType?: string; wasAddedToCart: boolean }> = [];
  const haptics: Array<'add' | 'error'> = [];
  let navigatedToCartCount = 0;
  let shopSwitchPrompts = 0;
  let bulkPrompts = 0;
  let clearCartPrompts = 0;
  let priceChangePrompts = 0;
  let pendingConfirm: (() => void) | null = null;
  let pendingCancel: (() => void) | null = null;

  const cartAdapter: VoiceAssistantCartAdapter = {
    getState: () => ({
      items: cartItems,
      currentVendorId,
      currentVendorName,
    }),
    addItem: (item, qty = 1) => {
      const { result, nextState } = applyAddItemToCart(
        cartItems,
        currentVendorId,
        currentVendorName,
        item,
        qty
      );
      if (nextState) {
        prevSnapshot = createCartSnapshot(cartItems, currentVendorId, currentVendorName);
        cartItems = nextState.items;
        currentVendorId = nextState.currentVendorId;
        currentVendorName = nextState.currentVendorName;
      }
      return result;
    },
    addBasketItems: (entries) => {
      const { result, nextState } = applyAddBasketToCart(
        cartItems,
        currentVendorId,
        currentVendorName,
        entries
      );
      if (nextState) {
        prevSnapshot = createCartSnapshot(cartItems, currentVendorId, currentVendorName);
        cartItems = nextState.items;
        currentVendorId = nextState.currentVendorId;
        currentVendorName = nextState.currentVendorName;
      }
      return result;
    },
    replaceCartWithItem: (item, qty = 1) => {
      const next = applyReplaceCartWithItems(
        cartItems,
        currentVendorId,
        currentVendorName,
        [{ item, quantity: qty }],
        item.vendorId,
        item.vendorName || null
      );
      prevSnapshot = next.previousCartSnapshot ?? null;
      cartItems = next.items;
      currentVendorId = next.currentVendorId;
      currentVendorName = next.currentVendorName;
    },
    replaceCartWithItems: (entries, vendorId, vendorName) => {
      const next = applyReplaceCartWithItems(
        cartItems,
        currentVendorId,
        currentVendorName,
        entries,
        vendorId,
        vendorName
      );
      prevSnapshot = next.previousCartSnapshot ?? null;
      cartItems = next.items;
      currentVendorId = next.currentVendorId;
      currentVendorName = next.currentVendorName;
    },
    undoCartReplace: () => {
      if (!prevSnapshot) return false;
      cartItems = prevSnapshot.items;
      currentVendorId = prevSnapshot.currentVendorId;
      currentVendorName = prevSnapshot.currentVendorName;
      prevSnapshot = null;
      return true;
    },
    setItemQuantity: (itemId, qty, recordSnapshot = true) => {
      if (recordSnapshot) {
        prevSnapshot = createCartSnapshot(cartItems, currentVendorId, currentVendorName);
      }
      const next = applySetCartItemQuantity(
        cartItems,
        currentVendorId,
        currentVendorName,
        itemId,
        qty
      );
      cartItems = next.items;
      currentVendorId = next.currentVendorId;
      currentVendorName = next.currentVendorName;
    },
    removeItem: (itemId, recordSnapshot = false) => {
      if (recordSnapshot) {
        prevSnapshot = createCartSnapshot(cartItems, currentVendorId, currentVendorName);
      }
      const next = applySetCartItemQuantity(
        cartItems,
        currentVendorId,
        currentVendorName,
        itemId,
        0
      );
      cartItems = next.items;
      currentVendorId = next.currentVendorId;
      currentVendorName = next.currentVendorName;
    },
    clearCart: () => {
      prevSnapshot = createCartSnapshot(cartItems, currentVendorId, currentVendorName);
      cartItems = [];
      currentVendorId = null;
      currentVendorName = null;
    },
    syncInventoryChange: (vendorId, action, rawItem) => {
      const outcome = applyInventoryEventToCart(
        cartItems,
        cartInventoryAlerts,
        vendorId,
        action,
        rawItem
      );
      cartItems = outcome.items;
      cartInventoryAlerts = outcome.cartInventoryAlerts;
      return outcome.changedAlerts;
    },
  };

  const deps: VoiceAssistantDeps = {
    cart: cartAdapter,
    getActiveClusterId: () => 'cluster-1',
    searchItem:
      options?.searchHandler ||
      (async (parsed) => {
        const matches = rankCatalogItemsForParsedQuery(parsed, catalog);
        return { matches, alternatives: [], status: 'ok' };
      }),
    logVoiceEvent: (entry) => {
      logs.push({
        spokenText: entry.spokenText,
        correctedText: entry.correctedText,
        eventType: entry.eventType,
        wasAddedToCart: entry.wasAddedToCart,
      });
    },
    triggerHaptic: (kind) => haptics.push(kind),
    promptShopSwitch: ({ onConfirm, onCancel }) => {
      shopSwitchPrompts += 1;
      pendingConfirm = onConfirm;
      pendingCancel = onCancel;
      if (options?.autoConfirmPrompts) onConfirm();
    },
    promptBulkConfirm: ({ onConfirm, onCancel }) => {
      bulkPrompts += 1;
      pendingConfirm = onConfirm;
      pendingCancel = onCancel;
      if (options?.autoConfirmPrompts) onConfirm();
    },
    promptClearCart: ({ onConfirm, onCancel }) => {
      clearCartPrompts += 1;
      pendingConfirm = onConfirm;
      pendingCancel = onCancel;
      if (options?.autoConfirmPrompts) onConfirm();
    },
    promptPriceChangeConfirm: ({ onConfirm, onCancel }) => {
      priceChangePrompts += 1;
      pendingConfirm = onConfirm;
      pendingCancel = onCancel;
      if (options?.autoConfirmPrompts) onConfirm();
    },
    navigateToCart: () => {
      navigatedToCartCount += 1;
    },
  };

  const store = createVoiceAssistantStore(deps);

  return {
    store,
    getCart: () => ({ items: cartItems, currentVendorId, currentVendorName }),
    getLogs: () => logs,
    getHaptics: () => haptics,
    getCounts: () => ({
      navigatedToCartCount,
      shopSwitchPrompts,
      bulkPrompts,
      clearCartPrompts,
      priceChangePrompts,
    }),
    confirmPrompt: () => pendingConfirm?.(),
    cancelPrompt: () => pendingCancel?.(),
  };
}

test('enforces ALLOWED_VOICE_TRANSITIONS and ignores invalid state jumps', () => {
  assert.ok(ALLOWED_VOICE_TRANSITIONS.idle.includes('listening'));
  assert.equal(canTransitionVoiceState('idle', 'awaitingShopSwitch'), false);
  assert.equal(canTransitionVoiceState('listening', 'showingResults'), false);

  const { store } = createHarness([]);
  assert.equal(store.getState().status, 'idle');
  assert.equal(store.getState().transitionTo('awaitingShopSwitch'), false);
  assert.equal(store.getState().status, 'idle');

  assert.equal(store.getState().startListening(), true);
  assert.equal(store.getState().status, 'listening');
  assert.equal(store.getState().transitionTo('showingResults'), false);
  assert.equal(store.getState().status, 'listening');
});

test('walks through the 5-step multi-turn conversation scenario end-to-end', async () => {
  const catalog: CatalogueItem[] = [
    makeItem({ id: 'aloo-a', vendorId: 'shop-a', vendorName: 'Apna Fresh', nameEn: 'Fresh Potato', unit: '1 kg', pricePaise: 3000 }),
    makeItem({ id: 'aloo-b', vendorId: 'shop-b', vendorName: 'Metro Mart', nameEn: 'Fresh Potato', unit: '1 kg', pricePaise: 3400 }),
    makeItem({ id: 'doodh-a', vendorId: 'shop-a', vendorName: 'Apna Fresh', nameEn: 'Amul Taaza Milk', unit: '500 ml', pricePaise: 2800 }),
    makeItem({ id: 'pyaaz-a', vendorId: 'shop-a', vendorName: 'Apna Fresh', nameEn: 'Red Onion', unit: '1 kg', pricePaise: 3800 }),
  ];

  const harness = createHarness(catalog);
  const { store } = harness;

  // Step 1: "1 kilo aloo" -> auto-adds Shop A potato
  await store.getState().submitTranscript({ transcript: '1 kilo aloo', confidence: 0.92, source: 'voice' });
  assert.equal(store.getState().timeline.length, 1);
  assert.equal(harness.getCart().currentVendorId, 'shop-a');
  assert.equal(harness.getCart().items[0].item.id, 'aloo-a');
  assert.equal(harness.getCart().items[0].quantity, 1);

  // Step 2: "aur 2 packet doodh" -> added seamlessly from same Shop A
  await store.getState().submitTranscript({ transcript: 'aur 2 packet doodh', confidence: 0.9, source: 'voice' });
  assert.equal(store.getState().timeline.length, 2); // appended, never overwritten!
  assert.equal(harness.getCart().items.length, 2);
  const milkLine = harness.getCart().items.find((c) => c.item.id === 'doodh-a');
  assert.equal(milkLine?.quantity, 2);

  // Step 3: "isko 3 kar do" -> updates lastFocusedItem (milk) qty to 3 with Undo toast
  await store.getState().submitTranscript({ transcript: 'isko 3 kar do', confidence: 0.91, source: 'voice' });
  assert.equal(store.getState().timeline.length, 3);
  const milkAfter = harness.getCart().items.find((c) => c.item.id === 'doodh-a');
  assert.equal(milkAfter?.quantity, 3);
  assert.equal(store.getState().undoToast?.canUndo, true);

  // Step 4: "pyaaz hata do" -> gracefully handles absent item or removes when present
  // First add onion then remove it so we verify actual cart removal + undo
  harness.store.getState().addResultToCart({ item: catalog[3], storeName: 'Apna Fresh' }, 1);
  assert.equal(harness.getCart().items.length, 3);
  await store.getState().submitTranscript({ transcript: 'pyaaz hata do', confidence: 0.89, source: 'voice' });
  assert.equal(store.getState().timeline.length, 4);
  assert.equal(
    harness.getCart().items.some((c) => c.item.id === 'pyaaz-a'),
    false
  );

  // Step 5: "cart dikhao" -> opens Cart screen without placing an order
  await store.getState().submitTranscript({ transcript: 'cart dikhao', confidence: 0.95, source: 'voice' });
  assert.equal(store.getState().timeline.length, 5);
  assert.equal(harness.getCounts().navigatedToCartCount, 1);
  store.getState().dismissUndoToast();
});

test('triggers single-shop conflict warning when adding from another shop and restores snapshot on Undo', async () => {
  const shopAAloo = makeItem({
    id: 'aloo-a',
    vendorId: 'shop-a',
    vendorName: 'Shop A',
    nameEn: 'Fresh Potato',
    unit: '1 kg',
    pricePaise: 3000,
  });
  const shopBDoodh = makeItem({
    id: 'doodh-b',
    vendorId: 'shop-b',
    vendorName: 'Shop B',
    nameEn: 'Amul Taaza Milk',
    unit: '500 ml',
    pricePaise: 2900,
  });

  const harness = createHarness([shopAAloo, shopBDoodh]);
  await harness.store.getState().submitTranscript({ transcript: '1 kilo aloo', source: 'voice' });
  assert.equal(harness.getCart().currentVendorId, 'shop-a');

  // Shop A does not have milk; only Shop B has milk -> must NOT clear Shop A silently
  await harness.store.getState().submitTranscript({ transcript: 'aur 2 packet doodh', source: 'voice' });
  assert.equal(harness.getCounts().shopSwitchPrompts, 1);
  assert.equal(harness.store.getState().status, 'awaitingShopSwitch');
  // Cart MUST still hold Shop A until confirmed!
  assert.equal(harness.getCart().currentVendorId, 'shop-a');

  // Confirm replacement -> switches to Shop B; then undoLast restores Shop A!
  harness.confirmPrompt();
  assert.equal(harness.getCart().currentVendorId, 'shop-b');
  assert.equal(harness.getCart().items[0].item.id, 'doodh-b');
  assert.equal(harness.getCart().items[0].quantity, 2);

  const undone = harness.store.getState().undoLast();
  assert.equal(undone, true);
  assert.equal(harness.getCart().currentVendorId, 'shop-a');
  assert.equal(harness.getCart().items[0].item.id, 'aloo-a');
  harness.store.getState().dismissUndoToast();
});

test('gates low confidence (<0.55) via awaitingFix, while allowing Android -1 confidence', async () => {
  const aloo = makeItem({
    id: 'aloo-a',
    vendorId: 'shop-a',
    vendorName: 'Shop A',
    nameEn: 'Fresh Potato',
    unit: '1 kg',
    pricePaise: 3000,
  });
  const harness = createHarness([aloo]);

  await harness.store.getState().submitTranscript({
    transcript: '1 kilo aloo',
    confidence: 0.3,
    source: 'voice',
  });
  assert.equal(harness.store.getState().status, 'awaitingFix');
  assert.equal(harness.store.getState().timeline[0].status, 'low_confidence');
  assert.equal(harness.getCart().items.length, 0);

  // Android confidence = -1 (unavailable) should NOT be blocked
  await harness.store.getState().submitTranscript({
    transcript: '1 kilo aloo',
    confidence: -1,
    source: 'voice',
  });
  assert.equal(harness.getCart().items.length, 1);
  harness.store.getState().dismissUndoToast();
});

test('supports word-pill replaceToken on a single turn, slow-internet retry, disambiguation, and realtime alerts', async () => {
  const taaza = makeItem({ id: 'm1', vendorId: 'shop-a', vendorName: 'Dairy Hub', nameEn: 'Amul Taaza Milk', unit: '500 ml', pricePaise: 2700 });
  const gold = makeItem({ id: 'm2', vendorId: 'shop-a', vendorName: 'Dairy Hub', nameEn: 'Amul Gold Milk', unit: '1 L', pricePaise: 6600 });
  const aloo = makeItem({ id: 'a1', vendorId: 'shop-a', vendorName: 'Dairy Hub', nameEn: 'Fresh Potato', unit: '1 kg', pricePaise: 3000 });

  let failSearch = true;
  const harness = createHarness([taaza, gold, aloo], {
    searchHandler: async (parsed) => {
      if (failSearch) {
        return {
          matches: [],
          alternatives: [],
          status: 'timeout',
          errorMessage: 'Slow internet connection. Please retry.',
        };
      }
      return {
        matches: rankCatalogItemsForParsedQuery(parsed, [taaza, gold, aloo]),
        alternatives: [],
        status: 'ok',
      };
    },
  });

  // 1. Slow internet >4s timeout keeps transcript and transitions to awaitingFix -> retry recovers
  await harness.store.getState().submitTranscript({ transcript: '1 kilo alo', source: 'voice' });
  const failedTurn = harness.store.getState().timeline[0];
  assert.equal(failedTurn.status, 'slow_internet');
  assert.equal(harness.store.getState().status, 'awaitingFix');

  failSearch = false;
  await harness.store.getState().retryTurn(failedTurn.id);
  assert.equal(harness.store.getState().timeline.length, 1);

  // 2. Word-pill edit replaces only that turn and logs correction pair
  await harness.store.getState().replaceToken(failedTurn.id, 2, 'aloo');
  assert.equal(harness.store.getState().timeline[0].correctedTranscript, '1 kilo aloo');
  assert.ok(harness.getLogs().some((l) => l.eventType === 'correction' && l.correctedText === '1 kilo aloo'));
  assert.equal(harness.getCart().items[0].item.id, 'a1');

  // 3. Generic "doodh" triggers DisambiguationStrip instead of blind auto-add
  await harness.store.getState().submitTranscript({ transcript: 'doodh', source: 'voice' });
  assert.equal(harness.store.getState().status, 'awaitingDisambiguation');
  const turn2 = harness.store.getState().timeline[1];
  assert.equal(turn2.status, 'disambiguation');
  assert.ok((turn2.results.disambiguationOptions?.length || 0) >= 2);

  // 4. Realtime inventory OOS update disables shown option and raises cart alert on carted item
  harness.store.getState().applyInventoryEvent('shop-a', 'updated', {
    id: 'a1',
    in_stock: false,
  });
  const afterOosTurn = harness.store.getState().timeline[0];
  assert.equal(afterOosTurn.results.realtimeFlags['a1']?.isOutOfStock, true);
  assert.equal(harness.store.getState().cartAlerts['a1']?.type, 'oos');

  // 5. resetConversation clears timeline while leaving cart untouched
  harness.store.getState().resetConversation();
  assert.equal(harness.store.getState().timeline.length, 0);
  assert.equal(harness.getCart().items.length, 1);
  harness.store.getState().dismissUndoToast();
});

test('guards CLEAR_CART, qty > 5, price drift, Add All shop switch, and notify_request logging', async () => {
  const alooA = makeItem({ id: 'aloo-a', vendorId: 'shop-a', vendorName: 'Shop A', nameEn: 'Fresh Potato', unit: '1 kg', pricePaise: 3000 });
  const doodhA = makeItem({ id: 'doodh-a', vendorId: 'shop-a', vendorName: 'Shop A', nameEn: 'Amul Taaza Milk', unit: '500 ml', pricePaise: 2800 });
  const onionB = makeItem({ id: 'onion-b', vendorId: 'shop-b', vendorName: 'Shop B', nameEn: 'Red Onion', unit: '1 kg', pricePaise: 3600 });
  const alooB = makeItem({ id: 'aloo-b', vendorId: 'shop-b', vendorName: 'Shop B', nameEn: 'Fresh Potato', unit: '1 kg', pricePaise: 3100 });

  const harness = createHarness([alooA, doodhA, onionB, alooB]);
  const { store } = harness;

  // Multi-item utterance builds ranked baskets cleanly
  await store.getState().submitTranscript({ transcript: '1kg aloo aur 1kg pyaaz', source: 'voice' });
  const multiTurn = store.getState().timeline[0];
  assert.equal(multiTurn.status, 'results');
  const bestBasket = multiTurn.results.multiBaskets?.[0];
  assert.ok(bestBasket);
  assert.equal(bestBasket.vendorId, 'shop-b');

  // Seed cart with Shop A, then tap "Add All" for Shop B -> prompts once, switches on confirm, restores on undo
  store.getState().addResultToCart({ item: doodhA, storeName: 'Shop A' }, 1);
  const switchedImmediately = store.getState().addBasketShopToCart(bestBasket);
  assert.equal(switchedImmediately, false);
  assert.equal(harness.getCounts().shopSwitchPrompts, 1);
  harness.confirmPrompt();
  assert.equal(harness.getCart().currentVendorId, 'shop-b');
  assert.equal(harness.getCart().items.length, 2);

  assert.equal(store.getState().undoLast(), true);
  assert.equal(harness.getCart().currentVendorId, 'shop-a');
  assert.equal(harness.getCart().items[0].item.id, 'doodh-a');

  // qty > 5 must prompt confirmation first (not auto-add)
  await store.getState().submitTranscript({ transcript: '8 kilo aloo', source: 'voice' });
  assert.equal(harness.getCounts().bulkPrompts, 1);
  harness.cancelPrompt();
  assert.equal(
    harness.getCart().items.some((ci) => ci.item.id === 'aloo-a'),
    false
  );

  // Price drift confirmation guard
  store.getState().applyInventoryEvent('shop-a', 'updated', { id: 'aloo-a', price: 35 });
  store.getState().addResultToCart({ item: { ...alooA, pricePaise: 3500 }, storeName: 'Shop A' }, 1, {
    priceChangedSinceShown: true,
  });
  assert.equal(harness.getCounts().priceChangePrompts, 1);
  harness.cancelPrompt();

  // CLEAR_CART always triggers confirm dialog before wiping cart
  await store.getState().submitTranscript({ transcript: 'cart khali karo', source: 'voice' });
  assert.equal(harness.getCounts().clearCartPrompts, 1);
  assert.equal(harness.getCart().items.length, 1);
  harness.confirmPrompt();
  assert.equal(harness.getCart().items.length, 0);

  // Notify missing item logs notify_request & flags turn
  await store.getState().submitTranscript({ transcript: 'avocado chahiye', source: 'voice' });
  const missTurn = store.getState().timeline[store.getState().timeline.length - 1];
  assert.equal(missTurn.status, 'no_result');
  store.getState().notifyMissingItem(missTurn.id, 'avocado');
  assert.ok(harness.getLogs().some((l) => l.eventType === 'notify_request'));
  assert.equal(
    store.getState().timeline[store.getState().timeline.length - 1].results.notifySent,
    true
  );

  store.getState().dismissUndoToast();
});
