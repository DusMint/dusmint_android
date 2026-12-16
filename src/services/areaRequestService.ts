import AsyncStorage from '@react-native-async-storage/async-storage';
import { dusmintApi } from '@dusmint/api-client';

const AREA_REQUESTS_STORAGE_KEY = '@dusmint_service_area_requests_v1';
const ANONYMOUS_DEVICE_ID_KEY = '@dusmint_anon_device_id_v1';

export type DebugAreaRequestMode = 'normal' | 'force_error';

/**
 * Local debug switch for QA verification of the area request flow:
 * - 'normal': persists request locally with duplicate prevention
 * - 'force_error': simulates a failed request to test the error toast & retry state
 */
export const DEBUG_AREA_REQUEST_MODE: DebugAreaRequestMode = 'normal';

export interface ServiceAreaRequestPayload {
  userId: string;
  category: string;
  latitude: number;
  longitude: number;
  address: string;
  pincode: string;
  areaName: string;
  createdAt: string;
}

function normalizeAreaKey(category: string, pincode?: string, areaName?: string): string {
  const cat = category.trim().toLowerCase();
  const pin = (pincode || '').trim().toLowerCase();
  const area = (areaName || '').trim().toLowerCase();
  return `${cat}::${pin || area || 'unknown'}`;
}

async function getOrCreateAnonymousDeviceId(): Promise<string> {
  try {
    const existing = await AsyncStorage.getItem(ANONYMOUS_DEVICE_ID_KEY);
    if (existing) return existing;
    const generated = `anon-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    await AsyncStorage.setItem(ANONYMOUS_DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return `anon-${Date.now().toString(36)}`;
  }
}

async function readStoredRequests(): Promise<Record<string, ServiceAreaRequestPayload>> {
  try {
    const raw = await AsyncStorage.getItem(AREA_REQUESTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Checks whether this user/device has already requested this category for the current pincode/area.
 */
export async function hasRequestedServiceArea(params: {
  userId?: string | null;
  category: string;
  pincode?: string;
  areaName?: string;
}): Promise<boolean> {
  const effectiveUserId = params.userId || (await getOrCreateAnonymousDeviceId());
  const areaKey = normalizeAreaKey(params.category, params.pincode, params.areaName);
  const fullKey = `${effectiveUserId}::${areaKey}`;

  // TODO: Query backend GET /api/v1/service-area-requests/status when backend endpoint is added
  const stored = await readStoredRequests();
  return Boolean(stored[fullKey]);
}

/**
 * Submits (and persists) a "Request Medical in your area" signal with duplicate prevention.
 */
export async function submitServiceAreaRequest(params: {
  userId?: string | null;
  category: string;
  latitude: number;
  longitude: number;
  address: string;
  pincode: string;
  areaName: string;
}): Promise<ServiceAreaRequestPayload> {
  if (DEBUG_AREA_REQUEST_MODE === 'force_error') {
    await new Promise((r) => setTimeout(r, 450));
    throw new Error('Simulated area request error');
  }

  const effectiveUserId = params.userId || (await getOrCreateAnonymousDeviceId());
  const payload: ServiceAreaRequestPayload = {
    userId: effectiveUserId,
    category: params.category.trim().toLowerCase(),
    latitude: params.latitude,
    longitude: params.longitude,
    address: params.address,
    pincode: params.pincode,
    areaName: params.areaName,
    createdAt: new Date().toISOString(),
  };

  try {
    await dusmintApi.submitServiceAreaRequest({
      userId: effectiveUserId,
      category: payload.category,
      latitude: payload.latitude,
      longitude: payload.longitude,
      address: payload.address,
      pincode: payload.pincode,
      areaName: payload.areaName,
    });
  } catch {
    // Still cache locally so duplicate requests aren't spammed while offline
  }

  const areaKey = normalizeAreaKey(params.category, params.pincode, params.areaName);
  const fullKey = `${effectiveUserId}::${areaKey}`;
  const stored = await readStoredRequests();
  stored[fullKey] = payload;
  await AsyncStorage.setItem(AREA_REQUESTS_STORAGE_KEY, JSON.stringify(stored));

  return payload;
}

/** Clears saved area requests locally (handy during QA testing). */
export async function clearStoredServiceAreaRequests(): Promise<void> {
  await AsyncStorage.removeItem(AREA_REQUESTS_STORAGE_KEY);
}
