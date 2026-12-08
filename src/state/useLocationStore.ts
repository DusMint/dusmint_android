import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Address, ClusterInfo, dusmintApi } from '@dusmint/api-client';
import { SavedAddressItem } from '../screens/location/data/locationData';
import {
  getCurrentGPSPosition,
  reverseGeocodeCoordinates,
  checkLocationPermission,
  promptEnableLocation,
  calculateDistanceKm,
  ResolvedLocation,
} from '../services/locationService';

interface LocationState {
  // Coords & Address strings
  userLatitude: number;
  userLongitude: number;
  gpsLatitude: number | null;
  gpsLongitude: number | null;
  userAddress: string;
  shortAddress: string;
  locality: string;
  city: string;
  pincode: string;

  // Permissions & Loading
  hasPermission: boolean;
  isLocating: boolean;
  hasManualAddressSelection: boolean;

  // Backend Cluster state
  currentAddress: Address | null;
  currentCluster: ClusterInfo | null;
  isCheckingServiceability: boolean;
  savedAddresses: SavedAddressItem[];

  // Actions
  setAddress: (address: Address, isManual?: boolean) => void;
  setCluster: (cluster: ClusterInfo) => void;
  setUserLocation: (data: {
    latitude: number;
    longitude: number;
    address: string;
    shortAddress?: string;
    locality?: string;
    city?: string;
    pincode?: string;
  }) => void;
  autoDetectLocation: () => Promise<ResolvedLocation | null>;
  fetchUserLocation: () => Promise<ResolvedLocation | null>;
  handleEnableLocation: () => Promise<boolean>;
  checkLocationServiceability: (lat: number, lng: number) => Promise<boolean>;
  addSavedAddress: (address: SavedAddressItem) => void;
  setSavedAddresses: (addresses: SavedAddressItem[]) => void;
  deleteSavedAddress: (id: string) => void;
}

export function formatDistanceLabel(km: number): string {
  if (!Number.isFinite(km) || km < 0) return '0.2 km';
  if (km < 1) {
    return `${Math.max(50, Math.round(km * 1000))} m`;
  }
  return `${km.toFixed(1)} km`;
}

export function sortSavedAddressesByDistance(
  addresses: SavedAddressItem[],
  refLat?: number | null,
  refLng?: number | null
): SavedAddressItem[] {
  if (typeof refLat !== 'number' || typeof refLng !== 'number') {
    return addresses;
  }
  return [...addresses]
    .map((addr) => {
      const dist = calculateDistanceKm(refLat, refLng, addr.latitude, addr.longitude);
      return {
        addr: {
          ...addr,
          distanceKm: formatDistanceLabel(dist),
        },
        dist,
      };
    })
    .sort((a, b) => a.dist - b.dist)
    .map((entry) => entry.addr);
}

export function formatHeaderShortAddress(houseNo?: string | null, streetArea?: string | null): string {
  const flatOnly = (houseNo || '').replace(/,\s*Floor\s*.*$/i, '').trim();
  const rawParts = (streetArea || '')
    .split(',')
    .map((p) => p.replace(/\b\d{6}\b/g, '').trim())
    .filter(
      (p) =>
        p &&
        !/^(india|delhi|new delhi|madhya pradesh|west bengal|uttar pradesh|maharashtra|karnataka|tamil nadu)$/i.test(
          p
        )
    );
  const localityPart =
    rawParts.length >= 2 && !/^block\b/i.test(rawParts[1])
      ? rawParts[1]
      : rawParts[0] || '';
  return [flatOnly, localityPart].filter(Boolean).join(', ') || 'Set location';
}

export const useLocationStore = create<LocationState>()(
  persist(
    (set, get) => ({
      userLatitude: 22.7533,
      userLongitude: 75.8937,
      gpsLatitude: null,
      gpsLongitude: null,
      userAddress: 'Location permission needed',
      shortAddress: 'Tap to enable location access',
      locality: 'Set location',
      city: 'Indore',
      pincode: '452010',

      hasPermission: true,
      isLocating: false,
      hasManualAddressSelection: false,

      currentAddress: null,
      currentCluster: null,
      isCheckingServiceability: false,
      savedAddresses: [],

      addSavedAddress: (address) =>
        set((state) => ({
          savedAddresses: [
            address,
            ...state.savedAddresses.filter((a) => a.id !== address.id).map((a) => ({ ...a, isSelected: false })),
          ],
        })),

      setSavedAddresses: (savedAddresses) => set({ savedAddresses }),

      deleteSavedAddress: (id) =>
        set((state) => ({
          savedAddresses: state.savedAddresses.filter((a) => a.id !== id),
        })),

      setAddress: (address, isManual = true) =>
        set({
          currentAddress: address,
          hasManualAddressSelection: isManual,
          userLatitude: address.latitude,
          userLongitude: address.longitude,
          userAddress: `${address.houseNo ? address.houseNo + ', ' : ''}${address.streetArea}, ${address.pincode}`,
          shortAddress: formatHeaderShortAddress(address.houseNo, address.streetArea),
        }),

      setCluster: (cluster) => set({ currentCluster: cluster }),

      setUserLocation: (data) =>
        set({
          userLatitude: data.latitude,
          userLongitude: data.longitude,
          userAddress: data.address,
          shortAddress:
            data.shortAddress ||
            (data.locality ? `${data.locality}, ${data.city || 'Indore'}` : 'Vijay Nagar, Indore'),
          locality: data.locality || 'Vijay Nagar',
          city: data.city || 'Indore',
          pincode: data.pincode || '452010',
        }),

      // Seamless GPS auto-detection called whenever the app opens
      autoDetectLocation: async () => {
        if (get().isLocating) return null;
        return await get().fetchUserLocation();
      },

      fetchUserLocation: async () => {
        set({ isLocating: true });
        try {
          const coords = await getCurrentGPSPosition();
          if (!coords) {
            const permitted = await checkLocationPermission();
            set({ isLocating: false, hasPermission: permitted });
            return null;
          }

          set({
            hasPermission: true,
            gpsLatitude: coords.latitude,
            gpsLongitude: coords.longitude,
          });

          // Fetch saved addresses from backend so fresh app launches pick the nearest saved address
          let mergedSaved: SavedAddressItem[] = get().savedAddresses.filter(
            (a) => (a.label || '').toLowerCase() !== 'shop'
          );
          try {
            const backendAddrs = await dusmintApi.getSavedAddresses();
            if (Array.isArray(backendAddrs) && backendAddrs.length > 0) {
              const customerAddrs = backendAddrs.filter(
                (a) => (a.label || '').toLowerCase() !== 'shop'
              );
              const mapped: SavedAddressItem[] = customerAddrs.map((a) => ({
                id: a.id,
                label: (a.label ? a.label.charAt(0).toUpperCase() + a.label.slice(1) : 'Home') as any,
                name: a.label ? a.label.charAt(0).toUpperCase() + a.label.slice(1) : 'Home',
                houseNo: a.houseNo || 'Flat 402',
                streetArea: a.streetArea || a.landmark || 'Vijay Nagar, Indore',
                landmark: a.landmark,
                pincode: a.pincode || '',
                distanceKm: '0.2 km',
                latitude: a.latitude || coords.latitude,
                longitude: a.longitude || coords.longitude,
                isSelected: false,
                isDefault: a.isDefault || false,
              }));
              const unsyncedLocal = mergedSaved.filter((loc) => loc.id.startsWith('addr-'));
              const deduped: SavedAddressItem[] = [];
              for (const m of [...mapped, ...unsyncedLocal]) {
                const isDup = deduped.some(
                  (x) =>
                    x.id === m.id ||
                    (x.houseNo.toLowerCase() === m.houseNo.toLowerCase() &&
                      (x.streetArea.toLowerCase() === m.streetArea.toLowerCase() ||
                        (Math.abs(x.latitude - m.latitude) < 0.001 &&
                          Math.abs(x.longitude - m.longitude) < 0.001)))
                );
                if (!isDup) deduped.push(m);
              }
              mergedSaved = deduped;
            }
          } catch {}

          // Sort all saved addresses nearest-first from current GPS location
          const sortedSaved = sortSavedAddressesByDistance(
            mergedSaved,
            coords.latitude,
            coords.longitude
          );

          const state = get();
          if (sortedSaved.length > 0) {
            const activeManual = state.hasManualAddressSelection
              ? sortedSaved.find((a) => a.id === state.currentAddress?.id) ||
                sortedSaved.find((a) => a.isSelected)
              : null;

            const chosen = activeManual || sortedSaved[0];
            const finalSaved = sortedSaved.map((a) => ({
              ...a,
              isSelected: a.id === chosen.id,
            }));

            set({ savedAddresses: finalSaved });

            if (!activeManual) {
              get().setAddress(
                {
                  id: chosen.id,
                  userId: '',
                  label: (chosen.label || 'home').toLowerCase() as any,
                  houseNo: chosen.houseNo,
                  streetArea: chosen.streetArea,
                  landmark: chosen.landmark,
                  latitude: chosen.latitude,
                  longitude: chosen.longitude,
                  pincode: chosen.pincode,
                  isDefault: chosen.isDefault,
                },
                false
              );
            }

            set({ isLocating: false });
            get().checkLocationServiceability(chosen.latitude, chosen.longitude).catch(() => {});
            return null;
          }

          // Fresh user with 0 saved addresses -> reverse geocode current GPS and show with Home tag
          const resolved = await reverseGeocodeCoordinates(coords.latitude, coords.longitude);
          set({
            currentAddress: null,
            userLatitude: resolved.latitude,
            userLongitude: resolved.longitude,
            userAddress: resolved.fullAddress,
            shortAddress: resolved.shortAddress,
            locality: resolved.locality,
            city: resolved.city,
            pincode: resolved.pincode,
            isLocating: false,
          });

          // Background cluster serviceability check
          get().checkLocationServiceability(resolved.latitude, resolved.longitude).catch(() => {});

          return resolved;
        } catch (err) {
          console.warn('[useLocationStore] fetchUserLocation notice:', err);
          set({ isLocating: false });
          return null;
        }
      },

      handleEnableLocation: async () => {
        const success = await promptEnableLocation();
        set({ hasPermission: success });
        if (success) {
          await get().fetchUserLocation();
        }
        return success;
      },

      checkLocationServiceability: async (lat, lng) => {
        set({ isCheckingServiceability: true });
        try {
          const cluster = await dusmintApi.checkServiceability(lat, lng);
          set({ currentCluster: cluster, isCheckingServiceability: false });
          return cluster.isServiceable;
        } catch {
          set({ isCheckingServiceability: false });
          return false;
        }
      },
    }),
    {
      name: 'dusmint-location-storage',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        userLatitude: state.userLatitude,
        userLongitude: state.userLongitude,
        userAddress: state.userAddress,
        shortAddress: state.shortAddress,
        locality: state.locality,
        city: state.city,
        pincode: state.pincode,
        savedAddresses: state.savedAddresses,
        currentAddress: state.currentAddress,
      }),
    }
  )
);
