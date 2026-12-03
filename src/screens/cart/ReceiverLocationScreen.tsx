import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import MapView, { PROVIDER_GOOGLE, Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { reverseGeocodeCoordinates } from '../../services/locationService';
import { useLocationStore } from '../../state/useLocationStore';
import { ReceiverDetails } from './data/cartData';

interface Props {
  route?: {
    params?: {
      onSelectReceiver?: (receiver: ReceiverDetails) => void;
    };
  };
}

export const ReceiverLocationScreen: React.FC<Props> = ({ route }) => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const mapRef = useRef<MapView>(null);

  const userLat = useLocationStore((s) => s.userLatitude) || 28.5355;
  const userLng = useLocationStore((s) => s.userLongitude) || 77.2603;

  const [coords, setCoords] = useState({ latitude: userLat, longitude: userLng });
  const [areaLocality, setAreaLocality] = useState('Fetching area...');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [houseNo, setHouseNo] = useState('');
  const [floorNo, setFloorNo] = useState('');
  const [buildingStreet, setBuildingStreet] = useState('');

  useEffect(() => {
    let active = true;
    reverseGeocodeCoordinates(coords.latitude, coords.longitude)
      .then((res) => {
        if (active && res?.fullAddress) {
          setAreaLocality(res.fullAddress);
        }
      })
      .catch(() => {
        if (active) setAreaLocality('Selected Map Location');
      });
    return () => {
      active = false;
    };
  }, [coords.latitude, coords.longitude]);

  const handleRegionChangeComplete = (region: Region) => {
    setCoords({
      latitude: region.latitude,
      longitude: region.longitude,
    });
  };

  const handleSave = () => {
    const cleanPhone = phone.replace(/[^0-9]/g, '');
    if (!name.trim()) {
      Alert.alert('Required', 'Please enter the receiver name.');
      return;
    }
    if (cleanPhone.length !== 10) {
      Alert.alert('Invalid Number', 'Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!houseNo.trim() || !floorNo.trim() || !buildingStreet.trim()) {
      Alert.alert(
        'Required Fields',
        'Please enter House/Flat No, Floor No, and Building/Street.'
      );
      return;
    }

    const receiver: ReceiverDetails = {
      name: name.trim(),
      phone: cleanPhone,
      houseNo: houseNo.trim(),
      floorNo: floorNo.trim(),
      buildingStreet: buildingStreet.trim(),
      areaLocality: areaLocality.trim(),
      latitude: coords.latitude,
      longitude: coords.longitude,
    };

    navigation.navigate({
      name: 'Cart',
      params: { selectedReceiver: receiver },
      merge: true,
    });
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Top Map Section */}
      <View style={styles.mapContainer}>
        <MapView
          ref={mapRef}
          provider={PROVIDER_GOOGLE}
          style={StyleSheet.absoluteFillObject}
          initialRegion={{
            latitude: coords.latitude,
            longitude: coords.longitude,
            latitudeDelta: 0.004,
            longitudeDelta: 0.004,
          }}
          onRegionChangeComplete={handleRegionChangeComplete}
          showsUserLocation
          showsMyLocationButton={false}
        />

        {/* Center Pin */}
        <View style={styles.centerPin} pointerEvents="none">
          <Ionicons name="location" size={36} color="#047A36" />
        </View>

        {/* Top Bar */}
        <View style={[styles.topBar, { top: Math.max(insets.top, 12) + 8 }]}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
          >
            <Ionicons name="arrow-back" size={20} color="#0F172A" />
          </TouchableOpacity>
          <View style={styles.titlePill}>
            <Text style={styles.titlePillText}>Select Receiver Location</Text>
          </View>
        </View>
      </View>

      {/* Bottom Sheet Form */}
      <View
        style={[
          styles.bottomSheet,
          { paddingBottom: Math.max(insets.bottom, 16) + 8 },
        ]}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.sheetTitle}>Receiver Details</Text>

          <View style={styles.areaBox}>
            <Ionicons name="location-outline" size={16} color="#047A36" />
            <Text style={styles.areaText} numberOfLines={2}>
              {areaLocality}
            </Text>
          </View>

          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Receiver Name *"
            placeholderTextColor="#94A3B8"
            style={styles.input}
          />
          <TextInput
            value={phone}
            onChangeText={(t) => setPhone(t.replace(/[^0-9]/g, '').slice(0, 10))}
            placeholder="10-digit Mobile Number *"
            placeholderTextColor="#94A3B8"
            keyboardType="phone-pad"
            maxLength={10}
            style={styles.input}
          />

          <View style={styles.rowInputs}>
            <TextInput
              value={houseNo}
              onChangeText={setHouseNo}
              placeholder="House / Flat No. *"
              placeholderTextColor="#94A3B8"
              style={[styles.input, { flex: 1 }]}
            />
            <TextInput
              value={floorNo}
              onChangeText={setFloorNo}
              placeholder="Floor No. *"
              placeholderTextColor="#94A3B8"
              style={[styles.input, { flex: 1 }]}
            />
          </View>

          <TextInput
            value={buildingStreet}
            onChangeText={setBuildingStreet}
            placeholder="Building / Street Name *"
            placeholderTextColor="#94A3B8"
            style={styles.input}
          />

          <TouchableOpacity
            onPress={handleSave}
            activeOpacity={0.88}
            style={styles.saveBtn}
          >
            <Text style={styles.saveBtnText}>Save Receiver Details</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  mapContainer: {
    flex: 1,
    position: 'relative',
  },
  centerPin: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginLeft: -18,
    marginTop: -36,
  },
  topBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 6,
  },
  titlePill: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 6,
  },
  titlePillText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 13.5,
    color: '#0F172A',
  },
  bottomSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 16,
    maxHeight: '55%',
    elevation: 12,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 10,
  },
  sheetTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 16,
    color: '#0F172A',
    marginBottom: 10,
  },
  areaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F0FDF4',
    padding: 10,
    borderRadius: 10,
    marginBottom: 10,
  },
  areaText: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: '#166534',
  },
  rowInputs: {
    flexDirection: 'row',
    gap: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13.5,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
    marginBottom: 10,
  },
  saveBtn: {
    backgroundColor: '#047A36',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  saveBtnText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 14.5,
    color: '#FFFFFF',
  },
});
