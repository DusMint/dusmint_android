import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Platform,
  StatusBar,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Stop, Rect } from 'react-native-svg';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/types';
import { InstamartColors } from '../../ui/theme/instamartTheme';
import { AppTypography } from '../../ui/theme/appTypography';
import {
  DUMMY_PRODUCTS,
  ProductItem,
  LOCAL_SHOPS,
  resolveProductVendor,
  CATEGORY_QUICK_CHIPS,
} from '../home/data/homeData';
import { CategoryChips, EXTRA_CATEGORY_SUBCATEGORIES } from '../home/widgets/CategoryChips';
import { PRODUCE_CATEGORIES } from '../home/data/produceCategories';
import { ProductCard } from '../home/widgets/ProductCard';
import { useCartStore } from '../../state/useCartStore';
import { useAuthStore } from '../../state/useAuthStore';
import { CartStickyBar } from '../../ui/components/CartStickyBar';
import { dusmintApi } from '@dusmint/api-client';
import {
  ENABLE_LIVE_MEDICINE_ORDERS,
  isMedicineOnlyShop,
} from '../../config/features';

type Props = NativeStackScreenProps<RootStackParamList, 'Search'>;

const POPULAR_SEARCHES_BY_TYPE: Record<string, string[]> = {
  vegetables_fruits: [
    'Desi Tomato',
    'Nashik Onion',
    'Jyoti Potato',
    'Shimla Apple',
    'Fresh Spinach',
    'Alphonso Mango',
  ],
  general_store: [
    'Atta & Flour',
    'Basmati Rice',
    'Mustard Oil',
    'Biscuits',
    'Cold Drinks',
    'Tea & Coffee',
  ],
  dairy: [
    'Full Cream Milk',
    'Fresh Paneer',
    'Curd & Dahi',
    'Amul Butter',
    'Cheese',
    'Desi Ghee',
  ],
  meat: [
    'Chicken Curry Cut',
    'Boneless Chicken',
    'Mutton Curry Cut',
    'Rohu Fish',
    'Farm Eggs',
  ],
  restaurant: [
    'Veg Biryani',
    'Special Thali',
    'Margherita Pizza',
    'Paneer Roll',
    'Steamed Momos',
  ],
  medicine: [
    'Paracetamol',
    'Cough Syrup',
    'First Aid',
    'Vitamin C',
    'Baby Diapers',
  ],
};

export const SearchScreen: React.FC<Props> = ({ navigation, route }) => {
  const selectedStoreType: string = (route?.params as any)?.selectedStoreType || 'vegetables_fruits';
  const isMedicalComingSoon =
    selectedStoreType === 'medicine' && !ENABLE_LIVE_MEDICINE_ORDERS;
  const popularSearches =
    (!isMedicalComingSoon && POPULAR_SEARCHES_BY_TYPE[selectedStoreType]) ||
    POPULAR_SEARCHES_BY_TYPE.vegetables_fruits;
  const insets = useSafeAreaInsets();
  const isVegOnly = useAuthStore((s) => s.isVegOnly);
  const [query, setQuery] = useState('');
  const [recentSearches, setRecentSearches] = useState<Array<{ id: string; label: string }>>([]);

  useEffect(() => {
    AsyncStorage.getItem('@dusmint_recent_searches')
      .then((raw) => {
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setRecentSearches(parsed);
        }
      })
      .catch(() => {});
  }, []);

  const addRecentSearch = (item: { id: string; label: string }) => {
    setRecentSearches((prev) => {
      const next = [item, ...prev.filter((p) => p.id !== item.id)].slice(0, 8);
      AsyncStorage.setItem('@dusmint_recent_searches', JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  const removeRecentSearch = (id: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((p) => p.id !== id);
      AsyncStorage.setItem('@dusmint_recent_searches', JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    AsyncStorage.removeItem('@dusmint_recent_searches').catch(() => {});
  };

  const FadingDivider = ({ id }: { id: string }) => {
    const gradId = `fadeLine-${id}`;
    return (
      <View style={styles.taperedDivider}>
        <Svg height="2" width="100%">
          <Defs>
            <SvgLinearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
              <Stop offset="15%" stopColor="#CBD5E1" stopOpacity="0.45" />
              <Stop offset="50%" stopColor="#64748B" stopOpacity="0.85" />
              <Stop offset="85%" stopColor="#CBD5E1" stopOpacity="0.45" />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </SvgLinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="2" fill={`url(#${gradId})`} />
        </Svg>
      </View>
    );
  };
  const [liveProducts, setLiveProducts] = useState<ProductItem[]>([]);

  useEffect(() => {
    let active = true;
    dusmintApi
      .getAllItems()
      .then((items) => {
        if (items && items.length > 0 && active) {
          const mapped: ProductItem[] = items.map((i: any) => {
            const name = i.nameEn || i.name || 'Fresh Item';
            const nameLower = name.toLowerCase();
            const pricePaise = i.pricePaise || (i.price ? Math.round(Number(i.price) * 100) : 0);
            const mrpPaise = i.mrpPaise || (i.mrp ? Math.round(Number(i.mrp) * 100) : pricePaise);
            const unit = i.unit || '1 pc';
            const photoUrl = i.photoUrl || i.imageUrl || '';
            const inStock = i.isInStock !== undefined ? i.isInStock : true;
            const catSlug = (i.categorySlug || '').toLowerCase();

            const category =
              catSlug === 'dairy'
                ? 'dairy'
                : catSlug === 'vegetables' ||
                  catSlug === 'fruits' ||
                  nameLower.includes('tomato') ||
                  nameLower.includes('onion')
                  ? 'fresh'
                  : 'groceries';

            return {
              id: i.id,
              name: name,
              quantityLabel: unit,
              price: Math.round(pricePaise / 100),
              mrp: Math.round(mrpPaise / 100),
              rating: 4.8,
              ratingCount: 0,
              deliveryMins: '9 MINS',
              imageUrl: photoUrl,
              inStock: inStock,
              category,
              vendorId: i.vendorId,
            };
          });
          setLiveProducts(mapped);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const totalItemsCount = useCartStore((s) => s.getTotalItemsCount());
  const totalPaise = useCartStore((s) => s.getTotalPaise());

  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 0
  );

  const [liveVendors, setLiveVendors] = useState<any[]>([]);

  React.useEffect(() => {
    dusmintApi.getAllVendors().then((v) => setLiveVendors(v || [])).catch(() => {});
  }, []);

  const trimmedQuery = query.trim();
  const hasMinSearchChars = trimmedQuery.length >= 1;

  const matchingShops =
    hasMinSearchChars
      ? liveVendors.filter((s) => {
          if (!ENABLE_LIVE_MEDICINE_ORDERS && isMedicineOnlyShop(s)) {
            return false;
          }
          const q = trimmedQuery.toLowerCase();
          return (
            (s.shopName || '').toLowerCase().includes(q) ||
            (s.category || '').toLowerCase().includes(q) ||
            (s.tags && s.tags.some((t: string) => t.toLowerCase().includes(q)))
          );
        })
      : [];

  const filteredProducts =
    hasMinSearchChars
      ? liveProducts.filter(
        (p) =>
          p.name.toLowerCase().includes(trimmedQuery.toLowerCase()) ||
          p.category.toLowerCase().includes(trimmedQuery.toLowerCase())
      )
      : [];

  const allSubcategories = React.useMemo(() => {
    const mapShopCategoryToLabel = (shopCat?: string) => {
      switch (shopCat) {
        case 'dairy':
          return 'Dairy';
        case 'general':
        case 'general_store':
          return 'Store';
        case 'restaurant':
          return 'Dish';
        case 'meat':
          return 'Meat & Fish';
        case 'medicine':
          return 'Medicine';
        default:
          return 'Veg & Fruits';
      }
    };

    const produceItems = PRODUCE_CATEGORIES.filter(
      (item) => ENABLE_LIVE_MEDICINE_ORDERS || (item.shopCategory as string) !== 'medicine'
    ).map((item) => ({
      ...item,
      mainCategoryLabel: mapShopCategoryToLabel(item.shopCategory),
    }));
    const dairyItems = (EXTRA_CATEGORY_SUBCATEGORIES.dairy || []).map((item) => ({
      ...item,
      mainCategoryLabel: 'Dairy',
    }));
    const generalItems = (EXTRA_CATEGORY_SUBCATEGORIES.general_store || []).map((item) => ({
      ...item,
      mainCategoryLabel: 'Store',
    }));
    const restaurantItems = (EXTRA_CATEGORY_SUBCATEGORIES.restaurant || []).map((item) => ({
      ...item,
      mainCategoryLabel: 'Dish',
    }));
    const medicineItems = ENABLE_LIVE_MEDICINE_ORDERS
      ? (EXTRA_CATEGORY_SUBCATEGORIES.medicine || []).map((item) => ({
          ...item,
          mainCategoryLabel: 'Medicine',
        }))
      : [];

    const combined = [
      ...produceItems,
      ...dairyItems,
      ...generalItems,
      ...restaurantItems,
      ...medicineItems,
    ];
    const seen = new Set<string>();
    return combined.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, []);

  const matchingSubcategories =
    hasMinSearchChars
      ? allSubcategories
          .map((item) => {
            const q = trimmedQuery.toLowerCase();
            const labelLower = (item.label || '').toLowerCase();
            const words = labelLower.split(/[\s,&()-]+/);
            let rank = 99;
            if (labelLower.startsWith(q)) {
              rank = 0;
            } else if (words.some((w: string) => w.startsWith(q))) {
              rank = 1;
            } else if (q.length >= 2 && labelLower.includes(q)) {
              rank = 2;
            } else if (
              q.length >= 2 &&
              item.matchKeywords &&
              item.matchKeywords.some((k: string) => k.toLowerCase().includes(q))
            ) {
              rank = 3;
            }
            return { item, rank };
          })
          .filter((entry) => entry.rank < 99)
          .sort((a, b) => a.rank - b.rank)
          .map((entry) => entry.item)
      : [];

  const renderHighlightedText = (text: string, q: string) => {
    if (!q) return text;
    const idx = text.toLowerCase().indexOf(q.toLowerCase());
    if (idx === -1) return text;
    const before = text.slice(0, idx);
    const match = text.slice(idx, idx + q.length);
    const after = text.slice(idx + q.length);
    return (
      <>
        {before}
        <Text style={styles.autocompleteTitleBold}>{match}</Text>
        {after}
      </>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />

      {/* Header Search Input */}
      <View style={[styles.header, { paddingTop: topInset + 6 }]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          activeOpacity={0.7}
        >
          <Ionicons name="arrow-back" size={24} color={InstamartColors.ink} />
        </TouchableOpacity>

        <View style={styles.inputWrapper}>
          <Ionicons name="search" size={19} color="#047A36" />
          <TextInput
            style={styles.input}
            placeholder="Search groceries, sabzi, dairy..."
            placeholderTextColor="#475569"
            value={query}
            onChangeText={setQuery}
            autoFocus={true}
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={19} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Body */}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {!hasMinSearchChars ? (
          <View style={styles.emptySearchContainer}>
            {isMedicalComingSoon && (
              <View style={styles.medicalComingSoonBanner}>
                <Ionicons name="medkit-outline" size={18} color="#0F766E" />
                <Text style={styles.medicalComingSoonText}>
                  DusMint Pharmacy &amp; medicine orders are launching soon in your area.
                </Text>
              </View>
            )}

            {/* Section 0: Recent Search (only if user clicked a subcategory from dropdown) */}
            {recentSearches.length > 0 && (
              <View style={styles.popularSection}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>Recent Searches</Text>
                  <TouchableOpacity onPress={clearRecentSearches} activeOpacity={0.7}>
                    <Text style={styles.clearAllText}>Clear</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.pillsRow}>
                  {recentSearches.map((item) => (
                    <View key={item.id} style={styles.recentPill}>
                      <TouchableOpacity
                        style={styles.recentPillTap}
                        onPress={() =>
                          navigation.navigate('CategoryShops', {
                            categoryId: item.id,
                            title: item.label,
                          })
                        }
                        activeOpacity={0.75}
                      >
                        <Ionicons
                          name="time-outline"
                          size={13}
                          color="#64748B"
                          style={{ marginRight: 5 }}
                        />
                        <Text style={styles.recentPillText}>{item.label}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => removeRecentSearch(item.id)}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        activeOpacity={0.7}
                      >
                        <Ionicons name="close" size={14} color="#64748B" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Section 1: Popular Searches */}
            <View style={styles.popularSection}>
              <Text style={styles.sectionTitle}>Popular Searches</Text>
              <View style={styles.pillsRow}>
                {popularSearches.map((tag) => (
                  <TouchableOpacity
                    key={tag}
                    style={styles.pill}
                    onPress={() => setQuery(tag)}
                    activeOpacity={0.75}
                  >
                    <Ionicons
                      name="trending-up"
                      size={13}
                      color="#047A36"
                      style={{ marginRight: 6 }}
                    />
                    <Text style={styles.pillText}>{tag}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

                    {/* Section 2: Categories (Hidden for Medical during Coming Soon mode) */ }
                    {
                      !isMedicalComingSoon && (
                        <View style={styles.categoriesSection}>
                          <CategoryChips
                            title="What's On Your Mind?"
                            selectedStoreType={selectedStoreType}
                            isVegOnly={isVegOnly}
                            showViewAllTile
                            onSelectProduceItem={(item) =>
                              navigation.navigate('CategoryShops', {
                                categoryId: item.id,
                                title: item.label,
                              })
                            }
                  onViewAllPress = {() => navigation.navigate('WhatsOnYourMind')}
                />
            </View>
            )}
          </View>
        ) : (
          <View style={styles.resultsContainer}>
            {/* 1. Priority: Matching Subcategories */}
            {matchingSubcategories.map((sub: any, idx: number) => (
              <React.Fragment key={sub.id}>
                <TouchableOpacity
                  style={styles.autocompleteRow}
                  onPress={() => {
                    addRecentSearch({ id: sub.id, label: sub.label });
                    navigation.navigate('CategoryShops', {
                      categoryId: sub.id,
                      title: sub.label,
                    });
                  }}
                  activeOpacity={0.7}
                >
                  <View style={styles.subcatCircle}>
                    {sub.image ? (
                      <Image
                        source={sub.image}
                        style={styles.subcatImg}
                        resizeMode="cover"
                      />
                    ) : (
                      <Ionicons name="leaf-outline" size={20} color="#047A36" />
                    )}
                  </View>
                  <View style={styles.autocompleteTextCol}>
                    <Text style={styles.autocompleteTitle} numberOfLines={1}>
                      {renderHighlightedText(sub.label, trimmedQuery)}
                    </Text>
                    <Text style={styles.autocompleteSub}>{sub.mainCategoryLabel}</Text>
                  </View>
                  <Ionicons
                    name="arrow-up-outline"
                    size={16}
                    color="#94A3B8"
                    style={{ transform: [{ rotate: '45deg' }] }}
                  />
                </TouchableOpacity>
                {(idx < matchingSubcategories.length - 1 || matchingShops.length > 0) && (
                  <FadingDivider id={`sub-${sub.id}`} />
                )}
              </React.Fragment>
            ))}

            {/* 2. Matching Real Stores */}
            {matchingShops.map((shop, idx) => {
              const shopPhoto =
                shop.bannerPhotoUrl ||
                (shop as any).logoUrl ||
                shop.coverImageUrl ||
                (shop as any).bannerUrl ||
                (shop as any).imageUrl;
              return (
              <React.Fragment key={shop.id}>
              <TouchableOpacity
                style={styles.autocompleteRow}
                onPress={() =>
                  navigation.navigate('VendorShop', {
                    vendorId: shop.id,
                    shop,
                  })
                }
                activeOpacity={0.7}
              >
                <View style={styles.storeSquare}>
                  {shopPhoto ? (
                    <Image
                      source={{ uri: shopPhoto }}
                      style={styles.storeImg}
                      resizeMode="cover"
                    />
                  ) : (
                    <Ionicons name="storefront-outline" size={20} color="#047A36" />
                  )}
                </View>
                <View style={styles.autocompleteTextCol}>
                  <Text style={styles.autocompleteTitle} numberOfLines={1}>
                    {renderHighlightedText(shop.shopName, trimmedQuery)}
                  </Text>
                  <Text style={styles.autocompleteSub} numberOfLines={1} ellipsizeMode="tail">
                    {shop.addressText || shop.areaName || 'Nearby Store'}
                  </Text>
                </View>
                <Ionicons
                  name="arrow-up-outline"
                  size={16}
                  color="#94A3B8"
                  style={{ transform: [{ rotate: '45deg' }] }}
                />
              </TouchableOpacity>
              {idx < matchingShops.length - 1 && (
                <FadingDivider id={`shop-${shop.id}`} />
              )}
              </React.Fragment>
              );
            })}

            {/* 3. Matching Live Catalogue Products */}
            {filteredProducts.slice(0, 12).map((prod, idx) => {
              const matchedShop = liveVendors.find((v) => v.id === prod.vendorId);
              return (
                <React.Fragment key={`prod-${prod.id}`}>
                  <TouchableOpacity
                    style={styles.autocompleteRow}
                    onPress={() =>
                      navigation.navigate('ProductDetail', {
                        productId: prod.id,
                        vendorId: prod.vendorId,
                      })
                    }
                    activeOpacity={0.7}
                  >
                    <View style={styles.storeSquare}>
                      {prod.imageUrl ? (
                        <Image
                          source={{ uri: prod.imageUrl }}
                          style={styles.storeImg}
                          resizeMode="cover"
                        />
                      ) : (
                        <Ionicons name="basket-outline" size={20} color="#047A36" />
                      )}
                    </View>
                    <View style={styles.autocompleteTextCol}>
                      <Text style={styles.autocompleteTitle} numberOfLines={1}>
                        {renderHighlightedText(prod.name, trimmedQuery)}
                      </Text>
                      <Text style={styles.autocompleteSub} numberOfLines={1} ellipsizeMode="tail">
                        ₹{prod.price} • {prod.quantityLabel}
                        {matchedShop?.shopName ? ` • ${matchedShop.shopName}` : ''}
                      </Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={16}
                      color="#94A3B8"
                    />
                  </TouchableOpacity>
                  {idx < Math.min(filteredProducts.length, 12) - 1 && (
                    <FadingDivider id={`prod-${prod.id}`} />
                  )}
                </React.Fragment>
              );
            })}

            {matchingSubcategories.length === 0 &&
              matchingShops.length === 0 &&
              filteredProducts.length === 0 && (
              <View style={styles.noResults}>
                <Ionicons name="search-outline" size={44} color={InstamartColors.inkMuted} />
                <Text style={styles.noResultsText}>
                  No products, categories or stores found
                </Text>
              </View>
            )}
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  inputWrapper: {
    flex: 1,
    height: 48,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  input: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 14.5,
    color: '#0F172A',
    paddingVertical: 0,
    marginLeft: 8,
  },
  scrollContent: {
    paddingVertical: 14,
  },
  emptySearchContainer: {
    paddingTop: 4,
  },
  medicalComingSoonBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    marginBottom: 16,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  medicalComingSoonText: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: '#0F766E',
    lineHeight: 18,
  },
  popularSection: {
    paddingHorizontal: 16,
    marginBottom: 24,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  clearAllText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12.5,
    color: '#047A36',
  },
  categoriesSection: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 16,
    color: '#0F172A',
    marginBottom: 12,
    letterSpacing: -0.2,
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 20,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  pillText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: '#334155',
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  recentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 20,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  recentPillTap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  recentPillText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: '#334155',
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  resultsContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingTop: 6,
  },
  autocompleteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 11,
    gap: 14,
    backgroundColor: '#FFFFFF',
  },
  subcatCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  subcatImg: {
    width: '100%',
    height: '100%',
  },
  storeSquare: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  storeImg: {
    width: '100%',
    height: '100%',
  },
  autocompleteTextCol: {
    flex: 1,
    justifyContent: 'center',
  },
  autocompleteTitle: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 15,
    color: '#0F172A',
  },
  autocompleteTitleBold: {
    fontFamily: 'PlusJakartaSans-ExtraBold',
    color: '#0F172A',
  },
  taperedDivider: {
    marginHorizontal: 16,
    height: 1.5,
    justifyContent: 'center',
  },
  autocompleteSub: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 2,
  },
  shopsSection: {
    marginBottom: 20,
    marginHorizontal: 16,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
  },
  shopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  shopRowInfo: {
    flex: 1,
    paddingRight: 10,
  },
  shopRowName: {
    ...AppTypography.cardTitle,
    fontSize: 14,
  },
  shopRowMeta: {
    ...AppTypography.cardMetaStrong,
    fontSize: 11,
    color: '#059669',
    marginTop: 2,
  },
  shopRowAddress: {
    ...AppTypography.cardMeta,
    fontSize: 11,
    marginTop: 1,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  noResults: {
    alignItems: 'center',
    marginTop: 60,
  },
  noResultsText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 14,
    color: InstamartColors.inkSoft,
    marginTop: 10,
  },
  cartBarContainer: {
    position: 'absolute',
    bottom: 56,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 1000,
  },
});
