import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from 'react-native';
import { CatalogueItem, dusmintApi, DusmintCoupon, VendorShop } from '@dusmint/api-client';
import { useNetworkStore } from './useNetworkStore';
import { ReceiverDetails } from '../screens/cart/data/cartData';
import { calculateDistanceKm } from '../services/locationService';
import {
  type AddItemResult,
  applyAddBasketToCart,
  applyAddItemToCart,
  applyInventoryEventToCart,
  applyReplaceCartWithItems,
  applySetCartItemQuantity,
  type BatchCartEntry,
  type CartInventoryAlert,
  type CartItem,
  type CartSnapshot,
  createCartSnapshot,
} from './cartLogic';

export type {
  AddItemResult,
  BatchCartEntry,
  CartInventoryAlert,
  CartItem,
  CartSnapshot,
} from './cartLogic';

interface CartState {
  items: CartItem[];
  substitutionPreference: 'replace_with_similar' | 'remove_if_unavailable';
  currentVendorId: string | null;
  currentVendorName: string | null;
  previousCartSnapshot: CartSnapshot | null;
  cartInventoryAlerts: Record<string, CartInventoryAlert>;
  savedReceivers: ReceiverDetails[];
  selectedReceiver: ReceiverDetails | null;
  appliedCoupon: DusmintCoupon | null;
  outOfRangeNotice: string | null;

  // Computed helpers
  getTotalItemsCount: () => number;
  getTotalItems: () => number;
  getTotalPaise: () => number;
  getCouponDiscountPaise: () => number;
  getVendorCount: () => number;
  getItemQuantity: (itemId: string) => number;

  // Actions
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
  syncInventoryChange: (
    vendorId: string,
    action: 'added' | 'updated' | 'deleted',
    rawItem: Record<string, unknown>
  ) => CartInventoryAlert[];
  dismissInventoryAlert: (itemId?: string) => void;
  incrementItem: (itemId: string) => void;
  decrementItem: (itemId: string) => void;
  removeItem: (itemId: string, recordUndoSnapshot?: boolean) => void;
  setSubstitutionPreference: (pref: 'replace_with_similar' | 'remove_if_unavailable') => void;
  setSavedReceivers: (receivers: ReceiverDetails[]) => void;
  upsertSavedReceiver: (receiver: ReceiverDetails) => void;
  setSelectedReceiver: (receiver: ReceiverDetails | null) => void;
  applyCoupon: (coupon: DusmintCoupon | null) => void;
  removeCoupon: () => void;
  clearCart: () => void;
  clearOutOfRangeNotice: () => void;
  validateCartForLocation: (
    destLat?: number | null,
    destLng?: number | null,
    knownVendors?: VendorShop[]
  ) => Promise<boolean>;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
  items: [],
  substitutionPreference: 'replace_with_similar',
  currentVendorId: null,
  currentVendorName: null,
  previousCartSnapshot: null,
  cartInventoryAlerts: {},
  savedReceivers: [],
  selectedReceiver: null,
  appliedCoupon: null,
  outOfRangeNotice: null,

  getTotalItemsCount: () => {
    return get().items.reduce((total, i) => total + i.quantity, 0);
  },

  getTotalItems: () => {
    return get().items.reduce((total, i) => total + i.quantity, 0);
  },

  getTotalPaise: () => {
    return get().items.reduce((total, i) => total + i.item.pricePaise * i.quantity, 0);
  },

  getCouponDiscountPaise: () => {
    const coupon = get().appliedCoupon;
    if (!coupon) return 0;
    const itemTotalPaise = get().getTotalPaise();
    const minOrderPaise = Math.round(Number(coupon.min_order_rupees || 0) * 100);
    if (itemTotalPaise <= 0 || itemTotalPaise < minOrderPaise) return 0;

    let discountPaise = 0;
    if (coupon.discount_type === 'percent') {
      discountPaise = Math.round((itemTotalPaise * Number(coupon.discount_value || 0)) / 100);
      if (coupon.max_discount_rupees) {
        discountPaise = Math.min(discountPaise, Math.round(Number(coupon.max_discount_rupees) * 100));
      }
    } else {
      discountPaise = Math.round(Number(coupon.discount_value || 0) * 100);
    }
    const handlingFeePaise = 1000;
    const partnerFeePaise = 2000;
    const smallCartFeePaise = itemTotalPaise < 4900 ? 1500 : 0;
    const deliveryFeePaise = itemTotalPaise >= 20000 ? 0 : 3500;
    const overallOrderPaise = itemTotalPaise + handlingFeePaise + partnerFeePaise + smallCartFeePaise + deliveryFeePaise;

    return Math.max(0, Math.min(discountPaise, overallOrderPaise));
  },

  getVendorCount: () => {
    const vendorIds = new Set(get().items.map((i) => i.item.vendorId));
    return vendorIds.size;
  },

  getItemQuantity: (itemId) => {
    const found = get().items.find((i) => i.item.id === itemId);
    return found ? found.quantity : 0;
  },

  addItem: (item, quantity = 1) => {
    if (useNetworkStore.getState().isOffline) {
      Alert.alert(
        'You are offline',
        'Please check your internet connection to add items or update your cart.',
        [{ text: 'OK' }]
      );
      return { success: false, error: 'Offline' };
    }

    const state = get();
    const { result, nextState } = applyAddItemToCart(
      state.items,
      state.currentVendorId,
      state.currentVendorName,
      item,
      quantity
    );

    if (nextState) {
      const snapshot = createCartSnapshot(
        state.items,
        state.currentVendorId,
        state.currentVendorName
      );
      set({
        items: nextState.items,
        currentVendorId: nextState.currentVendorId,
        currentVendorName: nextState.currentVendorName,
        previousCartSnapshot: snapshot,
      });
    }
    return result;
  },

  addBasketItems: (entries) => {
    if (useNetworkStore.getState().isOffline) {
      Alert.alert(
        'You are offline',
        'Please check your internet connection to add items or update your cart.',
        [{ text: 'OK' }]
      );
      return { success: false, error: 'Offline' };
    }

    const state = get();
    const { result, nextState } = applyAddBasketToCart(
      state.items,
      state.currentVendorId,
      state.currentVendorName,
      entries
    );

    if (nextState) {
      const snapshot = createCartSnapshot(
        state.items,
        state.currentVendorId,
        state.currentVendorName
      );
      set({
        items: nextState.items,
        currentVendorId: nextState.currentVendorId,
        currentVendorName: nextState.currentVendorName,
        previousCartSnapshot: snapshot,
      });
    }
    return result;
  },

  replaceCartWithItem: (item, quantity = 1) => {
    get().replaceCartWithItems([{ item, quantity }], item.vendorId, item.vendorName || null);
  },

  replaceCartWithItems: (entries, vendorId, vendorName) => {
    if (useNetworkStore.getState().isOffline) {
      Alert.alert(
        'You are offline',
        'Please check your internet connection to add items or update your cart.',
        [{ text: 'OK' }]
      );
      return;
    }

    const state = get();
    const next = applyReplaceCartWithItems(
      state.items,
      state.currentVendorId,
      state.currentVendorName,
      entries,
      vendorId,
      vendorName
    );
    set({
      items: next.items,
      currentVendorId: next.currentVendorId,
      currentVendorName: next.currentVendorName,
      previousCartSnapshot: next.previousCartSnapshot ?? null,
      cartInventoryAlerts: {},
    });
  },

  undoCartReplace: () => {
    const snapshot = get().previousCartSnapshot;
    if (!snapshot) return false;

    set({
      items: snapshot.items,
      currentVendorId: snapshot.currentVendorId,
      currentVendorName: snapshot.currentVendorName,
      previousCartSnapshot: null,
      cartInventoryAlerts: {},
    });
    return true;
  },

  setItemQuantity: (itemId, quantity, recordUndoSnapshot = true) => {
    const state = get();
    const snapshot = recordUndoSnapshot
      ? createCartSnapshot(state.items, state.currentVendorId, state.currentVendorName)
      : state.previousCartSnapshot;

    const next = applySetCartItemQuantity(
      state.items,
      state.currentVendorId,
      state.currentVendorName,
      itemId,
      quantity
    );
    set({
      items: next.items,
      currentVendorId: next.currentVendorId,
      currentVendorName: next.currentVendorName,
      previousCartSnapshot: snapshot,
    });
  },

  syncInventoryChange: (vendorId, action, rawItem) => {
    const state = get();
    const outcome = applyInventoryEventToCart(
      state.items,
      state.cartInventoryAlerts,
      vendorId,
      action,
      rawItem
    );
    set({
      items: outcome.items,
      cartInventoryAlerts: outcome.cartInventoryAlerts,
    });
    return outcome.changedAlerts;
  },

  dismissInventoryAlert: (itemId) => {
    if (!itemId) {
      set({ cartInventoryAlerts: {} });
      return;
    }
    const next = { ...get().cartInventoryAlerts };
    delete next[itemId];
    set({ cartInventoryAlerts: next });
  },

  incrementItem: (itemId) => {
    if (useNetworkStore.getState().isOffline) {
      Alert.alert(
        'You are offline',
        'Please check your internet connection to update your cart.',
        [{ text: 'OK' }]
      );
      return;
    }
    const updated = get().items.map((i) =>
      i.item.id === itemId ? { ...i, quantity: i.quantity + 1 } : i
    );
    set({ items: updated });
  },

  decrementItem: (itemId) => {
    const currentItems = get().items;
    const existing = currentItems.find((i) => i.item.id === itemId);
    if (!existing) return;

    if (existing.quantity <= 1) {
      // Remove when reduced to 0
      const remaining = currentItems.filter((i) => i.item.id !== itemId);
      set({
        items: remaining,
        currentVendorId: remaining.length === 0 ? null : get().currentVendorId,
        currentVendorName: remaining.length === 0 ? null : get().currentVendorName,
      });
    } else {
      set({
        items: currentItems.map((i) =>
          i.item.id === itemId ? { ...i, quantity: i.quantity - 1 } : i
        ),
      });
    }
  },

  removeItem: (itemId, recordUndoSnapshot = false) => {
    const state = get();
    const snapshot = recordUndoSnapshot
      ? createCartSnapshot(state.items, state.currentVendorId, state.currentVendorName)
      : state.previousCartSnapshot;
    const next = applySetCartItemQuantity(
      state.items,
      state.currentVendorId,
      state.currentVendorName,
      itemId,
      0
    );
    const nextAlerts = { ...state.cartInventoryAlerts };
    delete nextAlerts[itemId];
    set({
      items: next.items,
      currentVendorId: next.currentVendorId,
      currentVendorName: next.currentVendorName,
      previousCartSnapshot: snapshot,
      cartInventoryAlerts: nextAlerts,
    });
  },

  setSubstitutionPreference: (pref) => {
    set({ substitutionPreference: pref });
  },

  setSavedReceivers: (receivers) => {
    set({ savedReceivers: receivers });
  },

  upsertSavedReceiver: (receiver) => {
    const prev = get().savedReceivers || [];
    const filtered = prev.filter((r) => r.phone !== receiver.phone);
    set({
      savedReceivers: [receiver, ...filtered],
      selectedReceiver: receiver,
    });
  },

  setSelectedReceiver: (receiver) => {
    set({ selectedReceiver: receiver });
  },

  applyCoupon: (coupon) => {
    set({ appliedCoupon: coupon });
  },

  removeCoupon: () => {
    set({ appliedCoupon: null });
  },

  clearCart: () => {
    set({
      items: [],
      currentVendorId: null,
      currentVendorName: null,
      previousCartSnapshot: null,
      cartInventoryAlerts: {},
      savedReceivers: [],
      selectedReceiver: null,
      appliedCoupon: null,
    });
  },
  clearOutOfRangeNotice: () => {
    set({ outOfRangeNotice: null });
  },
  validateCartForLocation: async (destLat, destLng, knownVendors) => {
    const items = get().items;
    if (
      items.length === 0 ||
      typeof destLat !== 'number' ||
      typeof destLng !== 'number' ||
      !Number.isFinite(destLat) ||
      !Number.isFinite(destLng) ||
      (Math.abs(destLat) < 0.01 && Math.abs(destLng) < 0.01)
    ) {
      return true;
    }

    const vendorIds = Array.from(new Set(items.map((i) => i.item.vendorId).filter(Boolean)));
    if (vendorIds.length === 0) return true;

    let vendorsList = knownVendors && knownVendors.length > 0 ? knownVendors : [];
    if (vendorsList.length === 0) {
      try {
        vendorsList = await dusmintApi.getAllVendors();
      } catch {
        return true;
      }
    }

    const vendorMap = new Map(vendorsList.map((v) => [v.id, v]));
    for (const vid of vendorIds) {
      const v = vendorMap.get(vid);
      if (v && typeof v.lat === 'number' && typeof v.lng === 'number') {
        const distKm = calculateDistanceKm(destLat, destLng, v.lat, v.lng);
        if (distKm > 10) {
          get().clearCart();
          set({
            outOfRangeNotice:
              'This shop is far from your selected location. Please try another store open near you.',
          });
          return false;
        }
      }
    }
    return true;
  },
    }),
    {
      name: 'dusmint-cart-storage',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        items: state.items,
        substitutionPreference: state.substitutionPreference,
        currentVendorId: state.currentVendorId,
        currentVendorName: state.currentVendorName,
        savedReceivers: state.savedReceivers,
      }),
    }
  )
);
