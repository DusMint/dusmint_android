import React, { useState, useRef, useEffect, useCallback } from 'react';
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
  Animated,
  Keyboard,
  StatusBar,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import {
  reverseGeocodeCoordinates,
  searchPlacesAutocomplete,
} from '../../services/locationService';
import { useLocationStore } from '../../state/useLocationStore';
import { ReceiverDetails } from './data/cartData';
import { IndiaFlag } from '../auth/widgets/IndiaFlag';

interface SearchPlaceItem {
  id: string;
  mainText: string;
  secondaryText: string;
  latitude: number;
  longitude: number;
}

const buildLeafletHtml = (lat: number, lng: number) => `
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var map = L.map('map', { zoomControl: false, attributionControl: false }).setView([${lat}, ${lng}], 17.5);
    L.tileLayer('https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', { maxZoom: 20 }).addTo(map);
    function notify(type, payload) {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify(Object.assign({ type: type }, payload || {})));
      }
    }
    map.on('movestart', function() { notify('MOVE_START'); });
    map.on('moveend', function() {
      var c = map.getCenter();
      notify('MOVE_END', { lat: c.lat, lng: c.lng });
    });
    window.panToLocation = function(nLat, nLng) {
      map.setView([nLat, nLng], 17.5, { animate: true });
    };
  </script>
</body>
</html>
`;

export const ReceiverLocationScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const statusBarHeight = Platform.OS === 'android' ? StatusBar.currentHeight || 24 : insets.top;
  const navigation = useNavigation<any>();
  const webViewRef = useRef<WebView>(null);

  const userLat = useLocationStore((s) => s.userLatitude) || 28.5355;
  const userLng = useLocationStore((s) => s.userLongitude) || 77.2603;

  const [initialCoords] = useState({ latitude: userLat, longitude: userLng });
  const [coords, setCoords] = useState({ latitude: userLat, longitude: userLng });
  const [areaLocality, setAreaLocality] = useState('Fetching area...');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [houseNo, setHouseNo] = useState('');
  const [floorNo, setFloorNo] = useState('');
  const [buildingStreet, setBuildingStreet] = useState('');

  // Search state (matching ConfirmLocationMapScreen)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchPlaceItem[]>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);

  // Pin Physics Animation (matching ConfirmLocationMapScreen)
  const pinLift = useRef(new Animated.Value(0)).current;
  const pinTranslateY = pinLift.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -18],
  });
  const pinScale = pinLift.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.15],
  });
  const shadowScale = pinLift.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.55],
  });
  const shadowOpacity = pinLift.interpolate({
    inputRange: [0, 1],
    outputRange: [0.35, 0.15],
  });

  const liftPin = useCallback(() => {
    Animated.spring(pinLift, {
      toValue: 1,
      friction: 6,
      tension: 120,
      useNativeDriver: true,
    }).start();
  }, [pinLift]);

  const dropPin = useCallback(() => {
    Animated.spring(pinLift, {
      toValue: 0,
      friction: 5,
      tension: 140,
      useNativeDriver: true,
    }).start();
  }, [pinLift]);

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

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      if (!q) setShowSearchResults(false);
      return;
    }

    let active = true;
    searchPlacesAutocomplete(q)
      .then((remote) => {
        if (!active || !remote) return;
        const mapped: SearchPlaceItem[] = remote.map((r) => ({
          id: r.id,
          mainText: r.title,
          secondaryText: r.address || r.subtitle,
          latitude: r.lat,
          longitude: r.lng,
        }));
        setSearchResults(mapped);
        setShowSearchResults(mapped.length > 0);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [searchQuery]);

  const handleSelectPlace = (place: SearchPlaceItem) => {
    Keyboard.dismiss();
    setShowSearchResults(false);
    setSearchQuery('');
    setAreaLocality(place.secondaryText || place.mainText);
    setCoords({ latitude: place.latitude, longitude: place.longitude });

    webViewRef.current?.injectJavaScript(
      `if (window.panToLocation) { window.panToLocation(${place.latitude}, ${place.longitude}); } true;`
    );

    Animated.sequence([
      Animated.spring(pinLift, { toValue: 1, friction: 6, useNativeDriver: true }),
      Animated.spring(pinLift, { toValue: 0, friction: 5, tension: 130, useNativeDriver: true }),
    ]).start();
  };

  const handleWebViewMessage = (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'MOVE_START') {
        liftPin();
      } else if (data.type === 'MOVE_END' && typeof data.lat === 'number' && typeof data.lng === 'number') {
        dropPin();
        setCoords({ latitude: data.lat, longitude: data.lng });
      }
    } catch {
      // ignore malformed message
    }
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
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {/* Top Map Section (Larger Map Viewport) */}
      <View style={styles.mapContainer}>
        <WebView
          ref={webViewRef}
          source={{ html: buildLeafletHtml(initialCoords.latitude, initialCoords.longitude) }}
          style={StyleSheet.absoluteFillObject}
          onMessage={handleWebViewMessage}
          javaScriptEnabled
        />

        {/* Animated Center Pin (Exact Saved Address Map Style) */}
        <View style={styles.centerPinOverlay} pointerEvents="none">
          <View style={styles.pinAnchorBox}>
            <Animated.View
              style={[
                styles.pinGroundShadow,
                {
                  transform: [{ scale: shadowScale }],
                  opacity: shadowOpacity,
                },
              ]}
            />
            <Animated.View
              style={[
                styles.pinLiftBody,
                {
                  transform: [{ translateY: pinTranslateY }, { scale: pinScale }],
                },
              ]}
            >
              <View style={styles.pulseCircle} />
              <View style={styles.pinHead}>
                <View style={styles.pinInnerDot} />
              </View>
              <View style={styles.pinStem} />
            </Animated.View>
          </View>
        </View>

        {/* Top Header: Back Button + Location Search Bar */}
        <View style={[styles.topHeader, { top: statusBarHeight + 6 }]}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
            activeOpacity={0.85}
          >
            <Ionicons name="arrow-back" size={20} color="#0F172A" />
          </TouchableOpacity>

          <View style={styles.searchBar}>
            <TextInput
              style={styles.searchInput}
              placeholder="Search for area, street name"
              placeholderTextColor="#777777"
              value={searchQuery}
              onChangeText={setSearchQuery}
              onFocus={() => {
                if (searchResults.length > 0) setShowSearchResults(true);
              }}
            />
            {searchQuery.length > 0 ? (
              <TouchableOpacity
                onPress={() => {
                  setSearchQuery('');
                  setShowSearchResults(false);
                }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="close-circle" size={18} color="#888888" />
              </TouchableOpacity>
            ) : (
              <Ionicons name="search" size={19} color="#555555" />
            )}
          </View>
        </View>

        {/* Search Suggestions Dropdown */}
        {showSearchResults && searchResults.length > 0 && (
          <View style={[styles.searchDropdownCard, { top: statusBarHeight + 58 }]}>
            <ScrollView
              style={{ maxHeight: 220 }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {searchResults.map((item, idx) => (
                <TouchableOpacity
                  key={item.id}
                  style={[
                    styles.searchResultRow,
                    idx !== searchResults.length - 1 && styles.rowDivider,
                  ]}
                  onPress={() => handleSelectPlace(item)}
                  activeOpacity={0.7}
                >
                  <View style={styles.searchIconBox}>
                    <Ionicons name="location-outline" size={19} color="#047A36" />
                  </View>
                  <View style={styles.searchTextCol}>
                    <Text style={styles.searchMainText} numberOfLines={1}>
                      {item.mainText}
                    </Text>
                    <Text style={styles.searchSubText} numberOfLines={1}>
                      {item.secondaryText}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}
      </View>

      {/* Bottom Scrollable Receiver Details Form */}
      <View
        style={[
          styles.bottomSheet,
          { paddingBottom: Math.max(insets.bottom, 16) },
        ]}
      >
        <Text style={styles.sheetHeading}>Receiver Details</Text>

        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.formScrollContent}
        >
          <View style={styles.areaBadge}>
            <Ionicons name="location-outline" size={16} color="#047A36" />
            <Text style={styles.areaText} numberOfLines={2}>
              {areaLocality}
            </Text>
          </View>

          {/* Row 1: Name + Mobile Number (with uneditable India Flag +91) */}
          <View style={styles.rowInputs}>
            <View style={{ flex: 0.95 }}>
              <View style={styles.fieldHeaderRow}>
                <Ionicons name="person-outline" size={13.5} color="#0F172A" />
                <Text style={styles.fieldLabel}>Receiver Name</Text>
              </View>
              <TextInput
                style={styles.input}
                placeholder="Full name *"
                placeholderTextColor="#94A3B8"
                value={name}
                onChangeText={setName}
              />
            </View>

            <View style={{ flex: 1.3 }}>
              <View style={styles.fieldHeaderRow}>
                <Ionicons name="call-outline" size={13.5} color="#0F172A" />
                <Text style={styles.fieldLabel}>Mobile Number</Text>
              </View>
              <View style={styles.phoneInputWrap}>
                <View style={styles.prefixBox}>
                  <IndiaFlag width={18} height={12} />
                  <Text style={styles.prefixText}>+91</Text>
                </View>
                <View style={styles.prefixDivider} />
                <TextInput
                  style={styles.phoneTextInput}
                  placeholder="10-digit *"
                  placeholderTextColor="#94A3B8"
                  keyboardType="phone-pad"
                  maxLength={10}
                  value={phone}
                  onChangeText={setPhone}
                />
              </View>
            </View>
          </View>

          {/* Row 2: House / Flat No. (wider) + Floor No. (smaller) */}
          <View style={styles.rowInputs}>
            <View style={{ flex: 1.75 }}>
              <View style={styles.fieldHeaderRow}>
                <Ionicons name="home-outline" size={13.5} color="#0F172A" />
                <Text style={styles.fieldLabel}>House / Flat No.</Text>
              </View>
              <TextInput
                style={styles.input}
                placeholder="e.g. Flat 402, Tower B *"
                placeholderTextColor="#94A3B8"
                value={houseNo}
                onChangeText={setHouseNo}
              />
            </View>

            <View style={{ flex: 0.85 }}>
              <View style={styles.fieldHeaderRow}>
                <Ionicons name="layers-outline" size={13.5} color="#0F172A" />
                <Text style={styles.fieldLabel}>Floor No.</Text>
              </View>
              <TextInput
                style={styles.input}
                placeholder="Floor *"
                placeholderTextColor="#94A3B8"
                value={floorNo}
                onChangeText={setFloorNo}
              />
            </View>
          </View>

          {/* Row 3: Building / Street Name */}
          <View style={styles.fieldHeaderRow}>
            <Ionicons name="business-outline" size={13.5} color="#0F172A" />
            <Text style={styles.fieldLabel}>Building / Street Name</Text>
          </View>
          <TextInput
            style={styles.input}
            placeholder="Apartment, Colony or Street *"
            placeholderTextColor="#94A3B8"
            value={buildingStreet}
            onChangeText={setBuildingStreet}
          />
        </ScrollView>

        <TouchableOpacity
          activeOpacity={0.88}
          onPress={handleSave}
          style={styles.saveBtn}
        >
          <Text style={styles.saveBtnText}>Save Receiver Details</Text>
        </TouchableOpacity>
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
  centerPinOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinAnchorBox: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  pinLiftBody: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseCircle: {
    position: 'absolute',
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: 'rgba(4, 122, 54, 0.15)',
  },
  pinHead: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#047A36',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.28,
    shadowRadius: 5,
    elevation: 6,
  },
  pinInnerDot: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
    backgroundColor: '#FFFFFF',
  },
  pinStem: {
    width: 4,
    height: 12,
    backgroundColor: '#047A36',
    marginTop: -2,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  pinGroundShadow: {
    position: 'absolute',
    bottom: 2,
    width: 18,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#1E293B',
  },
  topHeader: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    zIndex: 20,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 4,
    elevation: 4,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    height: 42,
    borderRadius: 21,
    paddingHorizontal: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 4,
    elevation: 4,
  },
  searchInput: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13.5,
    color: '#0F172A',
    paddingVertical: 0,
  },
  searchDropdownCard: {
    position: 'absolute',
    left: 16,
    right: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 10,
    zIndex: 30,
  },
  searchResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 10,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  searchIconBox: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F0FDF4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchTextCol: {
    flex: 1,
  },
  searchMainText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 13.5,
    color: '#0F172A',
  },
  searchSubText: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  bottomSheet: {
    maxHeight: '54%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 14,
    marginTop: -16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 12,
  },
  sheetHeading: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 16,
    color: '#0F172A',
    marginBottom: 8,
  },
  formScrollContent: {
    paddingBottom: 6,
  },
  areaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F0FDF4',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
  },
  areaText: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: '#166534',
    lineHeight: 17,
  },
  rowInputs: {
    flexDirection: 'row',
    gap: 10,
  },
  fieldHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 5,
  },
  fieldLabel: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12,
    color: '#0F172A',
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 14,
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    marginBottom: 10,
  },
  phoneInputWrap: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    marginBottom: 10,
  },
  prefixBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  prefixText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 13.5,
    color: '#0F172A',
    includeFontPadding: false,
  },
  prefixDivider: {
    width: 1,
    height: 22,
    backgroundColor: '#E2E8F0',
    marginHorizontal: 8,
  },
  phoneTextInput: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 0,
  },
  saveBtn: {
    backgroundColor: '#047A36',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  saveBtnText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 14.5,
    color: '#FFFFFF',
  },
});
