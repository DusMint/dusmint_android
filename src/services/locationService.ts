/**
 * Deduplicate repeated locality and administrative names common in Indian reverse-geocoding (e.g. Ola Maps/OSM)
 */
export function deduplicateAddress(rawAddress: string): string {
  if (!rawAddress) return '';
  const parts = rawAddress.split(',').map((p) => p.trim()).filter(Boolean);
  const result: string[] = [];

  for (const part of parts) {
    if (part.toLowerCase() === 'india') continue;

    // Extract significant words (strip trailing 's' for basic singularization)
    const words = part
      .toLowerCase()
      .split(/[\s\-_]+/)
      .map((w) => w.replace(/[^a-z0-9]/g, ''))
      .map((w) => (w.endsWith('s') && w.length > 4 ? w.slice(0, -1) : w))
      .filter((w) => w.length >= 3);

    if (words.length === 0) {
      result.push(part);
      continue;
    }

    // Check if this part's significant words are already covered by an existing segment
    const alreadyCovered = result.some((existing) => {
      const existingWords = existing
        .toLowerCase()
        .split(/[\s\-_]+/)
        .map((w) => w.replace(/[^a-z0-9]/g, ''))
        .map((w) => (w.endsWith('s') && w.length > 4 ? w.slice(0, -1) : w))
        .filter((w) => w.length >= 3);

      return words.every((w) => existingWords.includes(w));
    });

    if (!alreadyCovered) {
      result.push(part);
    }
  }

  return result.join(', ');
}

import * as Location from 'expo-location';
import { Platform, Linking, PermissionsAndroid } from 'react-native';

const OLA_KEY = process.env.EXPO_PUBLIC_OLA_MAPS_API_KEY;
const PLACES_KEY = process.env.EXPO_PUBLIC_PLACES_API_KEY;

export interface ResolvedLocation {
  fullAddress: string;
  shortAddress: string;
  locality: string;
  city: string;
  pincode: string;
  latitude: number;
  longitude: number;
}

export interface AutocompleteResult {
  id: string;
  title: string;
  subtitle: string;
  lat: number;
  lng: number;
  address: string;
}

/**
 * Strict geographical bounding box for India (Lat: 6.0 to 37.5, Lng: 68.0 to 97.5)
 */
function isWithinIndia(lat?: number, lng?: number, address?: string): boolean {
  if (lat && lng && (lat !== 0 || lng !== 0)) {
    if (lat < 6.0 || lat > 37.5 || lng < 68.0 || lng > 97.5) {
      return false;
    }
  }

  if (address) {
    const lower = address.toLowerCase();
    const foreignIndicators = [
      'united states', 'usa', 'canada', 'united kingdom', 'london', 'dubai', 'uae',
      'singapore', 'australia', 'germany', 'france', 'china', 'pakistan', 'bangladesh',
      'nepal', 'sri lanka', 'japan', 'russia', 'malaysia', 'thailand', 'california', 'texas', 'new york',
    ];
    for (const term of foreignIndicators) {
      if (lower.includes(term) && !lower.includes('india')) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Haversine formula to calculate distance in km between two lat/lng coordinates
 */
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

/**
 * Multi-tier Reverse Geocoding:
 * 1. Primary: Ola Maps Reverse Geocoding API
 * 2. Fallback: Expo Location native reverse geocode
 */
export async function reverseGeocodeCoordinates(
  latitude: number,
  longitude: number
): Promise<ResolvedLocation> {
  let fullAddress = '';
  let shortAddress = '';
  let locality = '';
  let city = '';
  let pincode = '';

  // 1. Primary: Ola Maps Reverse Geocoding
  try {
    if (OLA_KEY) {
      const url = `https://api.olamaps.io/places/v1/reverse-geocode?latlng=${latitude},${longitude}&api_key=${OLA_KEY}`;
      const res = await fetch(url);
      const data = await res.json();

      if (data.status === 'ok' && data.results && data.results.length > 0) {
        const primary = data.results[0];
        fullAddress = primary.formatted_address || '';

        let streetPart = '';
        if (primary.address_components && Array.isArray(primary.address_components)) {
          const streetNumComp = primary.address_components.find((c: any) =>
            c.types?.includes('street_number') || c.types?.includes('premise')
          );
          const routeComp = primary.address_components.find((c: any) =>
            c.types?.includes('route') || c.types?.includes('road')
          );
          const sublocalityComp = primary.address_components.find((c: any) =>
            c.types?.includes('sublocality_level_1') ||
            c.types?.includes('sublocality') ||
            c.types?.includes('neighborhood')
          );
          const localityComp = primary.address_components.find((c: any) =>
            c.types?.includes('locality')
          );
          const cityComp = primary.address_components.find((c: any) =>
            c.types?.includes('administrative_area_level_2') || c.types?.includes('city')
          );
          const pinComp = primary.address_components.find((c: any) =>
            c.types?.includes('postal_code')
          );

          const streetPieces = [
            streetNumComp?.long_name || streetNumComp?.short_name,
            routeComp?.long_name || routeComp?.short_name,
          ].filter(Boolean);
          streetPart = streetPieces.join(', ');

          if (sublocalityComp) locality = sublocalityComp.long_name || sublocalityComp.short_name;
          if (localityComp && !locality) locality = localityComp.long_name || localityComp.short_name;
          if (cityComp) city = cityComp.long_name || cityComp.short_name;
          if (pinComp) pincode = pinComp.long_name || pinComp.short_name;
        }

        // Build an accurate street-level short address for the home header
        if (streetPart && locality) {
          shortAddress = `${streetPart}, ${locality}`;
        } else if (fullAddress) {
          // Take the first 2-3 meaningful segments from Ola Maps formatted_address (includes street + area)
          const segments = fullAddress
            .split(',')
            .map((s: string) => s.trim())
            .filter((s: string) => s && !/^\d{6}$/.test(s) && s.toLowerCase() !== 'india');
          shortAddress = segments.slice(0, 3).join(', ');
        } else {
          shortAddress = locality ? `${locality}${city ? `, ${city}` : ''}` : primary.name || 'Current Location';
        }
      }
    }
  } catch (err) {
    console.warn('[LocationService] Ola reverse geocode unavailable, falling back:', err);
  }

  // 2. Fallback: Expo Location Reverse Geocode
  if (!fullAddress) {
    try {
      const results = await Location.reverseGeocodeAsync({ latitude, longitude });
      if (results && results.length > 0) {
        const addr = results[0];
        const safeName = addr.name && !addr.name.includes('+') ? addr.name : null;
        const parts = [
          safeName,
          addr.streetNumber,
          addr.street,
          addr.district,
          addr.city,
          addr.region,
          addr.postalCode,
        ];
        fullAddress = [...new Set(parts.filter(Boolean))].join(', ');
        locality = addr.district || addr.subregion || safeName || 'Current Location';
        city = addr.city || addr.region || '';
        pincode = addr.postalCode || '';
        shortAddress = locality ? `${locality}${city ? `, ${city}` : ''}` : safeName || 'Current Location';
      }
    } catch (err) {
      console.warn('[LocationService] Expo reverseGeocode error:', err);
    }
  }

  if (!fullAddress) {
    fullAddress = 'Current GPS Location';
    shortAddress = 'Current Location';
    locality = 'Current Location';
    city = '';
    pincode = '';
  }

  fullAddress = deduplicateAddress(fullAddress);
  shortAddress = deduplicateAddress(shortAddress);
  locality = deduplicateAddress(locality);

  if (!pincode && fullAddress) {
    const pinMatch = fullAddress.match(/\b(\d{6})\b/);
    if (pinMatch) pincode = pinMatch[1];
  }

  if (pincode && shortAddress && !shortAddress.includes(pincode)) {
    shortAddress = `${shortAddress}, ${pincode}`;
  }

  return {
    fullAddress,
    shortAddress: shortAddress || 'Current Location',
    locality: locality || 'Current Location',
    city: city || '',
    pincode: pincode || '',
    latitude,
    longitude,
  };
}

let permissionFlowPromise: Promise<{
  locationGranted: boolean;
  notificationGranted: boolean;
  canAskAgain: boolean;
}> | null = null;
let hasRequestedNotificationInSession = false;

/**
 * Prompts Location FIRST (sequentially, never concurrently with Notifications),
 * then asks Notification permission once settled so Android never suppresses Location.
 */
export async function requestLocationAndNotificationPermissions(): Promise<{
  locationGranted: boolean;
  notificationGranted: boolean;
  canAskAgain: boolean;
}> {
  if (permissionFlowPromise) {
    return permissionFlowPromise;
  }

  permissionFlowPromise = (async () => {
    let locationGranted = false;
    let notificationGranted = true;
    let canAskAgain = true;

    try {
      const perm = await Location.getForegroundPermissionsAsync().catch(() => ({
        status: 'undetermined',
        canAskAgain: true,
      }));
      if (perm.status === 'granted') {
        locationGranted = true;
        canAskAgain = true;
      } else {
        const req = await Location.requestForegroundPermissionsAsync().catch(() => ({
          status: 'denied',
          canAskAgain: false,
        }));
        locationGranted = req.status === 'granted';
        canAskAgain = locationGranted ? true : (req as any).canAskAgain !== false;
      }
    } catch {
      locationGranted = false;
    }

    if (
      Platform.OS === 'android' &&
      Number(Platform.Version) >= 33 &&
      !hasRequestedNotificationInSession
    ) {
      hasRequestedNotificationInSession = true;
      try {
        const hasNotif = await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
        );
        if (hasNotif) {
          notificationGranted = true;
        } else {
          // Wait briefly so Android finishes dismissing the Location dialog before showing Notification dialog
          await new Promise((resolve) => setTimeout(resolve, 450));
          const res = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
          );
          notificationGranted = res === PermissionsAndroid.RESULTS.GRANTED;
        }
      } catch {
        notificationGranted = false;
      }
    }

    return { locationGranted, notificationGranted, canAskAgain };
  })().finally(() => {
    permissionFlowPromise = null;
  });

  return permissionFlowPromise;
}

export async function checkNotificationPermission(): Promise<boolean> {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) {
    return true;
  }
  try {
    return await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  } catch {
    return true;
  }
}

export async function promptEnableNotifications(): Promise<boolean> {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) {
    return true;
  }
  try {
    const already = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    if (already) return true;

    const startedAt = Date.now();
    const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    const elapsedMs = Date.now() - startedAt;

    if (res === PermissionsAndroid.RESULTS.GRANTED) {
      return true;
    }
    if (res === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN || elapsedMs < 250) {
      Linking.openSettings();
    }
    return false;
  } catch {
    Linking.openSettings();
    return false;
  }
}

/**
 * Checks foreground location permission state
 */
export async function checkLocationPermission(): Promise<boolean> {
  try {
    const { status } = await Location.getForegroundPermissionsAsync().catch(() => ({ status: 'undetermined' }));
    return status === 'granted';
  } catch {
    return false;
  }
}

export async function checkLocationPermissionDetail(): Promise<{
  granted: boolean;
  canAskAgain: boolean;
}> {
  try {
    const perm = await Location.getForegroundPermissionsAsync().catch(() => ({
      status: 'undetermined',
      canAskAgain: true,
    }));
    return {
      granted: perm.status === 'granted',
      canAskAgain: perm.status === 'granted' ? true : (perm as any).canAskAgain !== false,
    };
  } catch {
    return { granted: false, canAskAgain: true };
  }
}

/**
 * Native Android 1-tap dialog first; only opens Settings if Android permanently denied ("Don't ask again").
 */
export async function promptEnableLocation(): Promise<{
  granted: boolean;
  permanentlyDenied: boolean;
}> {
  try {
    let { status } = await Location.getForegroundPermissionsAsync().catch(() => ({ status: 'undetermined' }));

    if (status !== 'granted') {
      const startedAt = Date.now();
      const req = await Location.requestForegroundPermissionsAsync().catch(() => ({
        status: 'denied',
        canAskAgain: false,
      }));
      const elapsedMs = Date.now() - startedAt;
      status = req.status;

      if (status !== 'granted') {
        const permDenied = (req as any).canAskAgain === false;
        if (permDenied && elapsedMs < 250) {
          Linking.openSettings();
        }
        return { granted: false, permanentlyDenied: permDenied };
      }
    }

    const servicesEnabled = await Location.hasServicesEnabledAsync().catch(() => false);
    if (!servicesEnabled) {
      if (Platform.OS === 'android') {
        try {
          await Location.enableNetworkProviderAsync();
        } catch {
          return { granted: true, permanentlyDenied: false };
        }
      } else {
        Linking.openSettings();
      }
    }

    return { granted: true, permanentlyDenied: false };
  } catch {
    return { granted: false, permanentlyDenied: false };
  }
}

/**
 * Instant GPS Position Acquisition (read-only permission check so background calls never collide with dialogs):
 * 1. Checks if Location.getForegroundPermissionsAsync() is granted
 * 2. Checks Location.getLastKnownPositionAsync (< 50ms instant fix)
 * 3. Requests Location.getCurrentPositionAsync (balanced accuracy)
 */
export async function getCurrentGPSPosition(): Promise<{ latitude: number; longitude: number } | null> {
  try {
    const { status } = await Location.getForegroundPermissionsAsync().catch(() => ({ status: 'undetermined' }));
    if (status !== 'granted') return null;

    const hasService = await Location.hasServicesEnabledAsync().catch(() => false);
    if (!hasService) return null;

    // 1. Instant Last Known Position (< 50ms)
    try {
      const last = await Location.getLastKnownPositionAsync();
      if (last?.coords && last.coords.latitude && last.coords.longitude) {
        return {
          latitude: last.coords.latitude,
          longitude: last.coords.longitude,
        };
      }
    } catch {
      // continue to current position
    }

    // 2. High/Balanced accuracy GPS fix
    try {
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      if (loc?.coords) {
        return {
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
        };
      }
    } catch (err) {
      console.warn('[LocationService] getCurrentPositionAsync fallback:', err);
    }
    return null;
  } catch (err) {
    console.warn('[LocationService] getCurrentGPSPosition error:', err);
    return null;
  }
}

/**
 * Autocomplete search for places (Vijay Nagar, Indore, etc.)
 */
export async function searchPlacesAutocomplete(query: string): Promise<AutocompleteResult[]> {
  if (!query || query.trim().length < 2) return [];

  // Ola Maps Autocomplete API
  try {
    if (OLA_KEY) {
      const url = `https://api.olamaps.io/places/v1/autocomplete?input=${encodeURIComponent(
        query.trim()
      )}&api_key=${OLA_KEY}`;
      const res = await fetch(url);
      const data = await res.json();

      if (data.status === 'ok' && data.predictions) {
        return data.predictions.map((p: any) => ({
          id: p.place_id,
          title: p.structured_formatting?.main_text || p.description.split(',')[0],
          subtitle: p.structured_formatting?.secondary_text || p.description,
          lat: p.geometry?.location?.lat || 22.7533,
          lng: p.geometry?.location?.lng || 75.8937,
          address: p.description,
        }));
      }
    }
  } catch (err) {
    console.warn('[LocationService] Ola Autocomplete error:', err);
  }

  return [];
}


/**
 * Fetch real road distance (km) and travel duration (mins) from Ola Maps Distance Matrix API
 */
export async function getOlaDistanceMatrix(
  originLat: number,
  originLng: number,
  destinations: Array<{ id: string; lat: number; lng: number }>
): Promise<Record<string, { distanceKm: number; durationMins: number }>> {
  const resultMap: Record<string, { distanceKm: number; durationMins: number }> = {};
  if (!OLA_KEY || !originLat || !originLng || destinations.length === 0) {
    return resultMap;
  }

  try {
    const origins = `${originLat},${originLng}`;
    const destStr = destinations.map((d) => `${d.lat},${d.lng}`).join('|');
    const url = `https://api.olamaps.io/routing/v1/distanceMatrix/basic?origins=${encodeURIComponent(
      origins
    )}&destinations=${encodeURIComponent(destStr)}&api_key=${OLA_KEY}`;

    const res = await fetch(url);
    const data = await res.json();
    const elements = data?.rows?.[0]?.elements;

    if (Array.isArray(elements)) {
      destinations.forEach((dest, idx) => {
        const el = elements[idx];
        if (el && el.status === 'OK' && typeof el.distance === 'number' && typeof el.duration === 'number') {
          const distanceKm = Math.max(0.1, Number((el.distance / 1000).toFixed(2)));
          const durationMins = Math.max(1, Math.round(el.duration / 60));
          resultMap[dest.id] = { distanceKm, durationMins };
        }
      });
    }
  } catch (err) {
    console.warn('[LocationService] Ola Distance Matrix error:', err);
  }

  return resultMap;
}
