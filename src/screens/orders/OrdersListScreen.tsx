import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Image,
  Alert,
  Platform,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CompositeScreenProps } from '@react-navigation/native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { MainTabParamList, RootStackParamList } from '../../navigation/types';
import { useOrderStore, PlacedOrder } from '../../state/useOrderStore';
import { useAuthStore } from '../../state/useAuthStore';
import { useCartStore } from '../../state/useCartStore';
import { dusmintApi } from '@dusmint/api-client';
import { OrderReceiptModal } from './widgets/OrderReceiptModal';

type Props = NativeStackScreenProps<RootStackParamList, any>;

export const OrdersListScreen: React.FC<Props> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const [selectedReceiptOrder, setSelectedReceiptOrder] = useState<PlacedOrder | null>(null);
  const [receiptModalVisible, setReceiptModalVisible] = useState(false);
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'price_high' | 'price_low'>('newest');
  const [filterCat, setFilterCat] = useState<string>('all');
  const [activeMenu, setActiveMenu] = useState<'sort' | 'filter' | null>(null);
  const [itemImageMap, setItemImageMap] = useState<Record<string, string>>({});

  // Read orders from Zustand store (ensures newly placed orders appear instantly!)
  const storeOrders = useOrderStore((s) => s.orders);

  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 0
  );

  const loadOrders = useCallback(async () => {
    const { isAuthenticated, token } = useAuthStore.getState();
    if (!isAuthenticated || !token) {
      setRefreshing(false);
      return;
    }
    try {
      const backendOrders = await dusmintApi.getOrders();
      if (backendOrders && backendOrders.length > 0) {
        const mappedOrders: PlacedOrder[] = backendOrders.map((bo: any) => {
          const items: any[] = Array.isArray(bo.items) ? bo.items : [];
          return {
            id: bo.id,
            orderCode: bo.orderCode || 'DM-ORDER',
            status: bo.status || 'placed',
            slotName: bo.slotName || 'Instant Delivery',
            createdAt: bo.createdAt || new Date().toISOString(),
            items,
            itemCount: bo.itemCount || items.reduce((acc, i) => acc + (i.quantity || 1), 0),
            totalRupees: Math.round((bo.totalPaise ?? 0) / 100),
            deliveryFeeRupees: Math.round((bo.deliveryFeePaise || 0) / 100),
            deliveryOtp: bo.deliveryOtp || undefined,
            deliveryAddress: bo.deliveryAddress || 'Saved Delivery Address',
            paymentModeTitle: bo.paymentMode || 'Online UPI',
            storeName: bo.vendorParts?.[0]?.vendorName || 'DusMint Store',
            vendorId: bo.vendorParts?.[0]?.vendorId || '',
          };
        });
        useOrderStore.getState().setOrders(mappedOrders);
      } else {
        useOrderStore.getState().setOrders([]);
      }
    } catch (err: any) {
      if (err?.response?.status !== 401) {
        console.warn('Orders fetch error from backend:', err);
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
    // Only poll if there are active (packing/on_the_way) orders
    const interval = setInterval(() => {
      const currentOrders = useOrderStore.getState().orders;
      const hasActive = currentOrders.some(
        (o) => o.status !== 'delivered' && o.status !== 'completed' && o.status !== 'cancelled'
      );
      if (hasActive) {
        loadOrders();
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [loadOrders]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadOrders();
  }, [loadOrders]);

  const applySortAndFilter = (list: PlacedOrder[]) => {
    const filtered =
      filterCat === 'all'
        ? list
        : list.filter((o) => {
            const text = `${o.storeName} ${o.items.map((i) => i.name).join(' ')}`.toLowerCase();
            if (filterCat === 'veg_fruits') return /veg|fruit|tomato|onion|potato|apple|banana|sabzi|mandi/.test(text);
            if (filterCat === 'general') return /atta|rice|oil|snack|drink|tea|kirana|traders|general/.test(text);
            if (filterCat === 'dairy') return /milk|paneer|curd|butter|cheese|ghee|dairy/.test(text);
            if (filterCat === 'meat') return /chicken|mutton|fish|egg|meat/.test(text);
            if (filterCat === 'restaurant') return /restaurant|biryani|pizza|burger|meal|kitchen/.test(text);
            if (filterCat === 'medical') return /medical|pharma|med|tablet|syrup/.test(text);
            return true;
          });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'oldest') return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      if (sortBy === 'price_high') return b.totalRupees - a.totalRupees;
      if (sortBy === 'price_low') return a.totalRupees - b.totalRupees;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  };

  const activeOrders = applySortAndFilter(
    storeOrders.filter((o) => o.status !== 'delivered' && o.status !== 'completed' && o.status !== 'cancelled')
  );
  const pastOrders = applySortAndFilter(
    storeOrders.filter((o) => o.status === 'delivered' || o.status === 'completed' || o.status === 'cancelled')
  );

  const handleTrackOrder = (order: PlacedOrder) => {
    navigation.navigate('OrderTracking', {
      orderId: order.id,
      orderCode: order.orderCode,
      status: order.status,
      deliveredAt:
        order.status === 'delivered' || order.status === 'completed'
          ? (order as any).deliveredAt
          : undefined,
      items: order.items,
      totalRupees: order.totalRupees,
      deliveryAddress: order.deliveryAddress,
      paymentModeTitle: order.paymentModeTitle,
      storeName: order.storeName,
      vendorId: order.vendorId,
    });
  };

  const handleStorePress = (order: PlacedOrder) => {
    if (order.vendorId) {
      navigation.navigate('VendorShop', { vendorId: order.vendorId });
    }
  };

  const executeReorder = (order: PlacedOrder, vendorId: string, vendorName: string) => {
    const cart = useCartStore.getState();
    let addedCount = 0;
    order.items.forEach((item) => {
      const catalogItemId = item.itemId || item.id;
      const itemVendorId = item.vendorId || vendorId;
      if (!catalogItemId || !itemVendorId) return;
      const qty = Math.max(1, Number(item.quantity || 1));
      cart.addItem({
        id: catalogItemId,
        vendorId: itemVendorId,
        vendorName,
        nameEn: item.name,
        pricePaise: item.price * 100,
        unit: item.quantityLabel || 'pack',
        stepQuantity: 1,
        categoryId: 'cat-default',
        photoUrl: item.imageUrl,
        isInStock: true,
      });
      if (qty > 1) {
        cart.setItemQuantity(catalogItemId, qty, false);
      }
      addedCount++;
    });

    if (addedCount === 0) {
      Alert.alert('Store Unavailable', 'Please visit the store page to re-add items.');
      return;
    }

    Alert.alert(
      'Items Added to Cart',
      `${addedCount} items from ${vendorName} have been added to your cart.`,
      [
        { text: 'Keep Browsing', style: 'cancel' },
        {
          text: 'Go to Cart',
          onPress: () => navigation.navigate('Cart'),
        },
      ]
    );
  };

  const handleReorder = (order: PlacedOrder) => {
    const targetVendorId = order.vendorId || '';
    const targetVendorName = order.storeName ? order.storeName.split(',')[0].trim() : 'Store';
    if (!targetVendorId) {
      Alert.alert('Store Unavailable', 'This store is no longer linked to this order.');
      return;
    }

    const cart = useCartStore.getState();
    if (cart.items.length > 0 && cart.currentVendorId && cart.currentVendorId !== targetVendorId) {
      const existingVendorName = cart.currentVendorName || 'another store';
      Alert.alert(
        'Replace cart items?',
        `Your cart contains items from ${existingVendorName}. Do you want to discard them and add items from ${targetVendorName}?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Replace Cart',
            style: 'destructive',
            onPress: () => {
              cart.clearCart();
              executeReorder(order, targetVendorId, targetVendorName);
            },
          },
        ]
      );
      return;
    }

    executeReorder(order, targetVendorId, targetVendorName);
  };

  const handleViewReceipt = (order: PlacedOrder) => {
    setSelectedReceiptOrder(order);
    setReceiptModalVisible(true);
  };

  const handleSupport = () => {
    navigation.navigate('HelpSupport');
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* 1. Header */}
      <View style={[styles.headerContainer, { paddingTop: topInset }]}>
        <View style={styles.headerBar}>
          {navigation.canGoBack() && (
            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => navigation.goBack()}
              activeOpacity={0.7}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="arrow-back" size={20} color="#0F172A" />
            </TouchableOpacity>
          )}
          <Text style={styles.headerTitle}>
            {activeOrders.length > 0 ? 'Your Orders' : 'Past Orders'}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 116 },
          storeOrders.length === 0 && { paddingHorizontal: 0, paddingTop: 0 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* 1.5 Sort & Filter Bar */}
        {storeOrders.length > 0 && (
          <View style={styles.controlsWrap}>
            <View style={styles.controlsRow}>
              <TouchableOpacity
                style={[styles.controlPill, activeMenu === 'sort' && styles.controlPillActive]}
                onPress={() => setActiveMenu(activeMenu === 'sort' ? null : 'sort')}
                activeOpacity={0.75}
              >
                <Ionicons name="swap-vertical" size={14} color={activeMenu === 'sort' ? '#047A36' : '#0F172A'} />
                <Text style={[styles.controlPillText, activeMenu === 'sort' && styles.controlPillTextActive]}>
                  Sort
                </Text>
                <Ionicons name="chevron-down" size={13} color={activeMenu === 'sort' ? '#047A36' : '#64748B'} />
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.controlPill,
                  (activeMenu === 'filter' || filterCat !== 'all') && styles.controlPillActive,
                ]}
                onPress={() => setActiveMenu(activeMenu === 'filter' ? null : 'filter')}
                activeOpacity={0.75}
              >
                <Ionicons
                  name="options-outline"
                  size={14}
                  color={activeMenu === 'filter' || filterCat !== 'all' ? '#047A36' : '#0F172A'}
                />
                <Text
                  style={[
                    styles.controlPillText,
                    (activeMenu === 'filter' || filterCat !== 'all') && styles.controlPillTextActive,
                  ]}
                >
                  Filter{filterCat !== 'all' ? ' • 1' : ''}
                </Text>
                <Ionicons
                  name="chevron-down"
                  size={13}
                  color={activeMenu === 'filter' || filterCat !== 'all' ? '#047A36' : '#64748B'}
                />
              </TouchableOpacity>
            </View>

            {activeMenu === 'sort' && (
              <View style={styles.menuChipsRow}>
                {[
                  { id: 'newest', label: 'Newest First' },
                  { id: 'oldest', label: 'Oldest First' },
                  { id: 'price_high', label: 'Price: High to Low' },
                  { id: 'price_low', label: 'Price: Low to High' },
                ].map((opt) => (
                  <TouchableOpacity
                    key={opt.id}
                    style={[styles.chipOption, sortBy === opt.id && styles.chipOptionActive]}
                    onPress={() => {
                      setSortBy(opt.id as any);
                      setActiveMenu(null);
                    }}
                  >
                    <Text style={[styles.chipOptionText, sortBy === opt.id && styles.chipOptionTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {activeMenu === 'filter' && (
              <View style={styles.menuChipsRow}>
                {[
                  { id: 'all', label: 'All' },
                  { id: 'veg_fruits', label: 'Veg & Fruits' },
                  { id: 'general', label: 'General' },
                  { id: 'dairy', label: 'Dairy' },
                  { id: 'meat', label: 'Meat' },
                  { id: 'restaurant', label: 'Restaurant' },
                  { id: 'medical', label: 'Medical' },
                ].map((opt) => (
                  <TouchableOpacity
                    key={opt.id}
                    style={[styles.chipOption, filterCat === opt.id && styles.chipOptionActive]}
                    onPress={() => {
                      setFilterCat(opt.id);
                      setActiveMenu(null);
                    }}
                  >
                    <Text style={[styles.chipOptionText, filterCat === opt.id && styles.chipOptionTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        )}

        {/* 2. Active Orders Section */}
        {activeOrders.length > 0 && (
          <View style={styles.sectionContainer}>
            {activeOrders.map((order) => {
              const visibleThumbs = order.items.slice(0, 4);
              const extraCount = order.items.length - visibleThumbs.length;
              const orderedDateStr = new Date(order.createdAt).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                hour: 'numeric',
                minute: '2-digit',
                hour12: true,
              });

              return (
                <View key={order.id} style={styles.activeCard}>
                  {/* Store Name + Top-Right 4-Digit Delivery OTP */}
                  <View style={styles.activeCardTopRow}>
                    <TouchableOpacity
                      style={styles.storeRow}
                      onPress={() => handleStorePress(order)}
                      activeOpacity={0.7}
                    >
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <Text style={styles.activeStoreName} numberOfLines={1}>
                            {order.storeName}
                          </Text>
                          <Ionicons name="chevron-forward" size={14} color="#0F172A" style={{ marginLeft: 3 }} />
                        </View>
                        <Text style={styles.activeOrderCode}>
                          Order #{order.orderCode}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    {order.deliveryOtp &&
                    ['rider_assigned', 'picking_up', 'picked_up', 'out_for_delivery', 'on_the_way'].includes(
                      String(order.status || '').toLowerCase()
                    ) ? (
                      <View style={styles.topRightOtpBadge}>
                        <Text style={styles.topRightOtpLabel}>OTP </Text>
                        <Text style={styles.topRightOtpDigits}>{order.deliveryOtp}</Text>
                      </View>
                    ) : null}
                  </View>

                  {/* Product Images (Left) + Total Items & Amount (Right) */}
                  <View style={styles.itemsPreviewRowCompact}>
                    <View style={styles.thumbsRow}>
                      {visibleThumbs.map((item, idx) => {
                        const resolvedImg =
                          item.imageUrl ||
                          (item as any).photoUrl ||
                          (item as any).photo_url ||
                          (item as any).image_url ||
                          itemImageMap[item.id] ||
                          itemImageMap[(item.name || '').toLowerCase().trim()];
                        return (
                          <View key={item.id || idx} style={styles.thumbSquare}>
                            {resolvedImg ? (
                              <Image source={{ uri: resolvedImg }} style={styles.thumbSquareImg} resizeMode="cover" />
                            ) : (
                              <Ionicons name="bag-handle-outline" size={18} color="#94A3B8" />
                            )}
                          </View>
                        );
                      })}
                      {extraCount > 0 && (
                        <View style={[styles.thumbSquare, styles.thumbExtraSquare]}>
                          <Text style={styles.thumbExtraText}>+{extraCount}</Text>
                        </View>
                      )}
                    </View>

                    <View style={styles.itemsRightSummary}>
                      <Text style={styles.itemCountPriceBig}>
                        {order.itemCount} {order.itemCount === 1 ? 'item' : 'items'} &bull; ₹{order.totalRupees}
                      </Text>
                      <Text style={styles.paidMutedText}>
                        {/cash|cod|delivery/i.test(order.paymentModeTitle) ? 'Pay on delivery' : 'Paid'}
                      </Text>
                    </View>
                  </View>

                  {/* Date/Time & Primary Green Track Order Button */}
                  <View style={styles.activeFooterRow}>
                    <Text style={styles.activeOtpTitle}>{orderedDateStr}</Text>

                    <TouchableOpacity
                      style={styles.trackLiveBtn}
                      onPress={() => handleTrackOrder(order)}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.trackLiveBtnText}>Track Order</Text>
                      <Ionicons name="arrow-forward" size={14} color="#FFFFFF" style={{ marginLeft: 5 }} />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {/* 3. Past Orders Section */}
        {pastOrders.length > 0 && (
          <View style={[styles.sectionContainer, { marginTop: activeOrders.length > 0 ? 10 : 0 }]}>
            <Text style={styles.pastSectionTitle}>PAST ORDERS ({pastOrders.length})</Text>

            {pastOrders.map((order) => {
              const formattedDate = new Date(order.createdAt).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <View key={order.id} style={styles.pastCard}>
                  {/* Top: Store & Delivered Badge */}
                  <View style={styles.pastTopRow}>
                    <TouchableOpacity
                      style={styles.pastStoreRow}
                      onPress={() => handleStorePress(order)}
                      activeOpacity={0.7}
                    >
                      <View style={styles.pastStoreIconCircle}>
                        <Ionicons name="storefront-outline" size={16} color="#4B5563" />
                      </View>
                      <View style={{ flex: 1, marginLeft: 8 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <Text style={styles.pastStoreName} numberOfLines={1}>
                            {order.storeName}
                          </Text>
                          <Ionicons name="chevron-forward" size={13} color="#6B7280" style={{ marginLeft: 3 }} />
                        </View>
                        <Text style={styles.pastDateText}>
                          Order #{order.orderCode} &bull; {formattedDate}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    {order.status === 'cancelled' ? (
                      <View style={[styles.deliveredChip, { backgroundColor: '#FEF2F2' }]}>
                        <Ionicons name="close-circle" size={12} color="#DC2626" style={{ marginRight: 3 }} />
                        <Text style={[styles.deliveredChipText, { color: '#DC2626' }]}>Cancelled</Text>
                      </View>
                    ) : (
                      <View style={styles.deliveredChip}>
                        <Ionicons name="checkmark-circle" size={12} color="#059669" style={{ marginRight: 3 }} />
                        <Text style={styles.deliveredChipText}>Delivered</Text>
                      </View>
                    )}
                  </View>

                  {/* Middle: Items List */}
                  <View style={styles.pastItemsBox}>
                    {order.items.map((item, idx) => (
                      <View key={item.id || idx} style={styles.pastItemRow}>
                        {item.imageUrl ? (
                          <Image source={{ uri: item.imageUrl }} style={styles.pastItemThumb} />
                        ) : (
                          <View style={styles.pastItemThumbFallback}>
                            <Ionicons name="basket-outline" size={14} color="#9CA3AF" />
                          </View>
                        )}
                        <Text style={styles.pastItemName} numberOfLines={1}>
                          {item.name}
                        </Text>
                        <Text style={styles.pastItemQty}>x{item.quantity}</Text>
                        <Text style={styles.pastItemPrice}>₹{item.price * item.quantity}</Text>
                      </View>
                    ))}
                  </View>

                  {/* Bottom: Total & Actions */}
                  <View style={styles.pastFooterRow}>
                    <View>
                      <Text style={styles.pastTotalLabel}>TOTAL PAID</Text>
                      <Text style={styles.pastTotalAmount}>₹{order.totalRupees}</Text>
                    </View>

                    <View style={styles.pastActionButtons}>
                      <TouchableOpacity
                        style={styles.receiptBtn}
                        onPress={() => handleViewReceipt(order)}
                        activeOpacity={0.75}
                      >
                        <Text style={styles.receiptBtnText}>View Receipt</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.reorderBtn}
                        onPress={() => handleReorder(order)}
                        activeOpacity={0.85}
                      >
                        <Ionicons name="repeat" size={14} color="#FFFFFF" style={{ marginRight: 4 }} />
                        <Text style={styles.reorderBtnText}>Reorder</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {/* 4. Empty State if zero orders */}
        {storeOrders.length === 0 && (
          <View style={styles.emptySection}>
            <Text style={styles.caption}>PAST ORDERS</Text>
            <View style={styles.emptyCard}>
              <Ionicons name="basket-outline" size={38} color="#94A3B8" style={{ marginBottom: 12 }} />
              <Text style={styles.emptyTitle}>No orders yet</Text>
              <TouchableOpacity
                style={styles.addBtn}
                onPress={() => navigation.navigate('MainTabs', { screen: 'HomeTab' })}
                activeOpacity={0.8}
              >
                <Text style={styles.addBtnText}>Explore Fresh Store</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

      </ScrollView>

      {/* Swiggy Instamart-Grade Order Receipt & Tax Invoice Modal */}
      <OrderReceiptModal
        visible={receiptModalVisible}
        onClose={() => setReceiptModalVisible(false)}
        order={selectedReceiptOrder}
        onReorder={handleReorder}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  headerContainer: {
    backgroundColor: '#FFFFFF',
  },
  headerBar: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  headerTitle: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 18,
    color: '#0F172A',
  },
  headerSubtitle: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 12,
    color: '#6B7280',
    marginTop: 1,
  },
  supportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  supportBtnText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#15803D',
    marginLeft: 4,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 110,
  },
  sectionContainer: {
    marginBottom: 20,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  livePulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#16A34A',
    marginRight: 6,
  },
  sectionTitle: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 11.5,
    color: '#64748B',
    letterSpacing: 0.6,
  },
  pastSectionTitle: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 11.5,
    color: '#64748B',
    letterSpacing: 0.6,
    marginBottom: 10,
  },
  activeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 13,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  activeCardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  storeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  storeIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeStoreName: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 14.5,
    color: '#0F172A',
  },
  activeOrderCode: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  activeEtaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  activeEtaText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 11,
    color: '#047A36',
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  topRightOtpBadge: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  topRightOtpLabel: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#64748B',
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  topRightOtpDigits: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13.5,
    color: '#0F172A',
    letterSpacing: 1,
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  itemsPreviewRowCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    marginBottom: 9,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#F1F5F9',
    gap: 10,
  },
  itemsRightSummary: {
    alignItems: 'flex-end',
  },
  thumbsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  thumbSquare: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbSquareImg: {
    width: '100%',
    height: '100%',
  },
  thumbExtraSquare: {
    backgroundColor: '#F1F5F9',
  },
  thumbExtraText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12,
    color: '#475569',
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  itemCountPriceBig: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 14,
    color: '#0F172A',
  },
  paidMutedText: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 12.5,
    color: '#64748B',
  },
  itemsPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    marginBottom: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#F1F5F9',
  },
  avatarStack: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 10,
  },
  avatarWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    overflow: 'hidden',
    backgroundColor: '#F3F4F6',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  avatarFallback: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
  },
  extraBadgeWrap: {
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  extraBadgeText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 9,
    color: '#FFFFFF',
    lineHeight: 11,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  itemNamesCol: {
    flex: 1,
  },
  itemNamesText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#111827',
  },
  itemCountPrice: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11,
    color: '#6B7280',
    marginTop: 1,
  },
  activeFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  activeOtpTitle: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: '#64748B',
  },
  otpValueDigits: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13,
    color: '#0F172A',
    letterSpacing: 1.5,
  },
  controlsWrap: {
    marginBottom: 14,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  controlPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  controlPillActive: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  controlPillText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12.5,
    color: '#0F172A',
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  controlPillTextActive: {
    color: '#047A36',
  },
  menuChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  chipOption: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chipOptionActive: {
    backgroundColor: '#047A36',
    borderColor: '#047A36',
  },
  chipOptionText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#334155',
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  chipOptionTextActive: {
    color: '#FFFFFF',
    fontFamily: 'PlusJakartaSans-SemiBold',
  },
  trackLiveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#047A36',
    borderRadius: 11,
    paddingHorizontal: 16,
    paddingVertical: 8.5,
  },
  trackLiveBtnText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13,
    color: '#FFFFFF',
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  pastCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#EEEEEE',
  },
  pastTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  pastStoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  pastStoreIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pastStoreName: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: '#111827',
  },
  pastDateText: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 11,
    color: '#6B7280',
    marginTop: 1,
  },
  deliveredChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  deliveredChipText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 10.5,
    color: '#059669',
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  pastItemsBox: {
    backgroundColor: '#F9FAFB',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 12,
  },
  pastItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
  },
  pastItemThumb: {
    width: 24,
    height: 24,
    borderRadius: 4,
    backgroundColor: '#E5E7EB',
    marginRight: 8,
  },
  pastItemThumbFallback: {
    width: 24,
    height: 24,
    borderRadius: 4,
    backgroundColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  pastItemName: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 11.5,
    color: '#374151',
    flex: 1,
  },
  pastItemQty: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11,
    color: '#6B7280',
    marginRight: 8,
  },
  pastItemPrice: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11.5,
    color: '#111827',
  },
  pastFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#F3F4F6',
  },
  pastTotalLabel: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 9.5,
    color: '#6B7280',
    letterSpacing: 0.3,
  },
  pastTotalAmount: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 14,
    color: '#111827',
  },
  pastActionButtons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  receiptBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#F3F4F6',
    marginRight: 8,
  },
  receiptBtnText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11.5,
    color: '#374151',
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  reorderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#047A36',
  },
  reorderBtnText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11.5,
    color: '#FFFFFF',
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  emptySection: {
    marginTop: 20,
    marginHorizontal: 16,
  },
  caption: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11,
    letterSpacing: 1.2,
    color: '#777777',
    marginBottom: 8,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 24,
    alignItems: 'center',
  },
  emptyTitle: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 16,
    color: '#0F172A',
    marginBottom: 16,
  },
  addBtn: {
    backgroundColor: '#047A36',
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 22,
  },
  addBtnText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: '#FFFFFF',
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
});
