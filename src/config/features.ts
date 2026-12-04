/**
 * Centralized feature flags and store-type guards for DusMint Customer App.
 * Stage 1 keeps live medicine ordering behind ENABLE_LIVE_MEDICINE_ORDERS = false
 * so verified pharmacies can onboard first while customers see a polished Coming Soon UI.
 */

export const ENABLE_LIVE_MEDICINE_ORDERS = false;

/** Parse comma-separated category string/array into normalized lowercase tokens. */
export function parseShopCategories(
  category?: string | null,
  categories?: string[] | null
): string[] {
  const tokens = new Set<string>();
  if (category) {
    String(category)
      .split(',')
      .map((c) => c.trim().toLowerCase())
      .filter(Boolean)
      .forEach((c) => tokens.add(c));
  }
  if (Array.isArray(categories)) {
    categories
      .map((c) => String(c).trim().toLowerCase())
      .filter(Boolean)
      .forEach((c) => tokens.add(c));
  }
  return Array.from(tokens);
}

/**
 * Returns true if the shop's only category is 'medicine' (a dedicated pharmacy/chemist).
 * Multi-category stores (e.g. 'general_store,medicine') remain browsable for non-medicine items.
 */
export function isMedicineOnlyShop(shop?: {
  category?: string | null;
  categories?: string[] | null;
} | null): boolean {
  if (!shop) return false;
  const cats = parseShopCategories(shop.category, shop.categories);
  return cats.length > 0 && cats.every((c) => c === 'medicine');
}
