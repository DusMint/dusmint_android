import { create, type StoreApi, type UseBoundStore } from 'zustand';
import type { CatalogueItem, VoiceLogEventType } from '../api-client/types';
import type { AddItemResult, BatchCartEntry, CartInventoryAlert, CartItem } from './cartLogic';
import {
  type BasketItemSearchSlot,
  rankShopBaskets,
  resolveRequestedPackUnits,
  type ShopBasketOption,
} from '../services/shopBasketRanker';
import { parseVoiceIntent, type VoiceIntentType } from '../services/voiceIntentParser';
import {
  buildPriceComparisonFromMatches,
  type MatchedCatalogItem,
  type PriceComparisonResult,
  type StorePriceOption,
} from '../services/voicePriceRanking';
import {
  calculateSimilarity,
  type ExtractedQuery,
  formatTranscriptToRomanDisplay,
  MULTILINGUAL_SYNONYMS,
  normalizeUtteranceText,
  parsePackSize,
} from '../services/voiceQueryParser';

export type VoiceAssistantStatus =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'showingResults'
  | 'awaitingFix'
  | 'awaitingDisambiguation'
  | 'awaitingShopSwitch';

export const ALLOWED_VOICE_TRANSITIONS: Record<
  VoiceAssistantStatus,
  readonly VoiceAssistantStatus[]
> = {
  idle: ['listening', 'processing'],
  listening: ['processing', 'awaitingFix', 'idle'],
  processing: ['showingResults', 'awaitingDisambiguation', 'awaitingFix', 'awaitingShopSwitch', 'idle'],
  showingResults: [
    'listening',
    'processing',
    'awaitingFix',
    'awaitingDisambiguation',
    'awaitingShopSwitch',
    'idle',
  ],
  awaitingFix: ['listening', 'processing', 'idle'],
  awaitingDisambiguation: [
    'showingResults',
    'processing',
    'awaitingShopSwitch',
    'listening',
    'idle',
  ],
  awaitingShopSwitch: ['showingResults', 'listening', 'idle'],
};

export function canTransitionVoiceState(
  from: VoiceAssistantStatus,
  to: VoiceAssistantStatus
): boolean {
  if (from === to) return true;
  return ALLOWED_VOICE_TRANSITIONS[from].includes(to);
}

export interface VoiceToken {
  index: number;
  text: string;
  edited?: boolean;
}

export interface DisambiguationOption {
  id: string;
  item: CatalogueItem;
  storeName: string;
  priceRupees: number;
  unitPriceDisplay: string;
  packLabel: string;
  quantity: number;
  isCartShop: boolean;
}

export interface FocusedItemRef {
  itemId: string;
  vendorId: string;
  vendorName: string;
  name: string;
  unitLabel?: string;
  pricePaise: number;
  mrpPaise?: number;
  imageUrl?: string;
}

export type VoiceTurnStatus =
  | 'processing'
  | 'results'
  | 'disambiguation'
  | 'no_result'
  | 'slow_internet'
  | 'low_confidence'
  | 'noise_rejected'
  | 'command_applied';

export interface RealtimeItemFlag {
  isOutOfStock?: boolean;
  priceChangedSinceShown?: boolean;
  updatedPricePaise?: number;
}

export interface VoiceTurnResults {
  singleComparison?: PriceComparisonResult | null;
  singleRequestedQuantity?: number;
  multiBaskets?: ShopBasketOption[];
  disambiguationOptions?: DisambiguationOption[];
  disambiguationTitle?: string;
  disambiguationKind?: 'add' | 'remove';
  noResultAlternatives?: CatalogueItem[];
  unmatchedQueries?: string[];
  commandSummary?: string;
  notifySent?: boolean;
  realtimeFlags: Record<string, RealtimeItemFlag>;
}

export interface VoiceTurn {
  id: string;
  transcript: string;
  correctedTranscript?: string;
  tokens: VoiceToken[];
  parsedItems: ExtractedQuery[];
  results: VoiceTurnResults;
  status: VoiceTurnStatus;
  intentType?: VoiceIntentType;
  source: 'voice' | 'text' | 'chip';
  confidence: number;
  errorMessage?: string;
  createdAt: number;
}

export interface UndoToastState {
  visible: boolean;
  message: string;
  canUndo: boolean;
  createdAt: number;
}

export interface VoiceSearchDetailedResult {
  matches: MatchedCatalogItem[];
  alternatives: CatalogueItem[];
  status: 'ok' | 'timeout' | 'network_error';
  errorMessage?: string;
}

export interface VoiceAssistantCartAdapter {
  getState: () => {
    items: CartItem[];
    currentVendorId: string | null;
    currentVendorName: string | null;
  };
  addItem: (item: CatalogueItem, quantity?: number) => AddItemResult;
  addBasketItems: (entries: BatchCartEntry[]) => AddItemResult;
  replaceCartWithItem: (item: CatalogueItem, quantity?: number) => void;
  replaceCartWithItems: (
    entries: BatchCartEntry[],
    vendorId?: string | null,
    vendorName?: string | null
  ) => void;
  undoCartReplace: () => boolean;
  setItemQuantity: (itemId: string, quantity: number, recordUndoSnapshot?: boolean) => void;
  removeItem: (itemId: string, recordUndoSnapshot?: boolean) => void;
  clearCart: () => void;
  syncInventoryChange: (
    vendorId: string,
    action: 'added' | 'updated' | 'deleted',
    rawItem: Record<string, unknown>
  ) => CartInventoryAlert[];
}

export interface VoiceAssistantDeps {
  cart: VoiceAssistantCartAdapter;
  getActiveClusterId: () => string | undefined;
  searchItem: (
    parsed: ExtractedQuery,
    options: { preferVendorId?: string | null; timeoutMs: number; includeAlternatives: boolean }
  ) => Promise<VoiceSearchDetailedResult>;
  logVoiceEvent: (params: {
    spokenText: string;
    normalizedText?: string;
    correctedText?: string | null;
    eventType?: VoiceLogEventType;
    matchedItemId?: string | null;
    wasAddedToCart: boolean;
    clusterId?: string | null;
  }) => void;
  triggerHaptic: (kind: 'add' | 'error') => void;
  promptShopSwitch: (params: {
    previousShopName: string;
    newShopName: string;
    existingItems: CartItem[];
    onConfirm: () => void;
    onCancel: () => void;
  }) => void;
  promptBulkConfirm: (params: {
    itemName: string;
    quantity: number;
    onConfirm: () => void;
    onCancel: () => void;
  }) => void;
  promptClearCart: (params: { onConfirm: () => void; onCancel: () => void }) => void;
  promptPriceChangeConfirm: (params: {
    itemName: string;
    newPriceRupees: number;
    onConfirm: () => void;
    onCancel: () => void;
  }) => void;
  navigateToCart: () => void;
  stopSpeechIfListening?: () => void;
}

export interface SubmitTranscriptOptions {
  transcript: string;
  confidence?: number;
  source?: 'voice' | 'text' | 'chip';
}

export interface VoiceAssistantState {
  status: VoiceAssistantStatus;
  timeline: VoiceTurn[];
  activeTurnId: string | null;
  partialTranscript: string;
  lastFocusedItem: FocusedItemRef | null;
  undoToast: UndoToastState | null;
  cartAlerts: Record<string, CartInventoryAlert>;

  transitionTo: (nextStatus: VoiceAssistantStatus) => boolean;
  startListening: () => boolean;
  cancelListening: () => void;
  setPartialTranscript: (text: string) => void;
  submitTranscript: (params: SubmitTranscriptOptions) => Promise<void>;
  replaceToken: (turnId: string, tokenIndex: number, newText: string) => Promise<void>;
  retryTurn: (turnId: string) => Promise<void>;
  selectDisambiguationOption: (turnId: string, option: DisambiguationOption) => void;
  addResultToCart: (
    option: Pick<StorePriceOption, 'item' | 'storeName'>,
    quantity?: number,
    options?: { silentToastLabel?: string; priceChangedSinceShown?: boolean }
  ) => boolean;
  addBasketShopToCart: (basket: ShopBasketOption) => boolean;
  notifyMissingItem: (turnId: string, rawQuery: string) => void;
  undoLast: () => boolean;
  dismissUndoToast: () => void;
  dismissCartAlert: (itemId?: string) => void;
  resetConversation: () => void;
  applyInventoryEvent: (
    vendorId: string,
    action: 'added' | 'updated' | 'deleted',
    rawItem: Record<string, unknown>
  ) => void;
}

const MAX_AUTO_EXECUTE_QTY = 5;
const MIN_VOICE_CONFIDENCE = 0.55;
const UNDO_TOAST_DURATION_MS = 5000;

export function tokenizeTranscriptForPills(transcript: string): VoiceToken[] {
  const displayReady = formatTranscriptToRomanDisplay(transcript);
  return displayReady
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word, index) => ({ index, text: word }));
}

function buildItemFocusedRef(item: CatalogueItem, storeName?: string): FocusedItemRef {
  return {
    itemId: item.id,
    vendorId: item.vendorId,
    vendorName: storeName || item.vendorName || 'Local Store',
    name: item.nameEn,
    unitLabel: item.unit,
    pricePaise: item.pricePaise,
    mrpPaise: item.mrpPaise,
    imageUrl: item.photoUrl,
  };
}

function findMatchingCartItems(query: ExtractedQuery | undefined, rawText: string, cartItems: CartItem[]): CartItem[] {
  if (cartItems.length === 0) return [];
  const norm = normalizeUtteranceText(rawText);
  const concepts = new Set(query?.canonicalConcepts || []);
  const queryTokens = (query?.tokens && query.tokens.length > 0 ? query.tokens : norm.split(/\s+/)).filter(
    Boolean
  );

  const scored = cartItems
    .map((ci) => {
      const nameEn = (ci.item.nameEn || '').toLowerCase();
      const nameHi = (ci.item.nameHi || '').toLowerCase();
      let score = 0;

      for (const tok of queryTokens) {
        if (nameEn.includes(tok) || nameHi.includes(tok)) {
          score += 3;
        } else {
          for (const word of `${nameEn} ${nameHi}`.split(/\s+/).filter(Boolean)) {
            if (calculateSimilarity(tok, word) >= 0.78) {
              score += 2;
            }
          }
        }
      }

      for (const concept of concepts) {
        const syns = MULTILINGUAL_SYNONYMS[concept] || [];
        if (nameEn.includes(concept) || nameHi.includes(concept)) {
          score += 4;
        } else if (syns.some((s) => nameEn.includes(s) || nameHi.includes(s))) {
          score += 3.5;
        }
      }

      return { ci, score };
    })
    .filter((x) => x.score >= 2.0)
    .sort((a, b) => b.score - a.score);

  return scored.map((s) => s.ci);
}

/**
 * Detects generic queries like "doodh" that hit distinct product variants/brands
 * (so we show DisambiguationStrip instead of auto-adding a random brand).
 * Competing shops selling the exact same product title & pack size stay in SingleItemResultCard.
 */
export function detectAmbiguousVariants(
  parsedItem: ExtractedQuery,
  matches: MatchedCatalogItem[],
  cartVendorId?: string | null
): DisambiguationOption[] {
  if (matches.length < 2) return [];

  const active = matches.filter((m) => m.item.isInStock !== false && m.vendorIsOpen !== false);
  if (active.length < 2) return [];

  const topScore = active[0].matchScore;
  const nearTop = active.filter((m) => topScore - m.matchScore <= 3.5);
  if (nearTop.length < 2) return [];

  const variantMap = new Map<string, DisambiguationOption>();
  for (const m of nearTop) {
    const key = `${m.item.nameEn.trim().toLowerCase()}::${(m.item.unit || '').trim().toLowerCase()}`;
    const pack = parsePackSize(m.item.unit);
    const divisor = pack.comparisonDivisor > 0 ? pack.comparisonDivisor : 1;
    const priceRupees = Math.round(m.item.pricePaise / 100);
    const unitPriceRupees = Math.round(priceRupees / divisor);
    const isCartShop = Boolean(cartVendorId && m.item.vendorId === cartVendorId);

    const candidate: DisambiguationOption = {
      id: m.item.id,
      item: m.item,
      storeName: m.storeName,
      priceRupees,
      unitPriceDisplay: `₹${unitPriceRupees}/${pack.comparisonUnitLabel}`,
      packLabel: m.item.unit || '1 unit',
      quantity: resolveRequestedPackUnits(parsedItem, m),
      isCartShop,
    };

    const existing = variantMap.get(key);
    if (!existing) {
      variantMap.set(key, candidate);
    } else if (
      (candidate.isCartShop && !existing.isCartShop) ||
      (candidate.isCartShop === existing.isCartShop && candidate.priceRupees < existing.priceRupees)
    ) {
      variantMap.set(key, candidate);
    }
  }

  const distinct = Array.from(variantMap.values());
  const isSpecificRequest =
    parsedItem.tokens.length >= 2 && parsedItem.requestedBaseAmount !== undefined;

  if (distinct.length >= 2 && !isSpecificRequest) {
    return distinct.slice(0, 5);
  }
  return [];
}

function prioritizeCartShopComparison(
  parsedItem: ExtractedQuery,
  matches: MatchedCatalogItem[],
  cartVendorId?: string | null
): PriceComparisonResult | null {
  const baseComp = buildPriceComparisonFromMatches(
    parsedItem.rawQuery,
    matches,
    parsedItem.quantityStr
  );
  if (!baseComp) return null;
  if (!cartVendorId) return baseComp;

  const cartShopMatches = matches.filter((m) => m.item.vendorId === cartVendorId);
  if (cartShopMatches.length === 0 || baseComp.winner.item.vendorId === cartVendorId) {
    return baseComp;
  }

  const cartComp = buildPriceComparisonFromMatches(
    parsedItem.rawQuery,
    cartShopMatches,
    parsedItem.quantityStr
  );
  if (!cartComp) return baseComp;

  const allOptions = [baseComp.winner, ...baseComp.competitors];
  const preferred = cartComp.winner;
  const remaining = allOptions.filter((o) => o.item.id !== preferred.item.id);
  return {
    ...baseComp,
    winner: preferred,
    competitors: remaining,
  };
}

export function createVoiceAssistantStore(
  deps: VoiceAssistantDeps
): UseBoundStore<StoreApi<VoiceAssistantState>> {
  let toastTimer: ReturnType<typeof setTimeout> | null = null;
  let turnSeq = 0;

  const nextTurnId = (): string => {
    turnSeq += 1;
    return `vturn-${Date.now()}-${turnSeq}`;
  };

  const clearToastTimer = () => {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
  };

  return create<VoiceAssistantState>((set, get) => {
    const showUndoToast = (message: string, canUndo: boolean = true) => {
      clearToastTimer();
      set({
        undoToast: {
          visible: true,
          message,
          canUndo,
          createdAt: Date.now(),
        },
      });
      toastTimer = setTimeout(() => {
        set({ undoToast: null });
      }, UNDO_TOAST_DURATION_MS);
    };

    const upsertTurn = (turn: VoiceTurn, replaceExisting: boolean) => {
      set((state) => {
        if (replaceExisting) {
          const exists = state.timeline.some((t) => t.id === turn.id);
          if (exists) {
            return {
              timeline: state.timeline.map((t) => (t.id === turn.id ? turn : t)),
              activeTurnId: turn.id,
            };
          }
        }
        return {
          timeline: [...state.timeline, turn],
          activeTurnId: turn.id,
        };
      });
    };

    const executeSearchAndResolve = async (
      turnId: string,
      transcript: string,
      confidence: number,
      source: 'voice' | 'text' | 'chip',
      replaceExistingTurn: boolean,
      correctedFromTranscript?: string
    ) => {
      const intent = parseVoiceIntent(transcript);
      const tokens = tokenizeTranscriptForPills(transcript);
      const clusterId = deps.getActiveClusterId();

      // 1. Noise / under 2 chars rejection
      if (intent.isNoiseOrEmpty) {
        const turn: VoiceTurn = {
          id: turnId,
          transcript: correctedFromTranscript || transcript,
          correctedTranscript: correctedFromTranscript ? transcript : undefined,
          tokens,
          parsedItems: [],
          results: {
            commandSummary: "Didn't catch that clearly. Please speak again or edit a word.",
            realtimeFlags: {},
          },
          status: 'noise_rejected',
          source,
          confidence,
          errorMessage: "Didn't catch that clearly. Tap the mic and speak again.",
          createdAt: Date.now(),
        };
        upsertTurn(turn, replaceExistingTurn);
        deps.triggerHaptic('error');
        get().transitionTo('awaitingFix');
        return;
      }

      // 2. Low STT confidence guard (NOTE: -1 on Android means score unavailable -> allow)
      if (source === 'voice' && confidence >= 0 && confidence < MIN_VOICE_CONFIDENCE) {
        const turn: VoiceTurn = {
          id: turnId,
          transcript: correctedFromTranscript || transcript,
          correctedTranscript: correctedFromTranscript ? transcript : undefined,
          tokens,
          parsedItems: intent.parsedItems,
          results: {
            commandSummary: 'Voice confidence was low. Tap any word below to edit and search.',
            realtimeFlags: {},
          },
          status: 'low_confidence',
          intentType: intent.type,
          source,
          confidence,
          errorMessage: 'Heard with low confidence — verify or tap a word to fix.',
          createdAt: Date.now(),
        };
        upsertTurn(turn, replaceExistingTurn);
        deps.triggerHaptic('error');
        get().transitionTo('awaitingFix');
        return;
      }

      const cartState = deps.cart.getState();

      // 3. Deterministic command execution
      if (intent.type === 'SHOW_CART') {
        const turn: VoiceTurn = {
          id: turnId,
          transcript: correctedFromTranscript || transcript,
          correctedTranscript: correctedFromTranscript ? transcript : undefined,
          tokens,
          parsedItems: [],
          results: {
            commandSummary: 'Opening your cart...',
            realtimeFlags: {},
          },
          status: 'command_applied',
          intentType: 'SHOW_CART',
          source,
          confidence,
          createdAt: Date.now(),
        };
        upsertTurn(turn, replaceExistingTurn);
        get().transitionTo('showingResults');
        deps.navigateToCart();
        get().transitionTo('idle');
        return;
      }

      if (intent.type === 'UNDO') {
        const restored = get().undoLast();
        const turn: VoiceTurn = {
          id: turnId,
          transcript: correctedFromTranscript || transcript,
          correctedTranscript: correctedFromTranscript ? transcript : undefined,
          tokens,
          parsedItems: [],
          results: {
            commandSummary: restored ? 'Previous cart state restored.' : 'Nothing to undo yet.',
            realtimeFlags: {},
          },
          status: 'command_applied',
          intentType: 'UNDO',
          source,
          confidence,
          createdAt: Date.now(),
        };
        if (!restored) deps.triggerHaptic('error');
        upsertTurn(turn, replaceExistingTurn);
        get().transitionTo('showingResults');
        get().transitionTo('idle');
        return;
      }

      if (intent.type === 'CLEAR_CART') {
        if (cartState.items.length === 0) {
          const turn: VoiceTurn = {
            id: turnId,
            transcript: correctedFromTranscript || transcript,
            tokens,
            parsedItems: [],
            results: { commandSummary: 'Your cart is already empty.', realtimeFlags: {} },
            status: 'command_applied',
            intentType: 'CLEAR_CART',
            source,
            confidence,
            createdAt: Date.now(),
          };
          upsertTurn(turn, replaceExistingTurn);
          get().transitionTo('idle');
          return;
        }

        const turn: VoiceTurn = {
          id: turnId,
          transcript: correctedFromTranscript || transcript,
          tokens,
          parsedItems: [],
          results: { commandSummary: 'Confirm clearing your cart?', realtimeFlags: {} },
          status: 'command_applied',
          intentType: 'CLEAR_CART',
          source,
          confidence,
          createdAt: Date.now(),
        };
        upsertTurn(turn, replaceExistingTurn);
        get().transitionTo('awaitingShopSwitch');
        deps.promptClearCart({
          onConfirm: () => {
            deps.cart.clearCart();
            set({ lastFocusedItem: null });
            deps.triggerHaptic('add');
            get().transitionTo('idle');
          },
          onCancel: () => {
            get().transitionTo('showingResults');
          },
        });
        return;
      }

      if (intent.type === 'REMOVE') {
        let targets: CartItem[] = [];
        if (intent.usesPronoun) {
          const focused = get().lastFocusedItem;
          const match = focused
            ? cartState.items.find((ci) => ci.item.id === focused.itemId)
            : undefined;
          if (match) targets = [match];
        } else {
          targets = findMatchingCartItems(
            intent.targetParsedQuery,
            intent.targetItemQuery || '',
            cartState.items
          );
        }

        if (targets.length === 0) {
          const label = intent.targetItemQuery || 'That item';
          const turn: VoiceTurn = {
            id: turnId,
            transcript: correctedFromTranscript || transcript,
            tokens,
            parsedItems: [],
            results: {
              commandSummary: `${label} is not currently in your cart.`,
              realtimeFlags: {},
            },
            status: 'command_applied',
            intentType: 'REMOVE',
            source,
            confidence,
            createdAt: Date.now(),
          };
          deps.triggerHaptic('error');
          upsertTurn(turn, replaceExistingTurn);
          get().transitionTo('showingResults');
          get().transitionTo('idle');
          return;
        }

        if (targets.length > 1) {
          const options: DisambiguationOption[] = targets.slice(0, 5).map((ci) => {
            const pack = parsePackSize(ci.item.unit);
            const divisor = pack.comparisonDivisor > 0 ? pack.comparisonDivisor : 1;
            const priceRupees = Math.round(ci.item.pricePaise / 100);
            return {
              id: ci.item.id,
              item: ci.item,
              storeName: ci.item.vendorName || cartState.currentVendorName || 'Store',
              priceRupees,
              unitPriceDisplay: `₹${Math.round(priceRupees / divisor)}/${pack.comparisonUnitLabel}`,
              packLabel: `${ci.item.unit} (×${ci.quantity} in cart)`,
              quantity: ci.quantity,
              isCartShop: true,
            };
          });
          const turn: VoiceTurn = {
            id: turnId,
            transcript: correctedFromTranscript || transcript,
            tokens,
            parsedItems: [],
            results: {
              disambiguationOptions: options,
              disambiguationTitle: 'Select which cart item to remove',
              disambiguationKind: 'remove',
              realtimeFlags: {},
            },
            status: 'disambiguation',
            intentType: 'REMOVE',
            source,
            confidence,
            createdAt: Date.now(),
          };
          upsertTurn(turn, replaceExistingTurn);
          get().transitionTo('awaitingDisambiguation');
          return;
        }

        const removed = targets[0];
        deps.cart.removeItem(removed.item.id, true);
        deps.triggerHaptic('add');
        showUndoToast(`Removed ${removed.item.nameEn}`, true);

        const turn: VoiceTurn = {
          id: turnId,
          transcript: correctedFromTranscript || transcript,
          tokens,
          parsedItems: [],
          results: {
            commandSummary: `Removed ${removed.item.nameEn} from your cart.`,
            realtimeFlags: {},
          },
          status: 'command_applied',
          intentType: 'REMOVE',
          source,
          confidence,
          createdAt: Date.now(),
        };
        upsertTurn(turn, replaceExistingTurn);
        get().transitionTo('showingResults');
        get().transitionTo('idle');
        return;
      }

      if (intent.type === 'UPDATE_QTY') {
        let targetCartItem: CartItem | undefined;
        if (intent.usesPronoun) {
          const focused = get().lastFocusedItem;
          if (focused) {
            targetCartItem = cartState.items.find((ci) => ci.item.id === focused.itemId);
          }
          if (!targetCartItem && cartState.items.length > 0) {
            targetCartItem = cartState.items[cartState.items.length - 1];
          }
        } else {
          const matches = findMatchingCartItems(
            intent.targetParsedQuery,
            intent.targetItemQuery || '',
            cartState.items
          );
          targetCartItem = matches[0];
        }

        if (!targetCartItem) {
          // If named item isn't in cart yet ("aloo 2 kilo kar do"), fall back cleanly to adding/searching it
          if (!intent.usesPronoun && intent.targetItemQuery) {
            const syntheticSearch = [
              intent.targetQuantity,
              intent.targetUnit,
              intent.targetItemQuery,
            ]
              .filter(Boolean)
              .join(' ');
            const fallbackIntent = parseVoiceIntent(syntheticSearch);
            intent.parsedItems = fallbackIntent.parsedItems;
          } else {
            const turn: VoiceTurn = {
              id: turnId,
              transcript: correctedFromTranscript || transcript,
              tokens,
              parsedItems: [],
              results: {
                commandSummary: 'No active item to update yet. Try saying "1 kilo aloo" first.',
                realtimeFlags: {},
              },
              status: 'command_applied',
              intentType: 'UPDATE_QTY',
              source,
              confidence,
              createdAt: Date.now(),
            };
            deps.triggerHaptic('error');
            upsertTurn(turn, replaceExistingTurn);
            get().transitionTo('showingResults');
            get().transitionTo('idle');
            return;
          }
        } else {
          let nextQty = targetCartItem.quantity;
          if (intent.quantityDelta !== undefined) {
            nextQty = Math.max(1, targetCartItem.quantity + intent.quantityDelta);
          } else if (
            intent.targetRequestedBaseAmount &&
            intent.targetRequestedBaseUnit
          ) {
            const skuPack = parsePackSize(targetCartItem.item.unit);
            if (
              skuPack.baseUnit === intent.targetRequestedBaseUnit &&
              skuPack.baseAmount > 0
            ) {
              nextQty = Math.max(1, Math.round(intent.targetRequestedBaseAmount / skuPack.baseAmount));
            } else if (intent.targetQuantity !== undefined) {
              nextQty = Math.max(1, Math.round(intent.targetQuantity));
            }
          } else if (intent.targetQuantity !== undefined) {
            nextQty = Math.max(1, Math.round(intent.targetQuantity));
          }

          const applyUpdate = () => {
            deps.cart.setItemQuantity(targetCartItem!.item.id, nextQty, true);
            set({
              lastFocusedItem: buildItemFocusedRef(
                targetCartItem!.item,
                cartState.currentVendorName || targetCartItem!.item.vendorName
              ),
            });
            deps.triggerHaptic('add');
            showUndoToast(`Updated ${targetCartItem!.item.nameEn} qty to ${nextQty}`, true);
            const turn: VoiceTurn = {
              id: turnId,
              transcript: correctedFromTranscript || transcript,
              tokens,
              parsedItems: [],
              results: {
                commandSummary: `Updated ${targetCartItem!.item.nameEn} quantity to ${nextQty}.`,
                realtimeFlags: {},
              },
              status: 'command_applied',
              intentType: 'UPDATE_QTY',
              source,
              confidence,
              createdAt: Date.now(),
            };
            upsertTurn(turn, replaceExistingTurn);
            get().transitionTo('showingResults');
            get().transitionTo('idle');
          };

          if (nextQty > MAX_AUTO_EXECUTE_QTY) {
            get().transitionTo('awaitingShopSwitch');
            deps.promptBulkConfirm({
              itemName: targetCartItem.item.nameEn,
              quantity: nextQty,
              onConfirm: applyUpdate,
              onCancel: () => {
                get().transitionTo('showingResults');
              },
            });
            return;
          }

          applyUpdate();
          return;
        }
      }

      // 4. ADD or SEARCH: write immediate processing turn cleanly
      const pendingTurn: VoiceTurn = {
        id: turnId,
        transcript: correctedFromTranscript || transcript,
        correctedTranscript: correctedFromTranscript ? transcript : undefined,
        tokens,
        parsedItems: intent.parsedItems,
        results: { realtimeFlags: {} },
        status: 'processing',
        intentType: intent.type,
        source,
        confidence,
        createdAt: Date.now(),
      };
      upsertTurn(pendingTurn, replaceExistingTurn);

      const parsedItems = intent.parsedItems;
      if (parsedItems.length === 0) {
        upsertTurn(
          {
            ...pendingTurn,
            status: 'noise_rejected',
            errorMessage: "Didn't catch a product name. Tap the mic and try again.",
          },
          true
        );
        deps.triggerHaptic('error');
        get().transitionTo('awaitingFix');
        return;
      }

      const settled = await Promise.allSettled(
        parsedItems.map((parsed) =>
          deps.searchItem(parsed, {
            preferVendorId: cartState.currentVendorId,
            timeoutMs: 4000,
            includeAlternatives: true,
          })
        )
      );

      const slots: BasketItemSearchSlot[] = settled.map((entry, idx) => {
        if (entry.status === 'rejected') {
          return {
            parsedItem: parsedItems[idx],
            matches: [],
            status: 'failed',
            errorMessage: 'Slow internet connection. Please retry.',
          };
        }
        const val = entry.value;
        if (val.status === 'timeout' || val.status === 'network_error') {
          return {
            parsedItem: parsedItems[idx],
            matches: [],
            status: 'failed',
            errorMessage: val.errorMessage || 'Slow internet connection. Please retry.',
          };
        }
        if (val.matches.length === 0) {
          return {
            parsedItem: parsedItems[idx],
            matches: [],
            status: 'zero_results',
            alternatives: val.alternatives,
          };
        }
        return {
          parsedItem: parsedItems[idx],
          matches: val.matches,
          status: 'matched',
          alternatives: val.alternatives,
        };
      });

      const allFailed = slots.every((s) => s.status === 'failed');
      if (allFailed) {
        upsertTurn(
          {
            ...pendingTurn,
            status: 'slow_internet',
            errorMessage: slots[0]?.errorMessage || 'Internet looks slow. Please retry.',
          },
          true
        );
        deps.triggerHaptic('error');
        get().transitionTo('awaitingFix');
        return;
      }

      // MULTI-ITEM UTTERANCE PATH
      if (parsedItems.length > 1) {
        const baskets = rankShopBaskets(slots, cartState.currentVendorId);
        const unmatchedQueries = slots
          .filter((s) => s.status !== 'matched')
          .map((s) => s.parsedItem.rawQuery);

        if (baskets.length === 0) {
          const combinedAlternatives = slots
            .flatMap((s) => s.alternatives || [])
            .slice(0, 3);
          deps.logVoiceEvent({
            spokenText: pendingTurn.transcript,
            correctedText: pendingTurn.correctedTranscript,
            eventType: 'zero_result',
            matchedItemId: null,
            wasAddedToCart: false,
            clusterId,
          });
          upsertTurn(
            {
              ...pendingTurn,
              status: 'no_result',
              results: {
                noResultAlternatives: combinedAlternatives,
                unmatchedQueries,
                realtimeFlags: {},
              },
            },
            true
          );
          get().transitionTo('showingResults');
          return;
        }

        upsertTurn(
          {
            ...pendingTurn,
            status: 'results',
            results: {
              multiBaskets: baskets,
              unmatchedQueries,
              realtimeFlags: {},
            },
          },
          true
        );
        get().transitionTo('showingResults');
        return;
      }

      // SINGLE-ITEM PATH
      const singleSlot = slots[0];
      const singleQuery = parsedItems[0];

      if (singleSlot.matches.length === 0) {
        deps.logVoiceEvent({
          spokenText: pendingTurn.transcript,
          correctedText: pendingTurn.correctedTranscript,
          eventType: 'zero_result',
          matchedItemId: null,
          wasAddedToCart: false,
          clusterId,
        });
        upsertTurn(
          {
            ...pendingTurn,
            status: 'no_result',
            results: {
              noResultAlternatives: (singleSlot.alternatives || []).slice(0, 3),
              unmatchedQueries: [singleQuery.rawQuery],
              realtimeFlags: {},
            },
          },
          true
        );
        get().transitionTo('showingResults');
        return;
      }

      // Ambiguity check (skip if user asked an explicit pack+noun or only 1 distinct variant)
      const disambiguationOptions = detectAmbiguousVariants(
        singleQuery,
        singleSlot.matches,
        cartState.currentVendorId
      );
      if (disambiguationOptions.length >= 2) {
        upsertTurn(
          {
            ...pendingTurn,
            status: 'disambiguation',
            results: {
              disambiguationOptions,
              disambiguationTitle: `Select your preferred option for "${singleQuery.cleanedQuery}"`,
              disambiguationKind: 'add',
              realtimeFlags: {},
            },
          },
          true
        );
        get().transitionTo('awaitingDisambiguation');
        return;
      }

      const comparison = prioritizeCartShopComparison(
        singleQuery,
        singleSlot.matches,
        cartState.currentVendorId
      );
      if (!comparison) {
        upsertTurn(
          {
            ...pendingTurn,
            status: 'no_result',
            results: {
              noResultAlternatives: (singleSlot.alternatives || []).slice(0, 3),
              unmatchedQueries: [singleQuery.rawQuery],
              realtimeFlags: {},
            },
          },
          true
        );
        get().transitionTo('showingResults');
        return;
      }

      const winningMatch =
        singleSlot.matches.find((m) => m.item.id === comparison.winner.item.id) ||
        singleSlot.matches[0];
      const requestedQty = resolveRequestedPackUnits(singleQuery, winningMatch);

      upsertTurn(
        {
          ...pendingTurn,
          status: 'results',
          results: {
            singleComparison: comparison,
            singleRequestedQuantity: requestedQty,
            realtimeFlags: {},
          },
        },
        true
      );
      set({
        lastFocusedItem: buildItemFocusedRef(comparison.winner.item, comparison.winner.storeName),
      });

      const currentCart = deps.cart.getState();
      const sameShopOrEmpty =
        !currentCart.currentVendorId ||
        currentCart.currentVendorId === comparison.winner.item.vendorId;
      const confidenceOk = confidence < 0 || confidence >= MIN_VOICE_CONFIDENCE;
      const validTranscript = transcript.trim().length >= 2;
      const canAutoExecute =
        sameShopOrEmpty &&
        requestedQty <= MAX_AUTO_EXECUTE_QTY &&
        confidenceOk &&
        validTranscript;

      get().transitionTo('showingResults');

      if (canAutoExecute) {
        get().addResultToCart(comparison.winner, requestedQty, {
          silentToastLabel: `Added ${comparison.winner.item.nameEn} from ${comparison.winner.storeName}`,
        });
        get().transitionTo('idle');
      } else if (!sameShopOrEmpty || requestedQty > MAX_AUTO_EXECUTE_QTY) {
        get().addResultToCart(comparison.winner, requestedQty);
      }
    };

    return {
      status: 'idle',
      timeline: [],
      activeTurnId: null,
      partialTranscript: '',
      lastFocusedItem: null,
      undoToast: null,
      cartAlerts: {},

      transitionTo: (nextStatus) => {
        const current = get().status;
        if (!canTransitionVoiceState(current, nextStatus)) {
          return false;
        }
        if (current !== nextStatus) {
          set({ status: nextStatus });
        }
        return true;
      },

      startListening: () => {
        const ok = get().transitionTo('listening');
        if (ok) {
          set({ partialTranscript: '' });
        }
        return ok;
      },

      cancelListening: () => {
        set({ partialTranscript: '' });
        if (get().status === 'listening') {
          get().transitionTo('idle');
        }
      },

      setPartialTranscript: (text) => {
        set({ partialTranscript: formatTranscriptToRomanDisplay(text) });
      },

      submitTranscript: async ({ transcript, confidence = -1, source = 'voice' }) => {
        const current = get().status;
        if (current !== 'processing' && !canTransitionVoiceState(current, 'processing')) {
          return;
        }
        set({ status: 'processing', partialTranscript: '' });
        const turnId = nextTurnId();
        await executeSearchAndResolve(turnId, transcript, confidence, source, false);
      },

      replaceToken: async (turnId, tokenIndex, newText) => {
        const target = get().timeline.find((t) => t.id === turnId);
        if (!target) return;
        const cleanWord = newText.trim();
        if (!cleanWord) return;

        const updatedTokens = target.tokens.map((tok) =>
          tok.index === tokenIndex ? { ...tok, text: cleanWord, edited: true } : tok
        );
        const correctedTranscript = updatedTokens.map((t) => t.text).join(' ').trim();

        deps.logVoiceEvent({
          spokenText: target.transcript,
          normalizedText: normalizeUtteranceText(correctedTranscript),
          correctedText: correctedTranscript,
          eventType: 'correction',
          matchedItemId: null,
          wasAddedToCart: false,
          clusterId: deps.getActiveClusterId(),
        });

        set({ status: 'processing' });
        await executeSearchAndResolve(
          turnId,
          correctedTranscript,
          1.0,
          target.source,
          true,
          target.transcript
        );
      },

      retryTurn: async (turnId) => {
        const target = get().timeline.find((t) => t.id === turnId);
        if (!target) return;
        const query = target.correctedTranscript || target.transcript;
        set({ status: 'processing' });
        await executeSearchAndResolve(
          turnId,
          query,
          target.confidence,
          target.source,
          true,
          target.correctedTranscript ? target.transcript : undefined
        );
      },

      selectDisambiguationOption: (turnId, option) => {
        const target = get().timeline.find((t) => t.id === turnId);
        if (!target) return;

        if (target.results.disambiguationKind === 'remove') {
          deps.cart.removeItem(option.item.id, true);
          deps.triggerHaptic('add');
          showUndoToast(`Removed ${option.item.nameEn}`, true);
          upsertTurn(
            {
              ...target,
              status: 'command_applied',
              results: {
                commandSummary: `Removed ${option.item.nameEn} from your cart.`,
                realtimeFlags: target.results.realtimeFlags,
              },
            },
            true
          );
          get().transitionTo('showingResults');
          get().transitionTo('idle');
          return;
        }

        const priceComparison = buildPriceComparisonFromMatches(
          target.transcript,
          [
            {
              item: option.item,
              storeName: option.storeName,
              vendorIsOpen: true,
              distanceKm: option.item.vendorDistanceKm ?? 0.4,
              deliveryTimeMins: option.item.deliveryTimeMins ?? 12,
              matchScore: 10,
              recommendedPackCount: option.quantity,
              isOversizedPack: false,
            },
          ],
          undefined
        );

        upsertTurn(
          {
            ...target,
            status: 'results',
            results: {
              singleComparison: priceComparison,
              singleRequestedQuantity: option.quantity,
              realtimeFlags: target.results.realtimeFlags,
            },
          },
          true
        );

        get().transitionTo('showingResults');
        const added = get().addResultToCart(
          { item: option.item, storeName: option.storeName },
          option.quantity
        );
        if (added) {
          get().transitionTo('idle');
        }
      },

      addResultToCart: (option, quantity = 1, options) => {
        const qty = Math.max(1, Math.round(quantity));
        const item = option.item;

        if (item.isInStock === false) {
          deps.triggerHaptic('error');
          showUndoToast(`${item.nameEn} is no longer available`, false);
          return false;
        }

        const executeAdd = () => {
          const res = deps.cart.addItem(item, qty);
          if (res.success) {
            set({ lastFocusedItem: buildItemFocusedRef(item, option.storeName) });
            deps.triggerHaptic('add');
            deps.logVoiceEvent({
              spokenText: item.nameEn,
              eventType: 'add_to_cart',
              matchedItemId: item.id,
              wasAddedToCart: true,
              clusterId: deps.getActiveClusterId(),
            });
            showUndoToast(
              options?.silentToastLabel ||
                `Added ${qty}× ${item.nameEn} from ${option.storeName}`,
              true
            );
            return true;
          }

          if (res.conflict) {
            const prevState = get().status;
            get().transitionTo('awaitingShopSwitch');
            deps.promptShopSwitch({
              previousShopName: res.existingVendorName || 'your previous shop',
              newShopName: option.storeName || item.vendorName || 'this shop',
              existingItems: res.existingItems || [],
              onConfirm: () => {
                deps.cart.replaceCartWithItem(item, qty);
                set({ lastFocusedItem: buildItemFocusedRef(item, option.storeName) });
                deps.triggerHaptic('add');
                deps.logVoiceEvent({
                  spokenText: item.nameEn,
                  eventType: 'add_to_cart',
                  matchedItemId: item.id,
                  wasAddedToCart: true,
                  clusterId: deps.getActiveClusterId(),
                });
                showUndoToast(
                  `Cart updated to ${option.storeName || item.vendorName || 'new shop'}`,
                  true
                );
                get().transitionTo(prevState === 'awaitingShopSwitch' ? 'showingResults' : 'idle');
                get().transitionTo('idle');
              },
              onCancel: () => {
                get().transitionTo('showingResults');
              },
            });
          }
          return false;
        };

        if (options?.priceChangedSinceShown) {
          get().transitionTo('awaitingShopSwitch');
          deps.promptPriceChangeConfirm({
            itemName: item.nameEn,
            newPriceRupees: Math.round(item.pricePaise / 100),
            onConfirm: () => {
              get().transitionTo('showingResults');
              if (executeAdd()) {
                get().transitionTo('idle');
              }
            },
            onCancel: () => {
              get().transitionTo('showingResults');
            },
          });
          return false;
        }

        if (qty > MAX_AUTO_EXECUTE_QTY) {
          get().transitionTo('awaitingShopSwitch');
          deps.promptBulkConfirm({
            itemName: item.nameEn,
            quantity: qty,
            onConfirm: () => {
              get().transitionTo('showingResults');
              if (executeAdd()) {
                get().transitionTo('idle');
              }
            },
            onCancel: () => {
              get().transitionTo('showingResults');
            },
          });
          return false;
        }

        return executeAdd();
      },

      addBasketShopToCart: (basket) => {
        const entries: BatchCartEntry[] = basket.matchedLines.map((line) => ({
          item: line.option.item,
          quantity: line.quantity,
        }));
        if (entries.length === 0) return false;

        const res = deps.cart.addBasketItems(entries);
        if (res.success) {
          const lastItem = entries[entries.length - 1].item;
          set({ lastFocusedItem: buildItemFocusedRef(lastItem, basket.storeName) });
          deps.triggerHaptic('add');
          for (const entry of entries) {
            deps.logVoiceEvent({
              spokenText: entry.item.nameEn,
              eventType: 'add_to_cart',
              matchedItemId: entry.item.id,
              wasAddedToCart: true,
              clusterId: deps.getActiveClusterId(),
            });
          }
          showUndoToast(`Added ${entries.length} items from ${basket.storeName}`, true);
          return true;
        }

        if (res.conflict) {
          get().transitionTo('awaitingShopSwitch');
          deps.promptShopSwitch({
            previousShopName: res.existingVendorName || 'your previous shop',
            newShopName: basket.storeName,
            existingItems: res.existingItems || [],
            onConfirm: () => {
              deps.cart.replaceCartWithItems(entries, basket.vendorId, basket.storeName);
              const lastItem = entries[entries.length - 1].item;
              set({ lastFocusedItem: buildItemFocusedRef(lastItem, basket.storeName) });
              deps.triggerHaptic('add');
              showUndoToast(`Cart updated to ${basket.storeName}`, true);
              get().transitionTo('showingResults');
              get().transitionTo('idle');
            },
            onCancel: () => {
              get().transitionTo('showingResults');
            },
          });
        }
        return false;
      },

      notifyMissingItem: (turnId, rawQuery) => {
        const target = get().timeline.find((t) => t.id === turnId);
        deps.logVoiceEvent({
          spokenText: rawQuery || target?.transcript || 'requested_item',
          eventType: 'notify_request',
          matchedItemId: null,
          wasAddedToCart: false,
          clusterId: deps.getActiveClusterId(),
        });
        if (target) {
          upsertTurn(
            {
              ...target,
              results: { ...target.results, notifySent: true },
            },
            true
          );
        }
        deps.triggerHaptic('add');
        showUndoToast('Request sent to nearby stores', false);
      },

      undoLast: () => {
        clearToastTimer();
        const restored = deps.cart.undoCartReplace();
        if (restored) {
          deps.triggerHaptic('add');
          const afterCart = deps.cart.getState();
          const lastCart = afterCart.items[afterCart.items.length - 1];
          set({
            undoToast: null,
            lastFocusedItem: lastCart
              ? buildItemFocusedRef(lastCart.item, afterCart.currentVendorName || undefined)
              : null,
          });
        } else {
          set({ undoToast: null });
        }
        return restored;
      },

      dismissUndoToast: () => {
        clearToastTimer();
        set({ undoToast: null });
      },

      dismissCartAlert: (itemId) => {
        if (!itemId) {
          set({ cartAlerts: {} });
          return;
        }
        const next = { ...get().cartAlerts };
        delete next[itemId];
        set({ cartAlerts: next });
      },

      resetConversation: () => {
        clearToastTimer();
        deps.stopSpeechIfListening?.();
        set({
          status: 'idle',
          timeline: [],
          activeTurnId: null,
          partialTranscript: '',
          lastFocusedItem: null,
          undoToast: null,
        });
      },

      applyInventoryEvent: (vendorId, action, rawItem) => {
        const itemId = typeof rawItem.id === 'string' ? rawItem.id : '';
        if (!itemId) return;

        const nextIsInStock =
          action === 'deleted'
            ? false
            : typeof rawItem.isInStock === 'boolean'
            ? rawItem.isInStock
            : typeof rawItem.in_stock === 'boolean'
            ? rawItem.in_stock
            : undefined;

        let nextPricePaise: number | undefined;
        if (typeof rawItem.pricePaise === 'number' && Number.isFinite(rawItem.pricePaise)) {
          nextPricePaise = Math.round(rawItem.pricePaise);
        } else if (typeof rawItem.price_paise === 'number' && Number.isFinite(rawItem.price_paise)) {
          nextPricePaise = Math.round(rawItem.price_paise);
        } else if (typeof rawItem.price === 'number' && Number.isFinite(rawItem.price)) {
          nextPricePaise = Math.round(rawItem.price * 100);
        }

        const cartAlertsChanged = deps.cart.syncInventoryChange(vendorId, action, rawItem);

        const patchOption = (opt: StorePriceOption): StorePriceOption => {
          if (opt.item.id !== itemId) return opt;
          const updatedPricePaise = nextPricePaise ?? opt.item.pricePaise;
          const updatedIsInStock = nextIsInStock ?? opt.item.isInStock;
          const pack = parsePackSize(opt.item.unit);
          const divisor = pack.comparisonDivisor > 0 ? pack.comparisonDivisor : 1;
          const priceRupees = Math.round(updatedPricePaise / 100);
          const unitPriceRupees = Math.round(priceRupees / divisor);
          return {
            ...opt,
            priceRupees,
            unitPriceRupees,
            unitPriceDisplay: `₹${unitPriceRupees}/${pack.comparisonUnitLabel}`,
            item: {
              ...opt.item,
              isInStock: updatedIsInStock,
              pricePaise: updatedPricePaise,
            },
          };
        };

        set((state) => {
          const nextAlerts = { ...state.cartAlerts };
          for (const alert of cartAlertsChanged) {
            nextAlerts[alert.itemId] = alert;
          }

          const updatedTimeline = state.timeline.map((turn) => {
            let touched = false;
            const flags = { ...turn.results.realtimeFlags };

            const checkFlag = (opt: StorePriceOption) => {
              if (opt.item.id !== itemId) return;
              touched = true;
              const prevFlag = flags[itemId] || {};
              const priceChanged =
                nextPricePaise !== undefined && nextPricePaise !== opt.item.pricePaise;
              flags[itemId] = {
                isOutOfStock: nextIsInStock === false ? true : prevFlag.isOutOfStock,
                priceChangedSinceShown: priceChanged || prevFlag.priceChangedSinceShown,
                updatedPricePaise: priceChanged ? nextPricePaise : prevFlag.updatedPricePaise,
              };
            };

            let singleComparison = turn.results.singleComparison;
            if (singleComparison) {
              checkFlag(singleComparison.winner);
              singleComparison.competitors.forEach(checkFlag);
              if (touched) {
                singleComparison = {
                  ...singleComparison,
                  winner: patchOption(singleComparison.winner),
                  competitors: singleComparison.competitors.map(patchOption),
                };
              }
            }

            let multiBaskets = turn.results.multiBaskets;
            if (multiBaskets) {
              multiBaskets = multiBaskets.map((b) => {
                if (b.vendorId !== vendorId) return b;
                let basketTouched = false;
                const nextLines = b.matchedLines.map((line) => {
                  if (line.option.item.id !== itemId) return line;
                  basketTouched = true;
                  checkFlag(line.option);
                  const patched = patchOption(line.option);
                  return {
                    ...line,
                    option: patched,
                    lineTotalPaise: patched.item.pricePaise * line.quantity,
                  };
                });
                if (!basketTouched) return b;
                const totalPaise = nextLines.reduce((sum, l) => sum + l.lineTotalPaise, 0);
                return {
                  ...b,
                  matchedLines: nextLines,
                  totalPaise,
                  totalRupees: Math.round(totalPaise / 100),
                };
              });
            }

            let disambiguationOptions = turn.results.disambiguationOptions;
            if (disambiguationOptions) {
              disambiguationOptions = disambiguationOptions.map((d) => {
                if (d.item.id !== itemId) return d;
                touched = true;
                const nextPrice = nextPricePaise ?? d.item.pricePaise;
                flags[itemId] = {
                  isOutOfStock: nextIsInStock === false,
                  priceChangedSinceShown: nextPrice !== d.item.pricePaise,
                  updatedPricePaise: nextPrice,
                };
                const pack = parsePackSize(d.item.unit);
                const divisor = pack.comparisonDivisor > 0 ? pack.comparisonDivisor : 1;
                const priceRupees = Math.round(nextPrice / 100);
                return {
                  ...d,
                  priceRupees,
                  unitPriceDisplay: `₹${Math.round(priceRupees / divisor)}/${pack.comparisonUnitLabel}`,
                  item: {
                    ...d.item,
                    isInStock: nextIsInStock ?? d.item.isInStock,
                    pricePaise: nextPrice,
                  },
                };
              });
            }

            if (!touched) return turn;
            return {
              ...turn,
              results: {
                ...turn.results,
                singleComparison,
                multiBaskets,
                disambiguationOptions,
                realtimeFlags: flags,
              },
            };
          });

          return {
            timeline: updatedTimeline,
            cartAlerts: nextAlerts,
          };
        });
      },
    };
  });
}
