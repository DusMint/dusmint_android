import { Alert } from 'react-native';
import { stopSpeechRecognition } from '../services/safeSpeechService';
import {
  matchCatalogItemsForParsedQueryDetailed,
  reportVoiceQueryLog,
} from '../services/voiceCatalogMatcher';
import {
  buildRemovedItemsConflictMessage,
  triggerSubtleHaptic,
} from '../utils/cartConflictPrompt';
import { useCartStore } from './useCartStore';
import { useLocationStore } from './useLocationStore';
import {
  ALLOWED_VOICE_TRANSITIONS,
  canTransitionVoiceState,
  createVoiceAssistantStore,
  detectAmbiguousVariants,
  type DisambiguationOption,
  type FocusedItemRef,
  type RealtimeItemFlag,
  type SubmitTranscriptOptions,
  tokenizeTranscriptForPills,
  type UndoToastState,
  type VoiceAssistantDeps,
  type VoiceAssistantState,
  type VoiceAssistantStatus,
  type VoiceToken,
  type VoiceTurn,
  type VoiceTurnResults,
  type VoiceTurnStatus,
} from './voiceAssistantStoreCore';

export {
  ALLOWED_VOICE_TRANSITIONS,
  canTransitionVoiceState,
  createVoiceAssistantStore,
  detectAmbiguousVariants,
  tokenizeTranscriptForPills,
};

export type {
  DisambiguationOption,
  FocusedItemRef,
  RealtimeItemFlag,
  SubmitTranscriptOptions,
  UndoToastState,
  VoiceAssistantDeps,
  VoiceAssistantState,
  VoiceAssistantStatus,
  VoiceToken,
  VoiceTurn,
  VoiceTurnResults,
  VoiceTurnStatus,
};

type NavigationHandler = (() => void) | null;
let cartNavigationHandler: NavigationHandler = null;

export function registerVoiceCartNavigator(handler: NavigationHandler): void {
  cartNavigationHandler = handler;
}

const defaultDeps: VoiceAssistantDeps = {
  cart: {
    getState: () => useCartStore.getState(),
    addItem: (item, qty) => useCartStore.getState().addItem(item, qty),
    addBasketItems: (entries) => useCartStore.getState().addBasketItems(entries),
    replaceCartWithItem: (item, qty) => useCartStore.getState().replaceCartWithItem(item, qty),
    replaceCartWithItems: (entries, vendorId, vendorName) =>
      useCartStore.getState().replaceCartWithItems(entries, vendorId, vendorName),
    undoCartReplace: () => useCartStore.getState().undoCartReplace(),
    setItemQuantity: (itemId, qty, recordSnapshot) =>
      useCartStore.getState().setItemQuantity(itemId, qty, recordSnapshot),
    removeItem: (itemId, recordSnapshot) => useCartStore.getState().removeItem(itemId, recordSnapshot),
    clearCart: () => useCartStore.getState().clearCart(),
    syncInventoryChange: (vendorId, action, rawItem) =>
      useCartStore.getState().syncInventoryChange(vendorId, action, rawItem),
  },
  getActiveClusterId: () => useLocationStore.getState().currentCluster?.clusterId,
  searchItem: (parsed, options) => matchCatalogItemsForParsedQueryDetailed(parsed, options),
  logVoiceEvent: (params) => reportVoiceQueryLog(params),
  triggerHaptic: (kind) => triggerSubtleHaptic(kind),
  promptShopSwitch: ({ previousShopName, newShopName, existingItems, onConfirm, onCancel }) => {
    const message = buildRemovedItemsConflictMessage(previousShopName, newShopName, {
      success: false,
      conflict: true,
      existingItems,
    });
    Alert.alert('Replace Cart Items?', message, [
      { text: 'Keep Current', style: 'cancel', onPress: onCancel },
      { text: 'Replace Cart', style: 'destructive', onPress: onConfirm },
    ]);
  },
  promptBulkConfirm: ({ itemName, quantity, onConfirm, onCancel }) => {
    Alert.alert(
      'Confirm Bulk Quantity',
      `Add ${quantity} units of ${itemName} to your cart?`,
      [
        { text: 'Cancel', style: 'cancel', onPress: onCancel },
        { text: 'Add to Cart', onPress: onConfirm },
      ]
    );
  },
  promptClearCart: ({ onConfirm, onCancel }) => {
    Alert.alert(
      'Clear Cart?',
      'Remove all items from your cart? This can be undone only before your next change.',
      [
        { text: 'Keep Items', style: 'cancel', onPress: onCancel },
        { text: 'Clear Cart', style: 'destructive', onPress: onConfirm },
      ]
    );
  },
  promptPriceChangeConfirm: ({ itemName, newPriceRupees, onConfirm, onCancel }) => {
    Alert.alert(
      'Store Price Updated',
      `The store just updated ${itemName} to ₹${newPriceRupees}. Add at the updated price?`,
      [
        { text: 'Cancel', style: 'cancel', onPress: onCancel },
        { text: `Add for ₹${newPriceRupees}`, onPress: onConfirm },
      ]
    );
  },
  navigateToCart: () => {
    cartNavigationHandler?.();
  },
  stopSpeechIfListening: () => {
    stopSpeechRecognition();
  },
};

export const useVoiceAssistantStore = createVoiceAssistantStore(defaultDeps);
