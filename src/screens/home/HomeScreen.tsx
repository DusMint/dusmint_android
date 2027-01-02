import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  StatusBar,
  RefreshControl,
  TouchableOpacity,
  Platform,
  Image,
  Vibration,
  Linking,
  Animated,
  Modal,
  AppState,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CompositeScreenProps, useFocusEffect } from '@react-navigation/native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { MainTabParamList, RootStackParamList } from '../../navigation/types';
import { useCartStore } from '../../state/useCartStore';
import { addCartItemWithConflictGuard } from '../../utils/cartConflictPrompt';
import { useDropAnimationStore } from '../../state/useDropAnimationStore';
import { useLocationStore } from '../../state/useLocationStore';
import { getOlaDistanceMatrix } from '../../services/locationService';
import { useAuthStore } from '../../state/useAuthStore';
import { dusmintApi } from '@dusmint/api-client';
import { StoreCardSkeleton } from '../../ui/components/SkeletonLoader';
import { CatalogueItem, VendorShop } from '../../api-client/types';
import { CartStickyBar } from '../../ui/components/CartStickyBar';
import { InstamartColors, StoreShowcaseTokens } from '../../ui/theme/instamartTheme';
import { AppTypography, AppTextColors } from '../../ui/theme/appTypography';
import { useNetworkStore } from '../../state/useNetworkStore';
import {
  calculateDistanceKm,
  getCurrentGPSPosition,
} from '../../services/locationService';
import { OfflineFullScreenView } from '../../ui/components/OfflineFullScreenView';
import { Ionicons } from '@expo/vector-icons';

// Zomato Marketplace Widgets
import { HomeHeader } from './widgets/HomeHeader';
import { CategoryChips } from './widgets/CategoryChips';
import { StoreTypeStrip } from './widgets/StoreTypeStrip';
import { AllCategoriesSheet } from './widgets/AllCategoriesSheet';
import { StoreArchCards } from './widgets/StoreArchCards';
import { StoreShowcaseCard } from './widgets/StoreShowcaseCard';
import { ZomatoShopCard } from './widgets/ZomatoShopCard';
import { BrandBannerCarousel } from './widgets/BrandBannerCarousel';
import { FreeDeliveryStrip } from './widgets/FreeDeliveryStrip';
import { CategoryComingSoon } from '../../components/CategoryComingSoon';
import {
  ENABLE_LIVE_MEDICINE_ORDERS,
  isMedicineOnlyShop,
  resolveIsMedicalServiceable,
} from '../../config/features';

// Data
import {
  LOCAL_SHOPS,
  PromoBanner,
} from './data/homeData';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'HomeTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

export const HomeScreen: React.FC<Props> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const [showAllCategoriesSheet, setShowAllCategoriesSheet] = useState(false);
  const handleRikshoPress = useCallback(async () => {
    Vibration.vibrate(25);
    const deepLink = 'riksho://';
    const playStoreMarketUrl = 'market://details?id=com.riksho.customer';
    const playStoreWebUrl = 'https://play.google.com/store/apps/details?id=com.riksho.customer';

    try {
      const canOpen = await Linking.canOpenURL(deepLink);
      if (canOpen) {
        await Linking.openURL(deepLink);
        return;
      }
    } catch {
      // ignore deep link check error
    }

    try {
      const canOpenMarket = await Linking.canOpenURL(playStoreMarketUrl);
      if (canOpenMarket) {
        await Linking.openURL(playStoreMarketUrl);
        return;
      }
    } catch {
      // ignore market protocol error
    }

    try {
      await Linking.openURL(playStoreWebUrl);
    } catch (err) {
      console.warn('Failed to open Riksho app/store link', err);
    }
  }, []);

  const hasPermission = useLocationStore((s) => s.hasPermission);
  const hasCheckedPermission = useLocationStore((s) => s.hasCheckedPermission);
  const locationPermanentlyDenied = useLocationStore((s) => s.locationPermanentlyDenied);
  const savedAddresses = useLocationStore((s) => s.savedAddresses);
  const showPermissionBanner = hasCheckedPermission && !hasPermission;

  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight || 24) : 0
  );
  const HEADER_MAX_HEIGHT = topInset + (showPermissionBanner ? 178 : 140);

  const scrollY = useRef(new Animated.Value(0)).current;

  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isVegOnly = useAuthStore((s) => s.isVegOnly);
  const isOffline = useNetworkStore((s) => s.isOffline);
  const checkConnectivity = useNetworkStore((s) => s.checkConnectivity);
  const [refreshing, setRefreshing] = useState(false);
  const [shops, setShops] = useState<VendorShop[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedStoreType, setSelectedStoreType] = useState<string>('vegetables_fruits');
  const [activeFilter, setActiveFilter] = useState<'none' | 'fast' | 'rating' | 'offers' | 'veg'>('none');
  const [sortBy, setSortBy] = useState<'default' | 'speed' | 'rating' | 'distance'>('default');

  // Cart Store State
  const totalItemsCount = useCartStore((s) => s.getTotalItemsCount());
  const totalPaise = useCartStore((s) => s.getTotalPaise());
  const validateCartForLocation = useCartStore((s) => s.validateCartForLocation);

  // Location Store State (Persistent & Auto-Detected via GPS)
  const shortAddress = useLocationStore((s) => s.shortAddress);
  const locality = useLocationStore((s) => s.locality);
  const city = useLocationStore((s) => s.city);
  const userAddress = useLocationStore((s) => s.userAddress);
  const userLatitude = useLocationStore((s) => s.userLatitude);
  const userLongitude = useLocationStore((s) => s.userLongitude);
  const storePincode = useLocationStore((s) => s.pincode);
  const currentAddress = useLocationStore((s) => s.currentAddress);
  const currentCluster = useLocationStore((s) => s.currentCluster);
  const isCheckingServiceability = useLocationStore((s) => s.isCheckingServiceability);

  const [liveGpsCoords, setLiveGpsCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);

  useEffect(() => {
    if (!hasPermission) return;
    getCurrentGPSPosition()
      .then((pos) => {
        if (pos) setLiveGpsCoords(pos);
      })
      .catch(() => {});
  }, [hasPermission, currentAddress?.id, userLatitude, userLongitude]);

  const distanceAwayKm = useMemo(() => {
    const targetLat = currentAddress?.latitude ?? userLatitude;
    const targetLng = currentAddress?.longitude ?? userLongitude;
    if (
      !liveGpsCoords ||
      typeof targetLat !== 'number' ||
      typeof targetLng !== 'number'
    ) {
      return null;
    }
    const dist = calculateDistanceKm(
      liveGpsCoords.latitude,
      liveGpsCoords.longitude,
      targetLat,
      targetLng
    );
    return dist > 0.6 ? dist : null;
  }, [liveGpsCoords, currentAddress?.latitude, currentAddress?.longitude, userLatitude, userLongitude]);

  const locationLabel =
    savedAddresses.length > 0 && currentAddress?.label
      ? currentAddress.label.charAt(0).toUpperCase() + currentAddress.label.slice(1)
      : 'Current Location';

  const displayAddress = useMemo(() => {
    if (
      savedAddresses.length > 0 &&
      currentAddress &&
      (currentAddress.houseNo || currentAddress.streetArea)
    ) {
      return [currentAddress.houseNo, currentAddress.streetArea]
        .filter(Boolean)
        .join(', ');
    }
    if (!hasPermission) {
      return 'Tap to add address';
    }
    const raw =
      shortAddress ||
      userAddress ||
      (locality ? `${locality}${city ? `, ${city}` : ''}` : 'Fetching current location...');
    return raw.replace(/^To Home:\s*/i, '').replace(/^To:\s*/i, '');
  }, [savedAddresses.length, currentAddress, hasPermission, shortAddress, locality, city, userAddress]);

  // Filter & sort shops by category, 10 km radius & active quick filter pill (Zomato/Swiggy Style)
  const filteredShops = useMemo(() => {
    let list = ENABLE_LIVE_MEDICINE_ORDERS
      ? shops
      : shops.filter((shop) => !isMedicineOnlyShop(shop));

    if (userLatitude && userLongitude) {
      list = list.filter((shop) => {
        if (typeof shop.distanceKm === 'number') {
          return shop.distanceKm <= 10;
        }
        if (typeof shop.lat === 'number' && typeof shop.lng === 'number') {
          return calculateDistanceKm(userLatitude, userLongitude, shop.lat, shop.lng) <= 10;
        }
        return true;
      });
    }

    // Filter by active main Store Type tab (default legacy/empty category to 'vegetables_fruits')
    if (selectedStoreType) {
      list = list.filter((shop) => {
        const rawCat = (!shop.category || shop.category === 'groceries')
          ? 'vegetables_fruits'
          : shop.category;
        const cats = rawCat.split(',').map((c) => c.trim().toLowerCase());
        return cats.includes(selectedStoreType.toLowerCase());
      });
    }

    if (isVegOnly) {
      list = list.filter((shop) => shop.category !== 'meat');
    }
    if (selectedCategory !== 'all') {
      list = list.filter(
        (shop) =>
          shop.category === selectedCategory ||
          (shop.categories && shop.categories.includes(selectedCategory))
      );
    }

    if (activeFilter === 'fast') {
      list = list.filter((s) => (s.deliveryTimeMins || 15) <= 12);
    } else if (activeFilter === 'rating') {
      list = list.filter((s) => s.score >= 4.8);
    } else if (activeFilter === 'offers') {
      list = list.filter((s) => !!s.offersText);
    } else if (activeFilter === 'veg') {
      list = list.filter(
        (s) =>
          s.category === 'vegetables' ||
          (s.tags &&
            s.tags.some(
              (t) =>
                t.toLowerCase().includes('sabzi') ||
                t.toLowerCase().includes('veg') ||
                t.toLowerCase().includes('fruit')
            ))
      );
    }

    if (sortBy === 'speed') {
      list = [...list].sort(
        (a, b) =>
          (a.isOpen ? 0 : 1) - (b.isOpen ? 0 : 1) ||
          (a.deliveryTimeMins || 15) - (b.deliveryTimeMins || 15)
      );
    } else if (sortBy === 'rating') {
      list = [...list].sort(
        (a, b) => (a.isOpen ? 0 : 1) - (b.isOpen ? 0 : 1) || b.score - a.score
      );
    } else if (sortBy === 'distance') {
      list = [...list].sort(
        (a, b) =>
          (a.isOpen ? 0 : 1) - (b.isOpen ? 0 : 1) ||
          (a.distanceKm || 0) - (b.distanceKm || 0)
      );
    } else {
      list = [...list].sort((a, b) => (a.isOpen ? 0 : 1) - (b.isOpen ? 0 : 1));
    }

    return list;
  }, [shops, selectedStoreType, selectedCategory, activeFilter, sortBy, isVegOnly, userLatitude, userLongitude]);

  const [liveItems, setLiveItems] = useState<CatalogueItem[]>([]);
  const cartItems = useCartStore((s) => s.items);
  const addItem = useCartStore((s) => s.addItem);
  const incrementItem = useCartStore((s) => s.incrementItem);
  const decrementItem = useCartStore((s) => s.decrementItem);

  const itemsByVendor = useMemo(() => {
    const map = new Map<string, CatalogueItem[]>();
    for (const item of liveItems) {
      const arr = map.get(item.vendorId) || [];
      arr.push(item);
      map.set(item.vendorId, arr);
    }
    return map;
  }, [liveItems]);

  const nearestTop3Shops = useMemo(() => {
    return [...filteredShops]
      .sort(
        (a, b) =>
          (a.isOpen ? 0 : 1) - (b.isOpen ? 0 : 1) ||
          (a.distanceKm ?? 999) - (b.distanceKm ?? 999)
      )
      .slice(0, 3);
  }, [filteredShops]);

  const remainingShops = useMemo(() => {
    const top3Ids = new Set(nearestTop3Shops.map((s) => s.id));
    return filteredShops.filter((s) => !top3Ids.has(s.id));
  }, [filteredShops, nearestTop3Shops]);

  const [isLoadingStores, setIsLoadingStores] = useState(true);

  const isMedicalSelected = selectedStoreType === 'medicine';
  const isMedicalLoading =
    isMedicalSelected && (isLoadingStores || isCheckingServiceability);
  // TODO: Replace/pass your cluster-level `medicalServiceable` flag from backend serviceability API
  const isMedicalServiceable = resolveIsMedicalServiceable({
    hasLiveMedicalShops: filteredShops.length > 0,
    clusterMedicalServiceable: (currentCluster as { medicalServiceable?: boolean } | null)
      ?.medicalServiceable,
  });
  const isMedicalComingSoon =
    isMedicalSelected && !isMedicalLoading && !isMedicalServiceable;

  const loadShops = useCallback(async () => {
    try {
      const [vendorsRes, itemsRes] = await Promise.allSettled([
        dusmintApi.getAllVendors(),
        dusmintApi.getAllItems(),
      ]);
      if (itemsRes.status === 'fulfilled' && Array.isArray(itemsRes.value)) {
        setLiveItems(itemsRes.value);
      }
      const liveShops =
        vendorsRes.status === 'fulfilled' && Array.isArray(vendorsRes.value)
          ? vendorsRes.value
          : [];
      const { userLatitude: uLat, userLongitude: uLng } = useLocationStore.getState();

      if (uLat && uLng && liveShops.length > 0) {
        const withHaversine = liveShops.map((s) => {
          if (typeof s.lat === 'number' && typeof s.lng === 'number') {
            const d = calculateDistanceKm(uLat, uLng, s.lat, s.lng);
            return { ...s, distanceKm: d };
          }
          return s;
        });

        const dests = withHaversine
          .filter((s) => typeof s.lat === 'number' && typeof s.lng === 'number')
          .map((s) => ({ id: s.id, lat: s.lat as number, lng: s.lng as number }));

        if (dests.length > 0) {
          const olaMatrix = await getOlaDistanceMatrix(uLat, uLng, dests);
          const enriched = withHaversine.map((s) => {
            const match = olaMatrix[s.id];
            if (match) {
              return {
                ...s,
                distanceKm: match.distanceKm,
                deliveryTimeMins: match.durationMins,
              };
            }
            return s;
          });
          setShops(enriched);
          return;
        }
        setShops(withHaversine);
        return;
      }

      setShops(liveShops);
    } catch {
      // Keep current list on transient network error
    } finally {
      setIsLoadingStores(false);
    }
  }, []);

  // Re-compute Ola Maps distance & ETA whenever user location updates
  useEffect(() => {
    if (!userLatitude || !userLongitude) return;
    validateCartForLocation(userLatitude, userLongitude, shops).catch(() => {});
    if (shops.length === 0) return;
    const dests = shops
      .filter((s) => typeof s.lat === 'number' && typeof s.lng === 'number')
      .map((s) => ({ id: s.id, lat: s.lat as number, lng: s.lng as number }));
    if (dests.length === 0) return;

    let cancelled = false;
    getOlaDistanceMatrix(userLatitude, userLongitude, dests).then((olaMatrix) => {
      if (cancelled || Object.keys(olaMatrix).length === 0) return;
      setShops((prev) =>
        prev.map((s) => {
          const match = olaMatrix[s.id];
          if (!match) return s;
          return {
            ...s,
            distanceKm: match.distanceKm,
            deliveryTimeMins: match.durationMins,
          };
        })
      );
    });
    return () => {
      cancelled = true;
    };
  }, [userLatitude, userLongitude, shops.length, validateCartForLocation]);

  useEffect(() => {
    // Auto-detect accurate street-level location via GPS + request Location & Notification permissions on launch
    useLocationStore.getState().autoDetectLocation();
    loadShops();

    const appSub = AppState.addEventListener('change', async (nextState) => {
      if (nextState === 'active') {
        const wasGranted = useLocationStore.getState().hasPermission;
        const nowGranted = await useLocationStore.getState().syncPermissionStatus();
        if (!wasGranted && nowGranted) {
          await useLocationStore.getState().fetchUserLocation();
        }
      }
    });
    return () => appSub.remove();
  }, [loadShops]);

  // Refetch live store open/closed status & stock whenever Home gains focus or every 15s
  useFocusEffect(
    useCallback(() => {
      useLocationStore.getState().syncPermissionStatus().catch(() => {});
      loadShops();
      const timer = setInterval(() => {
        loadShops();
      }, 15000);
      return () => clearInterval(timer);
    }, [loadShops])
  );

  const handleAllowLocationPress = async () => {
    await useLocationStore.getState().handleEnableLocation();
  };

  const handleAddressPress = async () => {
    if (!hasPermission) {
      await useLocationStore.getState().handleEnableLocation();
      return;
    }
    if (!isAuthenticated) {
      navigation.navigate('Login', { canGoBack: true, fromModal: true });
    } else {
      navigation.navigate('SelectLocation');
    }
  };

  const handleProfilePress = () => {
    if (!isAuthenticated) {
      navigation.navigate('Login', { canGoBack: true, fromModal: true });
    } else {
      navigation.navigate('Profile');
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([checkConnectivity(), loadShops()]);
    setRefreshing(false);
  };

  const handleBannerPress = (banner: PromoBanner) => {
    if (banner.categoryId === 'vegetables') {
      const shop = shops.find((s) => s.category === 'vegetables');
      if (shop) {
        navigation.navigate('VendorShop', { vendorId: shop.id, shop });
        return;
      }
    } else if (banner.categoryId === 'groceries') {
      const shop = shops.find((s) => s.category === 'groceries');
      if (shop) {
        navigation.navigate('VendorShop', { vendorId: shop.id, shop });
        return;
      }
    }
    if (shops.length > 0) {
      navigation.navigate('VendorShop', {
        vendorId: shops[0].id,
        shop: shops[0],
      });
    } else {
      navigation.navigate('CategoryShops', {
        categoryId: banner.categoryId || 'vegetables',
        title: banner.categoryTitle || banner.headline || 'Local Stores',
      });
    }
  };

  // Cold launch / startup offline state: Show Instamart-grade Offline View
  if (isOffline) {
    return (
      <View style={[styles.container, { paddingBottom: insets.bottom }]}>
        <StatusBar barStyle="dark-content" />
        <HomeHeader
          isGuest={!isAuthenticated}
          hasLocationPermission={hasPermission}
          showPermissionBanner={showPermissionBanner}
          isLocationPermanentlyDenied={locationPermanentlyDenied}
          locationLabel={locationLabel}
          deliveryMins="9 mins"
          addressText={displayAddress}
          isAbsolute={false}
          onAddressPress={handleAddressPress}
          onAllowLocationPress={handleAllowLocationPress}
          onProfilePress={handleProfilePress}
          onBookmarkPress={() => navigation.navigate('Wishlist')}
          onCartPress={() => navigation.navigate('Cart')}
          onSearchPress={() => navigation.navigate('Search' as any, { selectedStoreType })}
          onVoicePress={() => navigation.navigate('SmartFeed', { autoStartVoice: true })}
        />
        <OfflineFullScreenView
          onRetry={async () => {
            await checkConnectivity();
          }}
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingBottom: insets.bottom }]}>
      <StatusBar barStyle="dark-content" />

      {/* Collapsible Sticky Header */}
      <HomeHeader
        isGuest={!isAuthenticated}
        hasLocationPermission={hasPermission}
        showPermissionBanner={showPermissionBanner}
        isLocationPermanentlyDenied={locationPermanentlyDenied}
        locationLabel={locationLabel}
        selectedStoreType={selectedStoreType}
        deliveryMins="9 mins"
        addressText={displayAddress}
        distanceAwayKm={distanceAwayKm}
        scrollY={scrollY}
        isAbsolute={true}
        onAddressPress={handleAddressPress}
        onAllowLocationPress={handleAllowLocationPress}
        onProfilePress={handleProfilePress}
        onBookmarkPress={() => navigation.navigate('Wishlist')}
        onCartPress={() => navigation.navigate('Cart')}
        onSearchPress={() => navigation.navigate('Search' as any, { selectedStoreType })}
        onVoicePress={() => navigation.navigate('SmartFeed', { autoStartVoice: true })}
      />

      {/* Scrollable Zomato Hyperlocal Feed */}
      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        bounces={true}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: false }
        )}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[StoreShowcaseTokens.primaryGreen]}
            progressViewOffset={HEADER_MAX_HEIGHT}
          />
        }
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: HEADER_MAX_HEIGHT - 8 },
          isMedicalComingSoon && { paddingBottom: 0, backgroundColor: '#FFFFFF', flexGrow: 1 },
        ]}
      >
        <View style={{ backgroundColor: '#FFFFFF', paddingBottom: 6 }}>
          {/* 0. Myntra-style Main Store Category Strip */}
          <StoreTypeStrip
            selectedType={selectedStoreType}
            onSelectType={setSelectedStoreType}
          />

          {/* 1. What's On Your Mind (Hidden on Medical loading / Coming Soon state) */}
          {!(isMedicalSelected && (!isMedicalServiceable || isMedicalLoading)) && (
            <CategoryChips
              selectedCategoryId={selectedCategory}
              selectedStoreType={selectedStoreType}
              isVegOnly={isVegOnly}
              showViewAllTile
              onSelectProduceItem={(item) =>
                navigation.navigate('CategoryShops', {
                  categoryId: item.id,
                  title: item.label,
                })
              }
              onViewAllPress={() => setShowAllCategoriesSheet(true)}
            />
          )}
        </View>

        {isMedicalLoading ? (
          <View style={{ paddingTop: 14, backgroundColor: '#FFFFFF', minHeight: 420 }}>
            <StoreCardSkeleton />
            <StoreCardSkeleton />
            <StoreCardSkeleton />
          </View>
        ) : isMedicalComingSoon ? (
          <CategoryComingSoon
            category="medical"
            locationData={{
              userId: user?.id,
              latitude: userLatitude,
              longitude: userLongitude,
              address: displayAddress,
              pincode: currentAddress?.pincode || storePincode || '',
              areaName: locality || city || 'Indore',
            }}
            topChromeHeight={HEADER_MAX_HEIGHT + 44 + insets.bottom}
            bottomChromeHeight={86 + (totalItemsCount > 0 ? 64 : 0)}
            onShopInstead={() => setSelectedStoreType('general_store')}
            onNeedHelp={() => navigation.navigate('HelpSupport')}
          />
        ) : (
          <>
            {/* 1.5 Slim Zero Fee Banner with left/right breathing space on white bg */}
            <View style={{ backgroundColor: '#FFFFFF', paddingHorizontal: 16, paddingTop: 2, paddingBottom: 10 }}>
              <Image
                source={require('../../../assets/images/zero_fee_banner.jpg')}
                style={{ width: '100%', height: 54 }}
                resizeMode="contain"
              />
            </View>

            {/* 2. Top Offers & Promo Banners Carousel (temporarily hidden for layout preview) */}
            {/* <BrandBannerCarousel onBannerPress={handleBannerPress} /> */}

            {/* 3. Nearest Store Showcase Strip */}
            {nearestTop3Shops.length > 0 && (
              <View style={styles.shopByStoreSection}>
                {nearestTop3Shops.map((store) => (
                  <StoreShowcaseCard
                    key={store.id}
                    store={store}
                    items={(itemsByVendor.get(store.id) || []).slice(0, 10)}
                    cartItems={cartItems}
                    onPressStore={(selected) =>
                      navigation.navigate('VendorShop', {
                        vendorId: selected.id,
                        shop: selected,
                      })
                    }
                    onAddItem={(item, touch) => {
                      const triggerDrop = () =>
                        useDropAnimationStore.getState().triggerDrop({
                          startX: touch?.startX,
                          startY: touch?.startY,
                          imageUrl: item.photoUrl,
                        });
                      addCartItemWithConflictGuard(item, {
                        onAdded: triggerDrop,
                        onReplaced: triggerDrop,
                      });
                    }}
                    onIncrementItem={(item, touch) => {
                      useDropAnimationStore.getState().triggerDrop({
                        startX: touch?.startX,
                        startY: touch?.startY,
                        imageUrl: item.photoUrl,
                      });
                      incrementItem(item.id);
                    }}
                    onDecrementItem={(itemId) => decrementItem(itemId)}
                  />
                ))}
              </View>
            )}

            {/* 4. Tier-1 Quick Commerce "Stores Delivering to You" Feed */}
            <View style={styles.storesSectionContainer}>
              <View style={styles.storesSectionHeader}>
                <View style={styles.headerTitleRow}>
                  <Text style={styles.storesSectionTitle}>All Stores</Text>
                  <View style={styles.storeCountBadge}>
                    <Text style={styles.storeCountBadgeText}>
                      {remainingShops.length} {remainingShops.length === 1 ? 'store' : 'stores'} near you
                    </Text>
                  </View>
                </View>
              </View>

              {/* Quick Filter Horizontal Scroll Bar */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterPillsScroll}
                style={styles.filterPillsContainer}
              >
                {/* Sort by pill */}
                <TouchableOpacity
                  style={[
                    styles.filterPill,
                    sortBy !== 'default' && styles.filterPillActive,
                  ]}
                  onPress={() => {
                    setSortBy((prev) =>
                      prev === 'default'
                        ? 'speed'
                        : prev === 'speed'
                          ? 'rating'
                          : 'default'
                    );
                  }}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.filterPillText,
                      sortBy !== 'default' && styles.filterPillTextActive,
                    ]}
                  >
                    Sort by {sortBy === 'speed' ? '• Speed' : sortBy === 'rating' ? '• Rating' : ''}
                  </Text>
                  <Ionicons
                    name="chevron-down"
                    size={12}
                    color={sortBy !== 'default' ? StoreShowcaseTokens.darkGreenText : StoreShowcaseTokens.textSecondary}
                    style={{ marginLeft: 3 }}
                  />
                </TouchableOpacity>

                {/* Fast Delivery (< 15 mins) */}
                <TouchableOpacity
                  style={[
                    styles.filterPill,
                    activeFilter === 'fast' && styles.filterPillActive,
                  ]}
                  onPress={() => {
                    setActiveFilter((prev) => (prev === 'fast' ? 'none' : 'fast'));
                  }}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name="flash"
                    size={11}
                    color={activeFilter === 'fast' ? StoreShowcaseTokens.primaryGreen : StoreShowcaseTokens.textSecondary}
                    style={{ marginRight: 4 }}
                  />
                  <Text
                    style={[
                      styles.filterPillText,
                      activeFilter === 'fast' && styles.filterPillTextActive,
                    ]}
                  >
                    Under 15 Mins
                  </Text>
                </TouchableOpacity>

                {/* Rating 4.8+ */}
                <TouchableOpacity
                  style={[
                    styles.filterPill,
                    activeFilter === 'rating' && styles.filterPillActive,
                  ]}
                  onPress={() => {
                    setActiveFilter((prev) => (prev === 'rating' ? 'none' : 'rating'));
                  }}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name="star"
                    size={11}
                    color={activeFilter === 'rating' ? StoreShowcaseTokens.primaryGreen : StoreShowcaseTokens.textSecondary}
                    style={{ marginRight: 4 }}
                  />
                  <Text
                    style={[
                      styles.filterPillText,
                      activeFilter === 'rating' && styles.filterPillTextActive,
                    ]}
                  >
                    Rating 4.8+
                  </Text>
                </TouchableOpacity>

                {/* Pure Veg / Mandi Fresh */}
                <TouchableOpacity
                  style={[
                    styles.filterPill,
                    activeFilter === 'veg' && styles.filterPillActive,
                  ]}
                  onPress={() => {
                    setActiveFilter((prev) => (prev === 'veg' ? 'none' : 'veg'));
                  }}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name="leaf"
                    size={11}
                    color={activeFilter === 'veg' ? StoreShowcaseTokens.primaryGreen : StoreShowcaseTokens.textSecondary}
                    style={{ marginRight: 4 }}
                  />
                  <Text
                    style={[
                      styles.filterPillText,
                      activeFilter === 'veg' && styles.filterPillTextActive,
                    ]}
                  >
                    Pure Veg
                  </Text>
                </TouchableOpacity>
              </ScrollView>

              {/* Shops Grid / Cards (other than top 3 nearest) */}
              {remainingShops.map((shop) => (
                <ZomatoShopCard
                  key={shop.id}
                  shop={shop}
                  onPress={(s) =>
                    navigation.navigate('VendorShop', {
                      vendorId: s.id,
                      shop: s,
                    })
                  }
                />
              ))}

              {/* Loading Skeleton */}
              {isLoadingStores && filteredShops.length === 0 && (
                <View style={{ paddingTop: 8 }}>
                  <StoreCardSkeleton />
                  <StoreCardSkeleton />
                  <StoreCardSkeleton />
                </View>
              )}

              {/* Empty filter state */}
              {!isLoadingStores && filteredShops.length === 0 && (
                <View style={styles.emptyFilterContainer}>
                  <Ionicons
                    name="heart-dislike-outline"
                    size={38}
                    color="#94A3B8"
                    style={{ marginBottom: 10 }}
                  />
                  <Text style={styles.emptyFilterTitle}>No stores in this category 😔</Text>
                  <Text style={styles.emptyFilterSubtitle}>
                    New local partners are joining soon.
                  </Text>
                  <TouchableOpacity
                    style={[
                      styles.resetFilterButton,
                      { backgroundColor: StoreShowcaseTokens.primaryGreen },
                    ]}
                    onPress={() => {
                      setSelectedStoreType('vegetables_fruits');
                      setSelectedCategory('all');
                      setActiveFilter('none');
                      setSortBy('default');
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.resetFilterButtonText}>Reset All Filters</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </>
        )}

        {/* Extra bottom padding to scroll completely clear of the floating Zomato bottom bar and CartStickyBar */}
        {!isMedicalComingSoon && (
          <View style={{ height: totalItemsCount > 0 ? 136 : 110 }} />
        )}
      </Animated.ScrollView>

      {/* Bottom Floating Cart Pill (Only shown when items exist) */}
      {totalItemsCount > 0 && (
        <View
          style={[
            styles.floatingCartContainer,
            { bottom: Math.max(insets.bottom, 14) + 76 },
          ]}
        >
          <CartStickyBar
            totalItems={totalItemsCount}
            totalPaise={totalPaise}
            onPressViewCart={() => navigation.navigate('Cart')}
          />
        </View>
      )}
      <AllCategoriesSheet
        visible={showAllCategoriesSheet}
        isVegOnly={isVegOnly}
        selectedStoreType={selectedStoreType}
        onClose={() => setShowAllCategoriesSheet(false)}
        onSelectCategory={(item) => {
          if (isMedicalComingSoon) {
            return;
          }
          navigation.navigate('CategoryShops', {
            categoryId: item.id,
            title: item.label,
          });
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: StoreShowcaseTokens.feedBackground,
  },
  scrollContent: {
    paddingBottom: 20,
  },
  floatingCartContainer: {
    position: 'absolute',
    bottom: 94,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 1000,
  },
  bottomStripsContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  storesSectionContainer: {
    marginTop: 14,
    marginBottom: 8,
  },
  storesSectionHeader: {
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  storesSectionTitle: {
    ...AppTypography.cardTitle,
  },
  storeCountBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
  },
  storeCountBadgeText: {
    ...AppTypography.cardMetaStrong,
    fontSize: 11.5,
    color: AppTextColors.secondary,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  filterPillsContainer: {
    marginBottom: 14,
  },
  filterPillsScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: StoreShowcaseTokens.cardSurface,
    borderWidth: 1,
    borderColor: StoreShowcaseTokens.cardBorder,
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    borderRadius: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 2,
    elevation: 1,
  },
  filterPillActive: {
    backgroundColor: StoreShowcaseTokens.softGreenTint,
    borderColor: StoreShowcaseTokens.primaryGreen,
  },
  filterPillText: {
    ...AppTypography.chipText,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  filterPillTextActive: {
    ...AppTypography.chipTextActive,
    color: StoreShowcaseTokens.darkGreenText,
  },
  emptyFilterContainer: {
    padding: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyFilterTitle: {
    ...AppTypography.cardTitle,
    marginBottom: 6,
  },
  emptyFilterSubtitle: {
    ...AppTypography.cardMeta,
    textAlign: 'center',
    marginBottom: 16,
  },
  resetFilterButton: {
    backgroundColor: InstamartColors.accentBlue,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  resetFilterButtonText: {
    ...AppTypography.buttonText,
    fontSize: 13,
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  rikshoRibbon: {
    position: 'absolute',
    right: 0,
    backgroundColor: '#3532C8',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 38,
    paddingLeft: 10,
    paddingRight: 7,
    borderTopLeftRadius: 10,
    borderBottomLeftRadius: 10,
    borderTopRightRadius: 0,
    borderBottomRightRadius: 0,
    borderWidth: 1,
    borderRightWidth: 0,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    shadowColor: '#000',
    shadowOffset: { width: -2, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 5,
    zIndex: 998,
  },
  rikshoRibbonImage: {
    width: 66,
    height: 20,
  },
  shopByStoreSection: {
    marginTop: 14,
    paddingHorizontal: 14,
  },
  rangeModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  rangeModalCard: {
    width: '100%',
    maxWidth: 350,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 22,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 18,
    elevation: 12,
  },
  rangeModalIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  rangeModalTitle: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 17,
    color: '#0F172A',
    marginBottom: 6,
  },
  rangeModalText: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 13.5,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 18,
  },
  rangeModalBtn: {
    width: '100%',
    height: 44,
    borderRadius: 12,
    backgroundColor: '#047A36',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rangeModalBtnText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 14,
    color: '#FFFFFF',
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
});