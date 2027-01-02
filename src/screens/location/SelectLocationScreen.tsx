import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  StatusBar,
  Alert,
  TouchableOpacity,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/types';
import {
  useLocationStore,
  formatHeaderShortAddress,
  sortSavedAddressesByDistance,
} from '../../state/useLocationStore';
import { dusmintApi } from '@dusmint/api-client';
import { deduplicateAddress } from '../../services/locationService';
import { useCartStore } from '../../state/useCartStore';

// Data & Widgets
import { SavedAddressItem } from './data/locationData';
import { LocationAppBar } from './widgets/LocationAppBar';
import { SavedAddressesCard } from './widgets/SavedAddressesCard';
import { AddNewAddressModal } from './widgets/AddNewAddressModal';

type Props = NativeStackScreenProps<RootStackParamList, any>;

export const SelectLocationScreen: React.FC<Props> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const setUserLocation = useLocationStore((s) => s.setUserLocation);
  const storeSavedAddresses = useLocationStore((s) => s.savedAddresses);
  const addSavedAddress = useLocationStore((s) => s.addSavedAddress);
  const setStoreSavedAddresses = useLocationStore((s) => s.setSavedAddresses);
  const deleteStoreSavedAddress = useLocationStore((s) => s.deleteSavedAddress);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Load real saved addresses from Supabase DB / Fastify backend
  const loadSavedAddresses = useCallback(async () => {
    try {
      const backendAddrs = await dusmintApi.getSavedAddresses();
      const state = useLocationStore.getState();
      const activeId = state.currentAddress?.id;
      const refLat = state.gpsLatitude ?? state.userLatitude;
      const refLng = state.gpsLongitude ?? state.userLongitude;
      const customerAddrs = (Array.isArray(backendAddrs) ? backendAddrs : []).filter((a) => {
        if ((a.label || '').toLowerCase() === 'shop' || (a.label || '').toLowerCase() === 'receiver') return false;
        const combined = `${a.houseNo || ''} ${a.streetArea || ''} ${a.landmark || ''}`.toLowerCase();
        if (combined.includes('shanti heights') && combined.includes('vijay nagar')) return false;
        return true;
      });
      const mapped: SavedAddressItem[] = customerAddrs.map((a, idx) => ({
        id: a.id,
        label: (a.label ? a.label.charAt(0).toUpperCase() + a.label.slice(1) : 'Home') as any,
        name: a.label ? a.label.charAt(0).toUpperCase() + a.label.slice(1) : 'Home',
        houseNo: a.houseNo || '',
        streetArea: a.streetArea || a.landmark || '',
        landmark: a.landmark,
        pincode: a.pincode || '',
        distanceKm: '0.2 km',
        latitude: a.latitude || refLat || 0,
        longitude: a.longitude || refLng || 0,
        isSelected: activeId ? a.id === activeId : idx === 0,
        isDefault: a.isDefault || false,
      }));
      const sorted = sortSavedAddressesByDistance(mapped, refLat, refLng);
      if (sorted.length === 0) {
        setStoreSavedAddresses([]);
        useLocationStore.setState({ currentAddress: null, hasManualAddressSelection: false });
      } else if (activeId && sorted.some((a) => a.id === activeId)) {
        setStoreSavedAddresses(sorted.map((a) => ({ ...a, isSelected: a.id === activeId })));
      } else {
        setStoreSavedAddresses(sorted.map((a, idx) => ({ ...a, isSelected: idx === 0 })));
      }
    } catch {
      // Maintain local store addresses
    }
  }, [setStoreSavedAddresses]);

  useFocusEffect(
    useCallback(() => {
      loadSavedAddresses();
    }, [loadSavedAddresses])
  );

  const handleSelectAddress = (address: SavedAddressItem) => {
    // 1. Mark as selected
    setStoreSavedAddresses(
      storeSavedAddresses.map((a) => ({
        ...a,
        isSelected: a.id === address.id,
      }))
    );

    // 2. Sync with global location store - compute proper shortAddress without losing real address!
    const shortAddr = deduplicateAddress(
      formatHeaderShortAddress(address.houseNo, address.streetArea || address.landmark)
    );

    const fullAddr = deduplicateAddress(
      [address.houseNo, address.streetArea, address.pincode].filter(Boolean).join(', ')
    );

    const currentCity = useLocationStore.getState().city;
    const inferredCity = address.streetArea?.includes('Delhi')
      ? 'Delhi'
      : address.streetArea?.includes('Indore')
      ? 'Indore'
      : currentCity || '';

    setUserLocation({
      latitude: address.latitude,
      longitude: address.longitude,
      address: fullAddr,
      shortAddress: shortAddr,
      locality: address.streetArea,
      city: inferredCity,
      pincode: address.pincode,
    });

    useLocationStore.getState().setAddress({
      id: address.id,
      userId: '',
      label: address.label.toLowerCase() as any,
      houseNo: address.houseNo,
      streetArea: address.streetArea,
      landmark: address.landmark,
      latitude: address.latitude,
      longitude: address.longitude,
      pincode: address.pincode,
      isDefault: address.isDefault,
    }, true);

    // Clear any "Order for someone else" receiver override & check if cart items belong within 10km of new location
    const cartState = useCartStore.getState();
    cartState.setSelectedReceiver(null);
    cartState.validateCartForLocation(address.latitude, address.longitude).catch(() => {});

    // 3. Pop back to Home / Cart
    navigation.goBack();
  };

  const handleEditAddress = (address: SavedAddressItem) => {
    const rawHouse = address.houseNo || '';
    const floorMatch = rawHouse.match(/^(.*?),\s*Floor\s*(.+)$/i);
    const parsedHouse = floorMatch ? floorMatch[1].trim() : rawHouse;
    const parsedFloor = floorMatch ? floorMatch[2].trim() : '';

    const rawLabel = (address.name || address.label || 'House').trim();
    const lowerLabel = rawLabel.toLowerCase();
    const initialTag: 'House' | 'Office' | 'Other' =
      lowerLabel === 'home' || lowerLabel === 'house'
        ? 'House'
        : lowerLabel === 'work' || lowerLabel === 'office'
        ? 'Office'
        : 'Other';

    navigation.navigate('LocationDetails', {
      editAddressId: address.id,
      initialTag,
      initialCustomTag: initialTag === 'Other' ? rawLabel : '',
      initialHouseNo: parsedHouse,
      initialFloorNo: parsedFloor,
      initialBuildingStreet: address.landmark || '',
      locality: address.streetArea,
      fullAddress: [address.streetArea, address.pincode].filter(Boolean).join(', '),
      latitude: address.latitude,
      longitude: address.longitude,
      pincode: address.pincode,
    });
  };

  const handleSaveNewAddress = (newAddr: SavedAddressItem) => {
    addSavedAddress(newAddr);
    handleSelectAddress(newAddr);
    dusmintApi.saveAddress({
      label: newAddr.label.toLowerCase() as any,
      houseNo: newAddr.houseNo,
      buildingName: newAddr.landmark,
      streetArea: newAddr.streetArea,
      landmark: newAddr.landmark,
      pincode: newAddr.pincode,
      latitude: newAddr.latitude,
      longitude: newAddr.longitude,
      isDefault: true,
    }).catch(() => {});
  };

  const handleSetDefault = async (address: SavedAddressItem) => {
    const previous = storeSavedAddresses;
    setStoreSavedAddresses(
      storeSavedAddresses.map((a) => ({
        ...a,
        isDefault: a.id === address.id,
      }))
    );
    if (!address.id.startsWith('addr-')) {
      try {
        await dusmintApi.updateAddress(address.id, {
          label: (address.label || 'other').toLowerCase() as any,
          houseNo: address.houseNo,
          buildingName: address.landmark,
          streetArea: address.streetArea,
          landmark: address.landmark,
          pincode: address.pincode,
          latitude: address.latitude,
          longitude: address.longitude,
          isDefault: true,
        });
      } catch {
        setStoreSavedAddresses(previous);
        Alert.alert('Update Failed', 'Could not set default address on the server. Please try again.');
      }
    }
  };

  const handleDeleteAddress = (address: SavedAddressItem) => {
    if (address.isSelected) {
      Alert.alert(
        'Cannot Delete',
        'This is your currently active delivery address. Please select another address first.'
      );
      return;
    }

    Alert.alert(
      'Delete Address',
      `Are you sure you want to delete "${address.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteStoreSavedAddress(address.id);
            dusmintApi.deleteAddress(address.id).catch(() => {});
          },
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" translucent={true} />

      {/* 1. App Bar */}
      <LocationAppBar onBackPress={() => navigation.goBack()} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          storeSavedAddresses.length === 0 && {
            paddingBottom: Math.max(insets.bottom, 16) + 12,
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <SavedAddressesCard
          addresses={storeSavedAddresses}
          onSelect={handleSelectAddress}
          onEdit={handleEditAddress}
          onSetDefault={handleSetDefault}
          onDelete={handleDeleteAddress}
          onAddNewAddress={() => navigation.navigate('ConfirmLocationMap')}
        />

        <View style={{ height: 24 }} />
      </ScrollView>

      {/* Sticky Bottom Add a New Address Button (only when addresses exist) */}
      {storeSavedAddresses.length > 0 && (
        <View
          style={[
            styles.bottomBar,
            { paddingBottom: Math.max(insets.bottom, 16) },
          ]}
        >
          <TouchableOpacity
            activeOpacity={0.88}
            onPress={() => navigation.navigate('ConfirmLocationMap')}
            style={styles.addBtn}
            accessibilityRole="button"
            accessibilityLabel="Add a New Address"
          >
            <Ionicons name="add" size={20} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Add a New Address</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Add New Address Modal */}
      <AddNewAddressModal
        visible={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSave={handleSaveNewAddress}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollContent: {
    paddingBottom: 24,
  },
  bottomBar: {
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#047A36',
    height: 48,
    borderRadius: 12,
    gap: 6,
  },
  addBtnText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 15,
    color: '#FFFFFF',
    includeFontPadding: false,
    lineHeight: 19,
    textAlignVertical: 'center',
  },
});
