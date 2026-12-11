import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Address, ClusterInfo, dusmintApi } from '@dusmint/api-client';
import { SavedAddressItem } from '../screens/location/data/locationData';
import {
  getCurrentGPSPosition,
  reverseGeocodeCoordinates,
  checkLocationPermission,
  checkLocationPermissionDetail,
  requestLocationAndNotificationPermissions,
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
  hasCheckedPermission: boolean;
  locationPermanentlyDenied: boolean;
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
  syncPermissionStatus: () => Promise<boolean>;
  resetLocationSession: () => void;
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
      userLatitude: 0,
      userLongitude: 0,
      gpsLatitude: null,
      gpsLongitude: null,
      userAddress: '',
      shortAddress: 'Tap to add address',
      locality: '',
      city: '',
      pincode: '',

      hasPermission: false,
      hasCheckedPermission: false,
      locationPermanentlyDenied: false,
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

      resetLocationSession: () =>
        set({
          savedAddresses: [],
          currentAddress: null,
          hasManualAddressSelection: false,
          userAddress: '',
          shortAddress: get().hasPermission ? 'Current Location' : 'Tap to add address',
          locality: '',
          city: '',
          pincode: '',
        }),

      syncPermissionStatus: async () => {
        const detail = await checkLocationPermissionDetail();
        set({
          hasPermission: detail.granted,
          locationPermanentlyDenied: detail.granted ? false : get().locationPermanentlyDenied || !detail.canAskAgain,
        });
        return detail.granted;
      },

      setUserLocation: (data) =>
        set({
          userLatitude: data.latitude,
          userLongitude: data.longitude,
          userAddress: data.address,
          shortAddress:
            data.shortAddress ||
            (data.locality ? `${data.locality}${data.city ? `, ${data.city}` : ''}` : 'Current Location'),
          locality: data.locality || 'Current Location',
          city: data.city || '',
          pincode: data.pincode || '',
        }),

      // Seamless GPS auto-detection called whenever the app opens
      autoDetectLocation: async () => {
        if (get().isLocating) return null;
        return await get().fetchUserLocation();
      },

      fetchUserLocation: async () => {
        set({ isLocating: true });
        try {
          const permRes = await requestLocationAndNotificationPermissions().catch(() => ({
            locationGranted: false,
            notificationGranted: true,
            canAskAgain: true,
          }));
          const permitted = await checkLocationPermission();
          set({
            hasPermission: permitted,
            hasCheckedPermission: true,
            locationPermanentlyDenied: permitted ? false : !permRes.canAskAgain,
          });

          if (!permitted) {
            set({ isLocating: false });
            return null;
          }

          const coords = await getCurrentGPSPosition();
          if (!coords) {
            set({ isLocating: false });
            return null;
          }

          set({
            hasPermission: true,
            gpsLatitude: coords.latitude,
            gpsLongitude: coords.longitude,
          });

          // Fetch real saved addresses from backend only (never retain seeded or shop addresses)
          const isValidCustomerAddr = (a: { id?: string; label?: string; houseNo?: string; streetArea?: string }) => {
            if (!a) return false;
            if ((a.label || '').toLowerCase() === 'shop' || (a.label || '').toLowerCase() === 'receiver') return false;
            if (a.id === 'addr-1' || a.id === 'addr-2') return false;
            const combined = `${a.houseNo || ''} ${a.streetArea || ''}`.toLowerCase();
            if (combined.includes('royal palms') && combined.includes('vijay nagar')) return false;
            if (combined.includes('shanti heights') && combined.includes('vijay nagar')) return false;
            return true;
          };

          let mergedSaved: SavedAddressItem[] = [];
          try {
            const backendAddrs = await dusmintApi.getSavedAddresses();
            if (Array.isArray(backendAddrs) && backendAddrs.length > 0) {
              const customerAddrs = backendAddrs.filter((a) => isValidCustomerAddr(a));
              const mapped: SavedAddressItem[] = customerAddrs.map((a) => ({
                id: a.id,
                label: (a.label ? a.label.charAt(0).toUpperCase() + a.label.slice(1) : 'Home') as any,
                name: a.label ? a.label.charAt(0).toUpperCase() + a.label.slice(1) : 'Home',
                houseNo: a.houseNo || '',
                streetArea: a.streetArea || a.landmark || '',
                landmark: a.landmark,
                pincode: a.pincode || '',
                distanceKm: '0.2 km',
                latitude: a.latitude || coords.latitude,
                longitude: a.longitude || coords.longitude,
                isSelected: false,
                isDefault: a.isDefault || false,
              }));
              const deduped: SavedAddressItem[] = [];
              for (const m of mapped) {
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
            } else {
              // Empty saved addresses in backend -> ensure local cache stays empty too
              mergedSaved = [];
            }
          } catch {
            mergedSaved = get().savedAddresses.filter((a) => isValidCustomerAddr(a));
          }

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

          // Fresh user with 0 saved addresses -> keep temporary live GPS coords ONLY (do NOT save to DB or savedAddresses)
          const resolved = await reverseGeocodeCoordinates(coords.latitude, coords.longitude);
          set({
            savedAddresses: [],
            currentAddress: null,
            hasManualAddressSelection: false,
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
        const res = await promptEnableLocation();
        set({
          hasPermission: res.granted,
          hasCheckedPermission: true,
          locationPermanentlyDenied: res.granted ? false : res.permanentlyDenied,
        });
        if (res.granted) {
          await get().fetchUserLocation();
        }
        return res.granted;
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
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        const cleanSaved = (state.savedAddresses || []).filter((a) => {
          if (!a) return false;
          if ((a.label || '').toLowerCase() === 'shop') return false;
          if (a.id === 'addr-1' || a.id === 'addr-2') return false;
          const combined = `${a.houseNo || ''} ${a.streetArea || ''} ${a.landmark || ''}`.toLowerCase();
          if (combined.includes('royal palms') && combined.includes('vijay nagar')) return false;
          if (combined.includes('shanti heights') && combined.includes('vijay nagar')) return false;
          return true;
        });
        state.savedAddresses = cleanSaved;
        if (cleanSaved.length === 0) {
          state.currentAddress = null;
          state.hasManualAddressSelection = false;
        }
      },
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
