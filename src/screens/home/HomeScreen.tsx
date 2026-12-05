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
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CompositeScreenProps } from '@react-navigation/native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { MainTabParamList, RootStackParamList } from '../../navigation/types';
import { useCartStore } from '../../state/useCartStore';
import { useDropAnimationStore } from '../../state/useDropAnimationStore';
import { useLocationStore } from '../../state/useLocationStore';
import { getOlaDistanceMatrix } from '../../services/locationService';
import { useAuthStore } from '../../state/useAuthStore';
import { dusmintApi } from '@dusmint/api-client';
import { StoreCardSkeleton } from '../../ui/components/SkeletonLoader';
import { CatalogueItem, VendorShop } from '../../api-client/types';
import { CartStickyBar } from '../../ui/components/CartStickyBar';
import { InstamartColors } from '../../ui/theme/instamartTheme';
import { AppTypography, AppTextColors } from '../../ui/theme/appTypography';
import { useNetworkStore } from '../../state/useNetworkStore';
import { OfflineFullScreenView } from '../../ui/components/OfflineFullScreenView';
import { Ionicons } from '@expo/vector-icons';

// Zomato Marketplace Widgets
import { HomeHeader } from './widgets/HomeHeader';
import { CategoryChips } from './widgets/CategoryChips';
import { StoreTypeStrip } from './widgets/StoreTypeStrip';
import { AllCategoriesSheet } from './widgets/AllCategoriesSheet';
import { StoreArchCards } from './widgets/StoreArchCards';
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

  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight || 24) : 0
  );
  const HEADER_MAX_HEIGHT = topInset + 140;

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

  // Location Store State (Persistent & Auto-Detected via GPS)
  const shortAddress = useLocationStore((s) => s.shortAddress);
  const locality = useLocationStore((s) => s.locality);
  const city = useLocationStore((s) => s.city);
  const userAddress = useLocationStore((s) => s.userAddress);
  const userLatitude = useLocationStore((s) => s.userLatitude);
  const userLongitude = useLocationStore((s) => s.userLongitude);
  const storePincode = useLocationStore((s) => s.pincode);
  const hasPermission = useLocationStore((s) => s.hasPermission);
  const currentAddress = useLocationStore((s) => s.currentAddress);
  const currentCluster = useLocationStore((s) => s.currentCluster);
  const isCheckingServiceability = useLocationStore((s) => s.isCheckingServiceability);

  const locationLabel = currentAddress?.label
    ? currentAddress.label.charAt(0).toUpperCase() + currentAddress.label.slice(1)
    : 'Home';

  const displayAddress = useMemo(() => {
    const raw =
      shortAddress ||
      userAddress ||
      (locality ? `${locality}${city ? `, ${city}` : ''}` : 'Tap to enable location access');
    const cleaned = raw.replace(/^To Home:\s*/i, '').replace(/^To:\s*/i, '');
    const activePin = currentAddress?.pincode || storePincode;
    if (
      activePin &&
      cleaned !== 'Tap to enable location access' &&
      !cleaned.includes(activePin)
    ) {
      return `${cleaned}, ${activePin}`;
    }
    return cleaned;
  }, [shortAddress, locality, city, userAddress, currentAddress?.pincode, storePincode]);

  // Filter & sort shops by category & active quick filter pill (Zomato/Swiggy Style)
  const filteredShops = useMemo(() => {
    let list = ENABLE_LIVE_MEDICINE_ORDERS
      ? shops
      : shops.filter((shop) => !isMedicineOnlyShop(shop));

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
        (a, b) => (a.deliveryTimeMins || 15) - (b.deliveryTimeMins || 15)
      );
    } else if (sortBy === 'rating') {
      list = [...list].sort((a, b) => b.score - a.score);
    } else if (sortBy === 'distance') {
      list = [...list].sort(
        (a, b) => (a.distanceKm || 0) - (b.distanceKm || 0)
      );
    }

    return list;
  }, [shops, selectedStoreType, selectedCategory, activeFilter, sortBy, isVegOnly]);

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
      .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999))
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
        const dests = liveShops
          .filter((s) => typeof s.lat === 'number' && typeof s.lng === 'number')
          .map((s) => ({ id: s.id, lat: s.lat as number, lng: s.lng as number }));

        if (dests.length > 0) {
          const olaMatrix = await getOlaDistanceMatrix(uLat, uLng, dests);
          const enriched = liveShops.map((s) => {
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
    if (!userLatitude || !userLongitude || shops.length === 0) return;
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
  }, [userLatitude, userLongitude]);

  useEffect(() => {
    // Auto-detect accurate street-level location via GPS + Ola Maps on launch
    useLocationStore.getState().autoDetectLocation();
    loadShops();
  }, [loadShops]);

  const handleAddressPress = () => {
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
      const shop = LOCAL_SHOPS.find((s) => s.category === 'vegetables');
      if (shop) {
        navigation.navigate('VendorShop', { vendorId: shop.id, shop });
        return;
      }
    } else if (banner.categoryId === 'groceries') {
      const shop = LOCAL_SHOPS.find((s) => s.category === 'groceries');
      if (shop) {
        navigation.navigate('VendorShop', { vendorId: shop.id, shop });
        return;
      }
    }
    // Default fallback to first shop
    navigation.navigate('VendorShop', {
      vendorId: LOCAL_SHOPS[0].id,
      shop: LOCAL_SHOPS[0],
    });
  };

  // Cold launch / startup offline state: Show Instamart-grade Offline View
  if (isOffline) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" />
        <HomeHeader
          isGuest={!isAuthenticated}
          hasLocationPermission={hasPermission}
          locationLabel={locationLabel}
          deliveryMins="9 mins"
          addressText={displayAddress}
          isAbsolute={false}
          onAddressPress={handleAddressPress}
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
        locationLabel={locationLabel}
        selectedStoreType={selectedStoreType}
        deliveryMins="9 mins"
        addressText={displayAddress}
        scrollY={scrollY}
        isAbsolute={true}
        onAddressPress={handleAddressPress}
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
            colors={[InstamartColors.accentBlue]}
            progressViewOffset={HEADER_MAX_HEIGHT}
          />
        }
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: HEADER_MAX_HEIGHT },
          isMedicalComingSoon && { paddingBottom: 0, backgroundColor: '#FFFFFF', flexGrow: 1 },
        ]}
      >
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
            {/* 1.5 Slim Zero Fee Banner with left/right breathing space */}
            <View style={{ paddingHorizontal: 16, marginTop: -4, marginBottom: -2 }}>
              <Image
                source={require('../../../assets/images/zero_fee_banner.jpg')}
                style={{ width: '100%', height: 54 }}
                resizeMode="contain"
              />
            </View>

            {/* 2. Top Offers & Promo Banners Carousel (temporarily hidden for layout preview) */}
            {/* <BrandBannerCarousel onBannerPress={handleBannerPress} /> */}

            {/* 3. "Shop by Store" — Top 3 Nearest Stores (ss1 card format) */}
            {nearestTop3Shops.length > 0 && (
              <View style={styles.shopByStoreSection}>
                {/* <Text style={styles.shopByStoreTitle}>Shop by Store</Text> */}
                {nearestTop3Shops.map((store) => {
                  const storeItems = (itemsByVendor.get(store.id) || []).slice(0, 10);
                  const catKey = (
                    selectedStoreType && selectedStoreType !== 'all'
                      ? selectedStoreType
                      : store.category || ''
                  ).toLowerCase();
                  const cardTheme: { bg: string; borderColor: string } =
                    catKey.includes('veg') || catKey.includes('fruit') || catKey.includes('sabzi')
                      ? { bg: '#F2FBF5', borderColor: '#BBF7D0' }
                      : catKey.includes('dairy')
                      ? { bg: '#F0F7FF', borderColor: '#BFDBFE' }
                      : catKey.includes('meat') || catKey.includes('fish')
                      ? { bg: '#FFF1F2', borderColor: '#FECDD3' }
                      : catKey.includes('rest') || catKey.includes('food')
                      ? { bg: '#FFF7ED', borderColor: '#FED7AA' }
                      : catKey.includes('med') || catKey.includes('pharm')
                      ? { bg: '#F0FDFA', borderColor: '#99F6E4' }
                      : { bg: '#FEFCE8', borderColor: '#FDE68A' };
                  return (
                    <View
                      key={store.id}
                      style={[
                        styles.ss1StoreCard,
                        { backgroundColor: cardTheme.bg, borderColor: cardTheme.borderColor },
                      ]}
                    >
                      <TouchableOpacity
                        style={styles.ss1HeaderRow}
                        onPress={() =>
                          navigation.navigate('VendorShop', {
                            vendorId: store.id,
                            shop: store,
                          })
                        }
                        activeOpacity={0.75}
                      >
                        <View style={styles.ss1HeaderLeft}>
                          <Text style={styles.ss1StoreName} numberOfLines={1}>
                            {store.shopName}
                          </Text>
                          <View style={styles.ss1MetaRow}>
                            <View style={styles.ss1RatingBadge}>
                              <Ionicons name="star" size={11} color="#FFFFFF" />
                              <Text style={styles.ss1RatingBadgeText}>
                                {store.score || '4.8'}
                              </Text>
                            </View>
                            <Text style={styles.ss1MetaDot}>•</Text>
                            <Text style={styles.ss1MetaText}>
                              {store.deliveryTimeMins || 12} mins
                            </Text>
                            <Text style={styles.ss1MetaDot}>•</Text>
                            <Text style={styles.ss1MetaText}>
                              {typeof store.distanceKm === 'number'
                                ? `${store.distanceKm.toFixed(1)} km`
                                : '-- km'}
                            </Text>
                          </View>
                        </View>
                        <View style={styles.ss1ArrowCircle}>
                          <Ionicons name="arrow-forward" size={15} color="#0F172A" />
                        </View>
                      </TouchableOpacity>

                      <View style={styles.ss1HeaderDivider} />

                      {storeItems.length > 0 && (
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          nestedScrollEnabled
                          decelerationRate="fast"
                          overScrollMode="never"
                          scrollEventThrottle={16}
                          style={styles.ss1ProductsScroll}
                          contentContainerStyle={styles.ss1ProductsRow}
                        >
                          {storeItems.map((item) => {
                            const cartEntry = cartItems.find((ci) => ci.item.id === item.id);
                            const qty = cartEntry?.quantity || 0;
                            const priceRupees = Math.max(1, Math.round(item.pricePaise / 100));
                            return (
                              <View key={item.id} style={styles.ss1ProductTile}>
                                <View style={styles.ss1ProductImageWrap}>
                                  {item.photoUrl ? (
                                    <Image
                                      source={{ uri: item.photoUrl }}
                                      style={styles.ss1ProductImage}
                                      resizeMode="cover"
                                    />
                                  ) : (
                                    <View style={[styles.ss1ProductImage, styles.ss1ProductImageFallback]}>
                                      <Ionicons name="basket-outline" size={24} color="#94A3B8" />
                                    </View>
                                  )}

                                  {qty > 0 ? (
                                    <View style={styles.ss1StepperPill}>
                                      <TouchableOpacity
                                        onPress={() => decrementItem(item.id)}
                                        style={styles.ss1StepperBtn}
                                        activeOpacity={0.7}
                                      >
                                        <Ionicons name="remove" size={14} color="#0F172A" />
                                      </TouchableOpacity>
                                      <Text style={styles.ss1StepperQty}>{qty}</Text>
                                      <TouchableOpacity
                                        onPress={(e) => {
                                          useDropAnimationStore.getState().triggerDrop({
                                            startX: e?.nativeEvent?.pageX,
                                            startY: e?.nativeEvent?.pageY,
                                            imageUrl: item.photoUrl,
                                          });
                                          incrementItem(item.id);
                                        }}
                                        style={styles.ss1StepperBtn}
                                        activeOpacity={0.7}
                                      >
                                        <Ionicons name="add" size={14} color="#0F172A" />
                                      </TouchableOpacity>
                                    </View>
                                  ) : (
                                    <TouchableOpacity
                                      style={styles.ss1PlusCircle}
                                      onPress={(e) => {
                                        useDropAnimationStore.getState().triggerDrop({
                                          startX: e?.nativeEvent?.pageX,
                                          startY: e?.nativeEvent?.pageY,
                                          imageUrl: item.photoUrl,
                                        });
                                        addItem(item);
                                      }}
                                      activeOpacity={0.8}
                                    >
                                      <Ionicons name="add" size={18} color="#0F172A" />
                                    </TouchableOpacity>
                                  )}
                                </View>

                                <Text style={styles.ss1ProductName} numberOfLines={2}>
                                  {item.nameEn}
                                </Text>
                                <View style={styles.ss1PriceRow}>
                                  <View style={styles.ss1PricePill}>
                                    <Text style={styles.ss1PriceText}>₹{priceRupees}</Text>
                                  </View>
                                  {item.unit ? (
                                    <Text style={styles.ss1UnitText} numberOfLines={1}>
                                      / {item.unit}
                                    </Text>
                                  ) : null}
                                </View>
                              </View>
                            );
                          })}
                        </ScrollView>
                      )}
                    </View>
                  );
                })}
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
                    color={sortBy !== 'default' ? '#15803D' : '#64748B'}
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
                    color={activeFilter === 'fast' ? '#15803D' : '#64748B'}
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
                    color={activeFilter === 'rating' ? '#15803D' : '#64748B'}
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
                    color={activeFilter === 'veg' ? '#15803D' : '#64748B'}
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
                    style={[styles.resetFilterButton, { backgroundColor: '#047A36' }]}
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

        {/* Extra bottom padding to scroll completely clear of the floating Zomato bottom bar */}
        {!isMedicalComingSoon && <View style={{ height: 110 }} />}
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
    backgroundColor: InstamartColors.background,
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
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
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
    backgroundColor: '#F0FDF4',
    borderColor: '#86EFAC',
  },
  filterPillText: {
    ...AppTypography.chipText,
  },
  filterPillTextActive: {
    ...AppTypography.chipTextActive,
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
  shopByStoreTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 17,
    color: '#0F172A',
    marginBottom: 10,
    letterSpacing: -0.2,
  },
  ss1StoreCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingTop: 15,
    paddingBottom: 16,
    paddingHorizontal: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  ss1HeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  ss1HeaderLeft: {
    flex: 1,
    paddingRight: 10,
  },
  ss1StoreName: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 16.5,
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  ss1MetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 5,
    gap: 6,
  },
  ss1RatingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#047A36',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  ss1RatingBadgeText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 11,
    color: '#FFFFFF',
  },
  ss1MetaDot: {
    fontSize: 12,
    color: '#94A3B8',
  },
  ss1MetaText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#475569',
  },
  ss1ArrowCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ss1HeaderDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginBottom: 12,
  },
  ss1ProductsScroll: {
    marginHorizontal: -14,
  },
  ss1ProductsRow: {
    paddingHorizontal: 14,
    gap: 12,
  },
  ss1ProductTile: {
    width: 126,
  },
  ss1ProductImageWrap: {
    width: 126,
    height: 126,
    borderRadius: 16,
    overflow: 'visible',
    position: 'relative',
  },
  ss1ProductImage: {
    width: 126,
    height: 126,
    borderRadius: 16,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  ss1ProductImageFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  ss1PlusCircle: {
    position: 'absolute',
    right: 7,
    bottom: 7,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FDF2F8',
    borderWidth: 1.5,
    borderColor: '#EC4899',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 4,
    elevation: 4,
  },
  ss1StepperPill: {
    position: 'absolute',
    right: 7,
    bottom: 7,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FDF2F8',
    borderWidth: 1.5,
    borderColor: '#EC4899',
    borderRadius: 16,
    paddingHorizontal: 7,
    height: 30,
    gap: 6,
    elevation: 4,
  },
  ss1StepperBtn: {
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  ss1StepperQty: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13,
    color: '#0F172A',
  },
  ss1ProductName: {
    marginTop: 8,
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 13,
    color: '#0F172A',
    lineHeight: 17,
    minHeight: 34,
  },
  ss1PriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    gap: 5,
  },
  ss1PricePill: {
    backgroundColor: '#047A36',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  ss1PriceText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 12,
    color: '#FFFFFF',
  },
  ss1UnitText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11.5,
    color: '#64748B',
    flexShrink: 1,
  },
});