import { Alert, Vibration } from 'react-native';
import { CatalogueItem } from '../api-client/types';
import { useCartStore } from '../state/useCartStore';

export interface CartConflictPromptOptions {
  targetStoreName?: string;
  onAdded?: () => void;
  onReplaced?: (info: { previousShopName: string; newShopName: string }) => void;
}

/**
 * Triggers a light tactile pulse using Android/iOS vibration without extra native deps.
 */
export function triggerSubtleHaptic(durationMs: number = 15): void {
  try {
    Vibration.vibrate(durationMs);
  } catch {
    // Ignore haptic failures on unsupported devices
  }
}

/**
 * Attempts to add an item to the single-shop cart.
 * Shows an English confirmation dialog listing removed items when a different shop's
 * items are already in the cart, and switches atomically only after user confirmation.
 */
export function addCartItemWithConflictGuard(
  item: CatalogueItem,
  options?: CartConflictPromptOptions
): boolean {
  const store = useCartStore.getState();
  const res = store.addItem(item);

  if (res.success) {
    options?.onAdded?.();
    return true;
  }

  if (res.conflict) {
    const previousShopName = res.existingVendorName || 'your previous shop';
    const newShopName = options?.targetStoreName || item.vendorName || 'this shop';
    const removedItems = res.existingItems || [];

    const previewLines = removedItems
      .slice(0, 5)
      .map((ci) => `• ${ci.item.nameEn || 'Item'} (×${ci.quantity})`);
    if (removedItems.length > 5) {
      previewLines.push(`• +${removedItems.length - 5} more item(s)`);
    }

    const itemsSection =
      previewLines.length > 0 ? `\n\nItems to be removed:\n${previewLines.join('\n')}` : '';

    Alert.alert(
      'Replace Cart Items?',
      `Your cart contains items from ${previousShopName}. Adding from ${newShopName} will remove your existing items. Continue?${itemsSection}`,
      [
        { text: 'Keep Current', style: 'cancel' },
        {
          text: 'Replace Cart',
          style: 'destructive',
          onPress: () => {
            triggerSubtleHaptic(18);
            useCartStore.getState().replaceCartWithItem(item);
            options?.onReplaced?.({ previousShopName, newShopName });
          },
        },
      ]
    );
    return false;
  }

  return false;
}
