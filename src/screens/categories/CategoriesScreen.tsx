import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  StatusBar,
  NativeSyntheticEvent,
  NativeScrollEvent,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { CompositeScreenProps } from '@react-navigation/native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MainTabParamList, RootStackParamList } from '../../navigation/types';
import { useCartStore } from '../../state/useCartStore';
import { useLocationStore } from '../../state/useLocationStore';
import { CartStickyBar } from '../../ui/components/CartStickyBar';
import { FreeDeliveryStrip } from '../home/widgets/FreeDeliveryStrip';
import { InstamartColors } from '../../ui/theme/instamartTheme';
import { AppTypography } from '../../ui/theme/appTypography';
import { dusmintApi, VendorShop } from '@dusmint/api-client';
import { ENABLE_LIVE_MEDICINE_ORDERS, isMedicineOnlyShop } from '../../config/features';

// Categories Widgets & Data
import { CategoriesAppBar } from './widgets/CategoriesAppBar';
import { StoreArchRow } from './widgets/StoreArchRow';
import { StoreCategoryCard } from './widgets/StoreCategoryCard';
import { ZomatoShopCard } from '../home/widgets/ZomatoShopCard';
import {
  STORE_CATEGORIES,
  StoreCategoryItem,
  StoreArchItem,
} from './data/categoriesData';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, any>,
  NativeStackScreenProps<RootStackParamList>
>;

function haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export const CategoriesScreen: React.FC<Props> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const [isScrolled, setIsScrolled] = useState(false);
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string | null>('vegetables');
  const [liveShops, setLiveShops] = useState<VendorShop[]>([]);
  const [isLoadingShops, setIsLoadingShops] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const userLatitude = useLocationStore((s) => s.userLatitude);
  const userLongitude = useLocationStore((s) => s.userLongitude);

  // Cart Store State
  const totalItemsCount = useCartStore((s) => s.getTotalItemsCount());
  const totalPaise = useCartStore((s) => s.getTotalPaise());

  const loadLiveShops = useCallback(async () => {
    try {
      const vendors = await dusmintApi.getAllVendors();
      const filtered = (Array.isArray(vendors) ? vendors : []).filter(
        (s) => ENABLE_LIVE_MEDICINE_ORDERS || !isMedicineOnlyShop(s)
      );
      const withDistance = filtered.map((s) => {
        if (
          typeof userLatitude === 'number' &&
          typeof userLongitude === 'number' &&
          typeof s.lat === 'number' &&
          typeof s.lng === 'number'
        ) {
          return {
            ...s,
            distanceKm: Math.round(haversineDistanceKm(userLatitude, userLongitude, s.lat, s.lng) * 10) / 10,
          };
        }
        return s;
      });
      setLiveShops(withDistance);
    } catch {
      // Retain existing shops if network fails
    } finally {
      setIsLoadingShops(false);
      setRefreshing(false);
    }
  }, [userLatitude, userLongitude]);

  useEffect(() => {
    loadLiveShops();
  }, [loadLiveShops]);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetY = event.nativeEvent.contentOffset.y;
    setIsScrolled(offsetY > 8);
  };

  const handleStorePress = (store: StoreArchItem) => {
    const foundShop = liveShops.find(
      (s) =>
        s.id === store.id ||
        s.shopName.toLowerCase().includes(store.name.toLowerCase())
    );
    if (foundShop) {
      navigation.navigate('VendorShop', {
        vendorId: foundShop.id,
        shop: foundShop,
      });
    } else {
      navigation.navigate('CategoryShops', {
        title: store.name,
      });
    }
  };

  const handleCategoryPress = (category: StoreCategoryItem) => {
    // Toggle: if already open, collapse it; if closed, open right below this category
    setSelectedCategorySlug((prev) => (prev === category.slug ? null : category.slug));
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" translucent={true} />

      {/* 1. Pinned Categories App Bar */}
      <CategoriesAppBar
        isScrolled={isScrolled}
        onSearchPress={() => navigation.navigate('Search')}
      />

      {/* 2. Scrollable Categories Feed */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        bounces={true}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadLiveShops();
            }}
          />
        }
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom:
              Math.max(insets.bottom, 14) + (totalItemsCount > 0 ? 156 : 120),
          },
        ]}
      >
        {/* Shop by Store Row */}
        <StoreArchRow onStorePress={handleStorePress} />

        {/* Section Title: Browse by Store Category */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionSubtitle}>STORE DIRECTORY</Text>
          <Text style={styles.sectionTitle}>Explore by Shop Category</Text>
        </View>

        {isLoadingShops && liveShops.length === 0 ? (
          <View style={{ paddingVertical: 32, alignItems: 'center' }}>
            <ActivityIndicator size="small" color={InstamartColors.accentBlue} />
          </View>
        ) : null}

        {/* Category Cards with INLINE Expanded Stores right underneath */}
        {STORE_CATEGORIES.map((cat) => {
          const matchingForCat = liveShops.filter(
            (s) => s.category === cat.slug || (s.categories && s.categories.includes(cat.slug))
          );
          const isSelected = selectedCategorySlug === cat.slug;

          return (
            <View key={cat.id} style={styles.categoryBlock}>
              <StoreCategoryCard
                category={cat}
                storeCount={matchingForCat.length}
                isSelected={isSelected}
                onPress={handleCategoryPress}
              />

              {/* Inline Accordion: Stores expand right below the selected card */}
              {isSelected && (
                <View style={styles.inlineStoresContainer}>
                  <View style={styles.inlineStoresHeader}>
                    <View style={styles.inlineHeaderLeft}>
                      <View style={styles.inlineDot} />
                      <Text style={styles.inlineSubtitle}>
                        {matchingForCat.length} {matchingForCat.length === 1 ? 'STORE' : 'STORES'} IN {cat.title.toUpperCase()}
                      </Text>
                    </View>
                    <Text style={styles.inlineHelpText}>Delivering to you</Text>
                  </View>

                  {matchingForCat.map((shop) => (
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

                  {matchingForCat.length === 0 && (
                    <View style={styles.emptyStoresContainer}>
                      <Text style={styles.emptyStoresText}>
                        No stores found in this category currently.
                      </Text>
                    </View>
                  )}
                </View>
              )}
            </View>
          );
        })}

      </ScrollView>

      {/* 3. Bottom Floating Cart Pill or Free Delivery Strip (above ZomatoBottomBar) */}
      {totalItemsCount > 0 ? (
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
      ) : (
        <View
          style={[
            styles.bottomStripsContainer,
            { bottom: Math.max(insets.bottom, 14) + 68 },
          ]}
        >
          <FreeDeliveryStrip />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollContent: {
    paddingBottom: 120,
  },
  sectionHeader: {
    paddingHorizontal: 16,
    marginTop: 16,
    marginBottom: 12,
  },
  sectionSubtitle: {
    ...AppTypography.sectionLabel,
    marginBottom: 2,
  },
  sectionTitle: {
    ...AppTypography.screenTitle,
    fontSize: 18,
  },
  categoryBlock: {
    marginBottom: 4,
  },
  inlineStoresContainer: {
    marginTop: -4,
    marginBottom: 16,
    paddingTop: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 18,
    marginHorizontal: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  inlineStoresHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 12,
    paddingTop: 4,
  },
  inlineHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  inlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#059669',
  },
  inlineSubtitle: {
    ...AppTypography.sectionLabel,
    letterSpacing: 0.8,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  inlineHelpText: {
    ...AppTypography.cardMeta,
    fontSize: 10,
  },
  emptyStoresContainer: {
    padding: 24,
    alignItems: 'center',
  },
  emptyStoresText: {
    ...AppTypography.cardMeta,
    fontSize: 12,
  },
  floatingCartContainer: {
    position: 'absolute',
    bottom: 2,
    left: 0,
    right: 0,
    zIndex: 99,
  },
  bottomStripsContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
});
