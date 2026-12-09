import { Alert, Vibration } from 'react-native';
import type { CatalogueItem } from '../api-client/types';
import { type AddItemResult, type BatchCartEntry, useCartStore } from '../state/useCartStore';

export type HapticFeedbackKind = 'add' | 'error';

export interface CartConflictPromptOptions {
  targetStoreName?: string;
  quantity?: number;
  onAdded?: () => void;
  onReplaced?: (info: { previousShopName: string; newShopName: string }) => void;
  onCancelled?: () => void;
}

/**
 * Triggers distinct subtle vibration feedback using built-in RN Vibration:
 * light 15ms pulse on cart add, distinct double pulse on error/block.
 */
export function triggerSubtleHaptic(kindOrDuration: HapticFeedbackKind | number = 'add'): void {
  try {
    if (kindOrDuration === 'error') {
      Vibration.vibrate([0, 40, 45, 45]);
      return;
    }
    const durationMs = typeof kindOrDuration === 'number' ? kindOrDuration : 15;
    Vibration.vibrate(durationMs);
  } catch {
    // Ignore haptic failures on unsupported devices
  }
}

export function buildRemovedItemsConflictMessage(
  previousShopName: string,
  newShopName: string,
  res: AddItemResult
): string {
  const removedItems = res.existingItems || [];
  const previewLines = removedItems
    .slice(0, 5)
    .map((ci) => `• ${ci.item.nameEn || 'Item'} (×${ci.quantity})`);
  if (removedItems.length > 5) {
    previewLines.push(`• +${removedItems.length - 5} more item(s)`);
  }

  const itemsSection =
    previewLines.length > 0 ? `\n\nItems to be removed:\n${previewLines.join('\n')}` : '';

  return `Your cart contains items from ${previousShopName}. Adding from ${newShopName} will remove your existing items. Continue?${itemsSection}`;
}

function presentShopSwitchDialog(
  res: AddItemResult,
  targetStoreName: string,
  onConfirmReplace: () => void,
  onCancelled?: () => void
): void {
  const previousShopName = res.existingVendorName || 'your previous shop';
  const message = buildRemovedItemsConflictMessage(previousShopName, targetStoreName, res);

  Alert.alert('Replace Cart Items?', message, [
    {
      text: 'Keep Current',
      style: 'cancel',
      onPress: () => onCancelled?.(),
    },
    {
      text: 'Replace Cart',
      style: 'destructive',
      onPress: () => {
        triggerSubtleHaptic('add');
        onConfirmReplace();
      },
    },
  ]);
}

/**
 * Attempts to add a single catalog item (with optional quantity) to the single-shop cart.
 * Shows an English confirmation dialog listing removed items when another shop's items exist.
 */
export function addCartItemWithConflictGuard(
  item: CatalogueItem,
  options?: CartConflictPromptOptions
): boolean {
  const store = useCartStore.getState();
  const qty = Math.max(1, Math.round(options?.quantity ?? 1));
  const res = store.addItem(item, qty);

  if (res.success) {
    triggerSubtleHaptic('add');
    options?.onAdded?.();
    return true;
  }

  if (res.conflict) {
    const previousShopName = res.existingVendorName || 'your previous shop';
    const newShopName = options?.targetStoreName || item.vendorName || 'this shop';
    presentShopSwitchDialog(
      res,
      newShopName,
      () => {
        useCartStore.getState().replaceCartWithItem(item, qty);
        options?.onReplaced?.({ previousShopName, newShopName });
      },
      options?.onCancelled
    );
    return false;
  }

  return false;
}

/**
 * Adds a full shop basket atomically (single-shop rule enforced with one dialog if switching).
 */
export function addBasketWithConflictGuard(
  entries: BatchCartEntry[],
  options?: CartConflictPromptOptions
): boolean {
  const validEntries = entries.filter((e) => e.quantity > 0);
  if (validEntries.length === 0) return false;

  const store = useCartStore.getState();
  const res = store.addBasketItems(validEntries);

  if (res.success) {
    triggerSubtleHaptic('add');
    options?.onAdded?.();
    return true;
  }

  if (res.conflict) {
    const previousShopName = res.existingVendorName || 'your previous shop';
    const targetVendorId = validEntries[0].item.vendorId;
    const newShopName = options?.targetStoreName || validEntries[0].item.vendorName || 'this shop';
    presentShopSwitchDialog(
      res,
      newShopName,
      () => {
        useCartStore.getState().replaceCartWithItems(validEntries, targetVendorId, newShopName);
        options?.onReplaced?.({ previousShopName, newShopName });
      },
      options?.onCancelled
    );
    return false;
  }

  return false;
}
