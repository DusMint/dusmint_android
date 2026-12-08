import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from 'react-native';
import { CatalogueItem, dusmintApi, VendorShop } from '@dusmint/api-client';
import { useNetworkStore } from './useNetworkStore';
import { ReceiverDetails } from '../screens/cart/data/cartData';
import { calculateDistanceKm } from '../services/locationService';

export interface CartItem {
  item: CatalogueItem;
  quantity: number;
}

export interface CartSnapshot {
  items: CartItem[];
  currentVendorId: string | null;
  currentVendorName: string | null;
}

export interface AddItemResult {
  success: boolean;
  conflict?: boolean;
  existingVendorId?: string | null;
  existingVendorName?: string | null;
  existingItems?: CartItem[];
  error?: string;
}

const MAX_VENDORS_PER_CART = 1;

interface CartState {
  items: CartItem[];
  substitutionPreference: 'replace_with_similar' | 'remove_if_unavailable';
  currentVendorId: string | null;
  currentVendorName: string | null;
  previousCartSnapshot: CartSnapshot | null;
  savedReceivers: ReceiverDetails[];
  selectedReceiver: ReceiverDetails | null;
  outOfRangeNotice: string | null;
  
  // Computed helpers
  getTotalItemsCount: () => number;
  getTotalItems: () => number;
  getTotalPaise: () => number;
  getVendorCount: () => number;
  getItemQuantity: (itemId: string) => number;
  
  // Actions
  addItem: (item: CatalogueItem) => AddItemResult;
  replaceCartWithItem: (item: CatalogueItem) => void;
  undoCartReplace: () => boolean;
  incrementItem: (itemId: string) => void;
  decrementItem: (itemId: string) => void;
  removeItem: (itemId: string) => void;
  setSubstitutionPreference: (pref: 'replace_with_similar' | 'remove_if_unavailable') => void;
  setSavedReceivers: (receivers: ReceiverDetails[]) => void;
  upsertSavedReceiver: (receiver: ReceiverDetails) => void;
  setSelectedReceiver: (receiver: ReceiverDetails | null) => void;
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
  savedReceivers: [],
  selectedReceiver: null,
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

  getVendorCount: () => {
    const vendorIds = new Set(get().items.map((i) => i.item.vendorId));
    return vendorIds.size;
  },

  getItemQuantity: (itemId) => {
    const found = get().items.find((i) => i.item.id === itemId);
    return found ? found.quantity : 0;
  },

  addItem: (item) => {
    if (useNetworkStore.getState().isOffline) {
      Alert.alert(
        'You are offline',
        'Please check your internet connection to add items or update your cart.',
        [{ text: 'OK' }]
      );
      return { success: false, error: 'Offline' };
    }

    const currentItems = get().items;

    // Enforce single-shop cart (max 1 distinct store per order)
    const distinctVendors = new Set(currentItems.map((i) => i.item.vendorId).filter(Boolean));
    if (
      currentItems.length > 0 &&
      !distinctVendors.has(item.vendorId) &&
      distinctVendors.size >= MAX_VENDORS_PER_CART
    ) {
      const existingVendorId = get().currentVendorId || currentItems[0]?.item.vendorId || null;
      const existingVendorName =
        get().currentVendorName || currentItems[0]?.item.vendorName || 'another shop';
      return {
        success: false,
        conflict: true,
        existingVendorId,
        existingVendorName,
        existingItems: currentItems,
        error: `Your cart contains items from ${existingVendorName}. Only one shop per order is allowed.`,
      };
    }

    const existingIndex = currentItems.findIndex((i) => i.item.id === item.id);

    if (existingIndex > -1) {
      // Already in cart, increment
      const updated = [...currentItems];
      updated[existingIndex].quantity += 1;
      set({ items: updated });
      return { success: true };
    }

    set({
      items: [...currentItems, { item, quantity: 1 }],
      currentVendorId: item.vendorId,
      currentVendorName: item.vendorName || null,
    });
    return { success: true };
  },

  replaceCartWithItem: (item) => {
    if (useNetworkStore.getState().isOffline) {
      Alert.alert(
        'You are offline',
        'Please check your internet connection to add items or update your cart.',
        [{ text: 'OK' }]
      );
      return;
    }

    const currentItems = get().items;
    const snapshot: CartSnapshot | null =
      currentItems.length > 0
        ? {
            items: currentItems,
            currentVendorId: get().currentVendorId,
            currentVendorName: get().currentVendorName,
          }
        : null;

    set({
      items: [{ item, quantity: 1 }],
      currentVendorId: item.vendorId,
      currentVendorName: item.vendorName || null,
      previousCartSnapshot: snapshot,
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
    });
    return true;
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

  removeItem: (itemId) => {
    const remaining = get().items.filter((i) => i.item.id !== itemId);
    set({
      items: remaining,
      currentVendorId: remaining.length === 0 ? null : get().currentVendorId,
      currentVendorName: remaining.length === 0 ? null : get().currentVendorName,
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

  clearCart: () => {
    set({
      items: [],
      currentVendorId: null,
      currentVendorName: null,
      previousCartSnapshot: null,
      savedReceivers: [],
      selectedReceiver: null,
    });
  },
  clearOutOfRangeNotice: () => {
    set({ outOfRangeNotice: null });
  },
  validateCartForLocation: async (destLat, destLng, knownVendors) => {
    const items = get().items;
    if (items.length === 0 || typeof destLat !== 'number' || typeof destLng !== 'number') {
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
