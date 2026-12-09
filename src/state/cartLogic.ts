import type { CatalogueItem } from '../api-client/types';

export const MAX_VENDORS_PER_CART = 1;

export interface CartItem {
  item: CatalogueItem;
  quantity: number;
}

export interface CartSnapshot {
  items: CartItem[];
  currentVendorId: string | null;
  currentVendorName: string | null;
}

export interface CartInventoryAlert {
  itemId: string;
  itemName: string;
  vendorId: string;
  type: 'oos' | 'price_changed';
  message: string;
  oldPricePaise?: number;
  newPricePaise?: number;
  createdAt: number;
}

export interface AddItemResult {
  success: boolean;
  conflict?: boolean;
  existingVendorId?: string | null;
  existingVendorName?: string | null;
  existingItems?: CartItem[];
  error?: string;
}

export interface CartMutationOutcome {
  items: CartItem[];
  currentVendorId: string | null;
  currentVendorName: string | null;
  previousCartSnapshot?: CartSnapshot | null;
}

export interface BatchCartEntry {
  item: CatalogueItem;
  quantity: number;
}

export interface InventorySyncOutcome {
  items: CartItem[];
  cartInventoryAlerts: Record<string, CartInventoryAlert>;
  changedAlerts: CartInventoryAlert[];
}

export function createCartSnapshot(
  items: CartItem[],
  currentVendorId: string | null,
  currentVendorName: string | null
): CartSnapshot | null {
  if (items.length === 0) return null;
  return {
    items: items.map((ci) => ({ item: { ...ci.item }, quantity: ci.quantity })),
    currentVendorId,
    currentVendorName,
  };
}

/**
 * Adds a single catalog item (with optional quantity) respecting the single-shop cart rule.
 */
export function applyAddItemToCart(
  currentItems: CartItem[],
  currentVendorId: string | null,
  currentVendorName: string | null,
  item: CatalogueItem,
  quantityToAdd: number = 1
): { result: AddItemResult; nextState?: CartMutationOutcome } {
  const qty = Math.max(1, Math.round(quantityToAdd));
  const distinctVendors = new Set(currentItems.map((i) => i.item.vendorId).filter(Boolean));

  if (
    currentItems.length > 0 &&
    !distinctVendors.has(item.vendorId) &&
    distinctVendors.size >= MAX_VENDORS_PER_CART
  ) {
    const existingVendorId = currentVendorId || currentItems[0]?.item.vendorId || null;
    const existingVendorName =
      currentVendorName || currentItems[0]?.item.vendorName || 'another shop';
    return {
      result: {
        success: false,
        conflict: true,
        existingVendorId,
        existingVendorName,
        existingItems: currentItems,
        error: `Your cart contains items from ${existingVendorName}. Only one shop per order is allowed.`,
      },
    };
  }

  const existingIndex = currentItems.findIndex((i) => i.item.id === item.id);
  if (existingIndex > -1) {
    const updated = currentItems.map((ci, idx) =>
      idx === existingIndex ? { ...ci, item, quantity: ci.quantity + qty } : ci
    );
    return {
      result: { success: true },
      nextState: {
        items: updated,
        currentVendorId: currentVendorId || item.vendorId,
        currentVendorName: currentVendorName || item.vendorName || null,
      },
    };
  }

  return {
    result: { success: true },
    nextState: {
      items: [...currentItems, { item, quantity: qty }],
      currentVendorId: item.vendorId,
      currentVendorName: item.vendorName || null,
    },
  };
}

/**
 * Adds multiple items from the same vendor, or reports a single-shop conflict if another
 * vendor already owns the cart.
 */
export function applyAddBasketToCart(
  currentItems: CartItem[],
  currentVendorId: string | null,
  currentVendorName: string | null,
  entries: BatchCartEntry[]
): { result: AddItemResult; nextState?: CartMutationOutcome } {
  const validEntries = entries.filter((e) => e.quantity > 0);
  if (validEntries.length === 0) {
    return { result: { success: false, error: 'No items to add.' } };
  }

  const targetVendorId = validEntries[0].item.vendorId;
  const targetVendorName = validEntries[0].item.vendorName || 'this shop';
  const distinctVendors = new Set(currentItems.map((i) => i.item.vendorId).filter(Boolean));

  if (
    currentItems.length > 0 &&
    !distinctVendors.has(targetVendorId) &&
    distinctVendors.size >= MAX_VENDORS_PER_CART
  ) {
    const existingVendorId = currentVendorId || currentItems[0]?.item.vendorId || null;
    const existingVendorName =
      currentVendorName || currentItems[0]?.item.vendorName || 'another shop';
    return {
      result: {
        success: false,
        conflict: true,
        existingVendorId,
        existingVendorName,
        existingItems: currentItems,
        error: `Your cart contains items from ${existingVendorName}. Only one shop per order is allowed.`,
      },
    };
  }

  const nextItems = currentItems.map((ci) => ({ ...ci }));
  for (const entry of validEntries) {
    if (entry.item.vendorId !== targetVendorId) continue;
    const qty = Math.max(1, Math.round(entry.quantity));
    const idx = nextItems.findIndex((ci) => ci.item.id === entry.item.id);
    if (idx > -1) {
      nextItems[idx] = { ...nextItems[idx], item: entry.item, quantity: nextItems[idx].quantity + qty };
    } else {
      nextItems.push({ item: entry.item, quantity: qty });
    }
  }

  return {
    result: { success: true },
    nextState: {
      items: nextItems,
      currentVendorId: targetVendorId,
      currentVendorName: currentVendorName || targetVendorName,
    },
  };
}

/**
 * Sets an item's exact quantity, removing it when quantity <= 0.
 */
export function applySetCartItemQuantity(
  currentItems: CartItem[],
  currentVendorId: string | null,
  currentVendorName: string | null,
  itemId: string,
  quantity: number
): CartMutationOutcome {
  const normalizedQty = Math.round(quantity);
  if (normalizedQty <= 0) {
    const remaining = currentItems.filter((i) => i.item.id !== itemId);
    return {
      items: remaining,
      currentVendorId: remaining.length === 0 ? null : currentVendorId,
      currentVendorName: remaining.length === 0 ? null : currentVendorName,
    };
  }

  return {
    items: currentItems.map((ci) =>
      ci.item.id === itemId ? { ...ci, quantity: normalizedQty } : ci
    ),
    currentVendorId,
    currentVendorName,
  };
}

/**
 * Replaces the entire cart atomically with items from a target shop while preserving one
 * snapshot for Undo.
 */
export function applyReplaceCartWithItems(
  currentItems: CartItem[],
  currentVendorId: string | null,
  currentVendorName: string | null,
  entries: BatchCartEntry[],
  nextVendorId?: string | null,
  nextVendorName?: string | null
): CartMutationOutcome {
  const validEntries = entries.filter((e) => e.quantity > 0);
  const snapshot = createCartSnapshot(currentItems, currentVendorId, currentVendorName);

  if (validEntries.length === 0) {
    return {
      items: [],
      currentVendorId: null,
      currentVendorName: null,
      previousCartSnapshot: snapshot,
    };
  }

  const resolvedVendorId = nextVendorId || validEntries[0].item.vendorId;
  const resolvedVendorName = nextVendorName || validEntries[0].item.vendorName || null;

  return {
    items: validEntries.map((e) => ({
      item: e.item,
      quantity: Math.max(1, Math.round(e.quantity)),
    })),
    currentVendorId: resolvedVendorId,
    currentVendorName: resolvedVendorName,
    previousCartSnapshot: snapshot,
  };
}

/**
 * Parses live inventory broadcast updates for a cart item and returns updated cart items +
 * user-facing alert records whenever stock or price changes.
 */
export function applyInventoryEventToCart(
  currentItems: CartItem[],
  existingAlerts: Record<string, CartInventoryAlert>,
  vendorId: string,
  action: 'added' | 'updated' | 'deleted',
  rawItem: Record<string, unknown>
): InventorySyncOutcome {
  const rawId = typeof rawItem.id === 'string' ? rawItem.id : '';
  if (!rawId) {
    return { items: currentItems, cartInventoryAlerts: existingAlerts, changedAlerts: [] };
  }

  const target = currentItems.find(
    (ci) => ci.item.id === rawId && (!ci.item.vendorId || ci.item.vendorId === vendorId)
  );
  if (!target) {
    return { items: currentItems, cartInventoryAlerts: existingAlerts, changedAlerts: [] };
  }

  const nextIsInStock =
    action === 'deleted'
      ? false
      : typeof rawItem.isInStock === 'boolean'
      ? rawItem.isInStock
      : typeof rawItem.in_stock === 'boolean'
      ? rawItem.in_stock
      : target.item.isInStock;

  let nextPricePaise = target.item.pricePaise;
  if (typeof rawItem.pricePaise === 'number' && Number.isFinite(rawItem.pricePaise)) {
    nextPricePaise = Math.round(rawItem.pricePaise);
  } else if (typeof rawItem.price_paise === 'number' && Number.isFinite(rawItem.price_paise)) {
    nextPricePaise = Math.round(rawItem.price_paise);
  } else if (typeof rawItem.price === 'number' && Number.isFinite(rawItem.price)) {
    nextPricePaise = Math.round(rawItem.price * 100);
  }

  let nextMrpPaise = target.item.mrpPaise;
  if (typeof rawItem.mrpPaise === 'number' && Number.isFinite(rawItem.mrpPaise)) {
    nextMrpPaise = Math.round(rawItem.mrpPaise);
  } else if (typeof rawItem.mrp === 'number' && Number.isFinite(rawItem.mrp)) {
    nextMrpPaise = Math.round(rawItem.mrp * 100);
  }

  const nextAlerts: Record<string, CartInventoryAlert> = { ...existingAlerts };
  const changedAlerts: CartInventoryAlert[] = [];
  const itemName = target.item.nameEn || 'Item';

  if (target.item.isInStock !== false && nextIsInStock === false) {
    const alert: CartInventoryAlert = {
      itemId: rawId,
      itemName,
      vendorId,
      type: 'oos',
      message: `${itemName} is now out of stock at ${target.item.vendorName || 'this store'}.`,
      createdAt: Date.now(),
    };
    nextAlerts[rawId] = alert;
    changedAlerts.push(alert);
  } else if (target.item.isInStock === false && nextIsInStock === true) {
    if (nextAlerts[rawId]?.type === 'oos') {
      delete nextAlerts[rawId];
    }
  }

  if (nextIsInStock !== false && nextPricePaise !== target.item.pricePaise) {
    const oldRupees = Math.round(target.item.pricePaise / 100);
    const newRupees = Math.round(nextPricePaise / 100);
    const alert: CartInventoryAlert = {
      itemId: rawId,
      itemName,
      vendorId,
      type: 'price_changed',
      message: `Price updated for ${itemName}: ₹${oldRupees} -> ₹${newRupees}`,
      oldPricePaise: target.item.pricePaise,
      newPricePaise: nextPricePaise,
      createdAt: Date.now(),
    };
    nextAlerts[rawId] = alert;
    changedAlerts.push(alert);
  }

  const updatedItems = currentItems.map((ci) =>
    ci.item.id === rawId
      ? {
          ...ci,
          item: {
            ...ci.item,
            isInStock: nextIsInStock,
            pricePaise: nextPricePaise,
            mrpPaise: nextMrpPaise,
          },
        }
      : ci
  );

  return {
    items: updatedItems,
    cartInventoryAlerts: nextAlerts,
    changedAlerts,
  };
}
