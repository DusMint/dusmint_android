/**
 * Centralized feature flags and category serviceability helpers for DusMint Customer App.
 */

export const ENABLE_LIVE_MEDICINE_ORDERS = false;

/**
 * Local debug switch for testing the MEDICAL "Coming soon in your area" screen:
 * - true  => forces unserviceable empty state even if backend/shops become available
 * - false => falls through to live serviceability / cluster availability check
 */
export const DEBUG_FORCE_MEDICAL_UNSERVICEABLE = true;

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
 */
export function isMedicineOnlyShop(shop?: {
  category?: string | null;
  categories?: string[] | null;
} | null): boolean {
  if (!shop) return false;
  const cats = parseShopCategories(shop.category, shop.categories);
  return cats.length > 0 && cats.every((c) => c === 'medicine');
}

/**
 * Determines whether Medical delivery is serviceable at the customer's current location.
 *
 * TODO: Plug in your backend cluster/pincode medical serviceability flag here
 * (e.g. Boolean(currentCluster?.medicalServiceable) && hasOpenMedicalShops)
 * when Medical ordering goes live and DEBUG_FORCE_MEDICAL_UNSERVICEABLE is set to false.
 */
export function resolveIsMedicalServiceable(params: {
  hasLiveMedicalShops: boolean;
  clusterMedicalServiceable?: boolean;
}): boolean {
  if (!ENABLE_LIVE_MEDICINE_ORDERS || DEBUG_FORCE_MEDICAL_UNSERVICEABLE) {
    return false;
  }
  if (typeof params.clusterMedicalServiceable === 'boolean') {
    return params.clusterMedicalServiceable;
  }
  return params.hasLiveMedicalShops;
}
