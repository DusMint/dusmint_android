import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  RefreshControl,
  Linking,
  Platform,
  StatusBar,
  Animated,
  Easing,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/types';
import { dusmintApi } from '@dusmint/api-client';
import { OrderSummary } from '@dusmint/api-client/types';
import { useCartStore } from '../../state/useCartStore';
import { useOrderStore, PlacedOrder } from '../../state/useOrderStore';
import { OrderReceiptModal } from './widgets/OrderReceiptModal';
import { LOCAL_SHOPS } from '../home/data/homeData';
import { subscribeOrderUpdates } from '../../services/realtimeInventory';

type Props = NativeStackScreenProps<RootStackParamList, 'OrderTracking'>;

interface OrderedItemPreview {
  id: string;
  name: string;
  price: number;
  quantity: number;
  imageUrl?: string;
  quantityLabel?: string;
}

const POLL_BUFFER_MS = 30000; // Slow 30s safety fallback; live transitions arrive instantaneously via WebSocket

function formatFlowTime(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  let hours = d.getHours();
  const mins = d.getMinutes();
  const ampm = hours >= 12 ? 'pm' : 'am';
  hours = hours % 12 || 12;
  const minStr = mins < 10 ? `0${mins}` : String(mins);
  return `${hours}:${minStr} ${ampm}`;
}

export const OrderTrackingScreen: React.FC<Props> = ({ route, navigation }) => {
  const insets = useSafeAreaInsets();
  const {
    orderId,
    orderCode = 'DM-ORDER',
    status: passedStatus,
    deliveredAt: passedDeliveredAt,
    items: passedItems,
    totalRupees: passedTotalRupees,
    deliveryAddress: passedDeliveryAddress,
    paymentModeTitle: passedPaymentMode,
    storeName: passedStoreName,
    vendorId: passedVendorId,
  } = route.params || {};

  const [order, setOrder] = useState<OrderSummary | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [receiptModalVisible, setReceiptModalVisible] = useState(false);
  const [bufferedDistanceKm, setBufferedDistanceKm] = useState<number>(2.0);
  const [trackWidth, setTrackWidth] = useState<number>(0);

  const scooterSlideAnim = useRef(new Animated.Value(0)).current;
  const scooterBobAnim = useRef(new Animated.Value(0)).current;

  const storeOrders = useOrderStore((s) => s.orders);
  const matchedStoreOrder = storeOrders.find(
    (o) => o.id === orderId || o.orderCode === orderCode
  );

  const displayOrderCode = order?.orderCode || matchedStoreOrder?.orderCode || orderCode;
  const resolvedStoreName =
    order?.vendorParts?.[0]?.vendorName ||
    passedStoreName ||
    matchedStoreOrder?.storeName ||
    'Local Store';
  const resolvedVendorId =
    order?.vendorParts?.[0]?.vendorId ||
    passedVendorId ||
    matchedStoreOrder?.vendorId ||
    '';

  const displayItems: OrderedItemPreview[] =
    order?.items && order.items.length > 0
      ? order.items
      : passedItems && passedItems.length > 0
      ? passedItems
      : matchedStoreOrder?.items || [];

  const totalRupees =
    typeof order?.totalPaise === 'number'
      ? Math.round(order.totalPaise / 100)
      : passedTotalRupees ?? matchedStoreOrder?.totalRupees ?? 0;

  const deliveryAddress =
    order?.deliveryAddress ||
    passedDeliveryAddress ||
    matchedStoreOrder?.deliveryAddress ||
    'Saved Delivery Address';

  const paymentModeTitle =
    order?.paymentMode ||
    passedPaymentMode ||
    matchedStoreOrder?.paymentModeTitle ||
    'Cash on Delivery';

  const effectiveStatus = (
    order?.status ||
    passedStatus ||
    matchedStoreOrder?.status ||
    'awaiting_vendors'
  ).toLowerCase();

  const partStatuses = (order?.vendorParts || []).map((p) => (p.status || '').toLowerCase());

  const isCancelled = effectiveStatus === 'cancelled';
  const isDelivered = effectiveStatus === 'delivered' || effectiveStatus === 'completed';
  const isPartiallyRejected = effectiveStatus === 'partially_rejected';
  const unavailableItems = (order?.items || []).filter((it) => it.status === 'unavailable');
  const hasShortageOrPartial = isPartiallyRejected || unavailableItems.length > 0;
  const canCancelOrder = [
    'placed',
    'awaiting_vendors',
    'confirmed',
    'partially_rejected',
    'ready',
    'rider_searching',
    'rider_assigned',
  ].includes(effectiveStatus);
  const [isCancelling, setIsCancelling] = useState(false);

  const handleCancelOrder = () => {
    if (!orderId || isCancelling) return;
    Alert.alert(
      'Cancel Order?',
      'Are you sure you want to cancel this order? Any online payment will be refunded automatically.',
      [
        { text: 'Keep Order', style: 'cancel' },
        {
          text: 'Yes, Cancel',
          style: 'destructive',
          onPress: async () => {
            setIsCancelling(true);
            try {
              await dusmintApi.cancelOrder(orderId, 'Cancelled by customer');
              await fetchOrder();
            } catch (err: any) {
              Alert.alert(
                'Cannot Cancel',
                err?.response?.data?.message || err?.message || 'Unable to cancel this order right now.'
              );
            } finally {
              setIsCancelling(false);
            }
          },
        },
      ]
    );
  };

  const isRiderPickedUp =
    isDelivered ||
    effectiveStatus === 'assigned_to_rider' ||
    effectiveStatus === 'picked_up' ||
    effectiveStatus === 'out_for_delivery' ||
    effectiveStatus === 'on_the_way' ||
    partStatuses.some((s) => s === 'picked_up' || s === 'delivered');

  const isPackingOrReady =
    isRiderPickedUp ||
    effectiveStatus === 'packing' ||
    effectiveStatus === 'ready' ||
    effectiveStatus === 'ready_for_pickup' ||
    effectiveStatus === 'rider_searching' ||
    effectiveStatus === 'rider_assigned' ||
    effectiveStatus === 'picking_up' ||
    partStatuses.some((s) => ['packing', 'ready', 'picked_up', 'delivered'].includes(s));

  const isShopAccepted =
    isPackingOrReady ||
    effectiveStatus === 'confirmed' ||
    partStatuses.some((s) =>
      ['accepted', 'packing', 'ready', 'picked_up', 'delivered'].includes(s)
    );

  // Timestamps formatted like "2:25 pm"
  const placedTime =
    formatFlowTime(order?.createdAt || matchedStoreOrder?.createdAt) ||
    formatFlowTime(new Date().toISOString()) ||
    'Just now';

  const firstAcceptedAt = order?.vendorParts?.find((p) => p.acceptedAt)?.acceptedAt;
  const firstPackedAt = order?.vendorParts?.find((p) => p.packedAt || p.readyAt);
  const shopTime =
    formatFlowTime(firstPackedAt?.packedAt || firstPackedAt?.readyAt || firstAcceptedAt || order?.confirmedAt) ||
    (isShopAccepted ? 'In progress' : 'Waiting');

  const firstPickedUpAt = order?.vendorParts?.find((p) => p.pickedUpAt)?.pickedUpAt;
  const riderTime =
    formatFlowTime(firstPickedUpAt) ||
    (isRiderPickedUp ? 'On the way' : 'Pending');

  const deliveredTime =
    formatFlowTime(order?.deliveredAt || passedDeliveredAt) ||
    (isDelivered ? 'Delivered' : 'Est. 9–12 mins');

  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 0
  );

  // Fetch order details from backend
  const fetchOrder = useCallback(async () => {
    if (!orderId) return;
    try {
      const data = await dusmintApi.getOrderDetail(orderId);
      if (data) {
        setOrder(data);
        if (typeof data.rider?.distanceKm === 'number') {
          setBufferedDistanceKm(Math.max(0.1, Number(data.rider.distanceKm.toFixed(1))));
        } else if (typeof data.distanceKm === 'number' && data.distanceKm > 0) {
          setBufferedDistanceKm((prev) => (prev === 2.0 ? Number(data.distanceKm!.toFixed(1)) : prev));
        }
      }
    } catch {
      // Keep existing state cleanly if offline
    } finally {
      setRefreshing(false);
    }
  }, [orderId]);

  useEffect(() => {
    fetchOrder();

    if (!isDelivered && !isCancelled && orderId) {
      const unsubWs = subscribeOrderUpdates(
        orderId,
        () => {
          fetchOrder();
        },
        () => {
          fetchOrder();
        }
      );
      const pollTimer = setInterval(() => {
        fetchOrder();
      }, POLL_BUFFER_MS);
      return () => {
        unsubWs();
        clearInterval(pollTimer);
      };
    }
  }, [fetchOrder, isDelivered, isCancelled, orderId]);

  // Sync distance directly from live backend rider coordinates when available
  useEffect(() => {
    if (typeof order?.rider?.distanceKm === 'number') {
      setBufferedDistanceKm(Math.max(0.1, Number(order.rider.distanceKm.toFixed(1))));
    }
  }, [order?.rider?.distanceKm]);

  // Progress ratio for the scooter progress bar (0.15 when picked up -> 1.0 when delivered)
  const initialDist = Math.max(order?.distanceKm || 2.5, 0.5);
  const riderProgress = isDelivered
    ? 1
    : isRiderPickedUp
    ? Math.min(0.92, Math.max(0.18, 1 - bufferedDistanceKm / initialDist))
    : 0;

  useEffect(() => {
    Animated.timing(scooterSlideAnim, {
      toValue: riderProgress,
      duration: 650,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [riderProgress, scooterSlideAnim]);

  useEffect(() => {
    if (!isRiderPickedUp || isDelivered || isCancelled) {
      scooterBobAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scooterBobAnim, {
          toValue: -2.5,
          duration: 420,
          useNativeDriver: true,
        }),
        Animated.timing(scooterBobAnim, {
          toValue: 0,
          duration: 420,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [isRiderPickedUp, isDelivered, isCancelled, scooterBobAnim]);

  const handleCallRider = () => {
    const phone = order?.rider?.phone || '';
    if (!phone) {
      Alert.alert('Rider Contact', 'Rider phone number will appear once a rider picks up your order.');
      return;
    }
    Linking.openURL(`tel:${phone}`).catch(() => {});
  };

  const handleHelpPress = () => {
    Alert.alert(
      'DusMint Support',
      `Need help with Order #${displayOrderCode}?`,
      [
        {
          text: 'Help & Support',
          onPress: () => navigation.navigate('HelpSupport'),
        },
        ...(isDelivered && orderId
          ? [
              {
                text: 'Report Quality Issue',
                onPress: () => navigation.navigate('ReportClaim', { orderId }),
              },
            ]
          : []),
        { text: 'Close', style: 'cancel' },
      ]
    );
  };

  const executeReorder = () => {
    const cleanVendorName = (resolvedStoreName || 'Local Store').split(',')[0].trim();
    const cart = useCartStore.getState();
    let addedCount = 0;
    displayItems.forEach((item) => {
      const catalogItemId = (item as any).itemId || item.id;
      const itemVendorId = (item as any).vendorId || resolvedVendorId || '';
      if (!catalogItemId || !itemVendorId) return;
      const qty = Math.max(1, Number(item.quantity || 1));
      cart.addItem({
        id: catalogItemId,
        vendorId: itemVendorId,
        vendorName: cleanVendorName,
        categoryId: 'cat-reorder',
        nameEn: item.name,
        unit: item.quantityLabel || '1 pc',
        stepQuantity: 1,
        pricePaise: item.price * 100,
        photoUrl: item.imageUrl,
        isInStock: true,
      });
      if (qty > 1) {
        cart.setItemQuantity(catalogItemId, qty, false);
      }
      addedCount++;
    });
    if (addedCount === 0) {
      Alert.alert('Unavailable', 'Items from this order could not be added directly. Please browse the store.');
      return;
    }
    navigation.navigate('Cart');
  };

  const handleReorder = () => {
    const cart = useCartStore.getState();
    if (cart.items.length > 0 && cart.currentVendorId && resolvedVendorId && cart.currentVendorId !== resolvedVendorId) {
      Alert.alert(
        'Replace cart items?',
        'Your cart already has items from another shop. Replace them?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Replace',
            style: 'destructive',
            onPress: () => {
              cart.clearCart();
              executeReorder();
            },
          },
        ]
      );
      return;
    }
    executeReorder();
  };

  const handleStorePress = () => {
    if (resolvedVendorId) {
      navigation.navigate('VendorShop', { vendorId: resolvedVendorId });
    }
  };

  const receiptOrder: PlacedOrder = matchedStoreOrder || {
    id: orderId || 'DM-ORDER',
    orderCode: displayOrderCode,
    status: isDelivered ? 'delivered' : isCancelled ? 'cancelled' : 'on_the_way',
    slotName: order?.slotName || 'Instant 9 Mins',
    createdAt: order?.createdAt || new Date().toISOString(),
    vendorId: resolvedVendorId,
    storeName: resolvedStoreName,
    items: displayItems.map((i) => ({
      id: i.id,
      name: i.name,
      price: i.price,
      quantity: i.quantity,
      quantityLabel: i.quantityLabel || '1 pc',
      imageUrl: i.imageUrl,
    })),
    itemCount: displayItems.reduce((acc, i) => acc + (i.quantity || 1), 0),
    totalRupees,
    deliveryFeeRupees: Math.round((order?.deliveryFeePaise || 0) / 100),
    deliveryOtp: order?.deliveryOtp || undefined,
    deliveryAddress,
    paymentModeTitle,
  };

  const usableTrackWidth = Math.max(0, trackWidth - 28);
  const scooterTranslateX = scooterSlideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, usableTrackWidth],
  });
  const fillWidthPct = scooterSlideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Minimal Header (Matching Saved Addresses) */}
      <View style={[styles.header, { paddingTop: topInset }]}>
        <View style={styles.headerBar}>
          <TouchableOpacity
            onPress={() => {
              if (navigation.canGoBack()) {
                navigation.goBack();
              } else {
                navigation.navigate('MainTabs', { screen: 'HomeTab' });
              }
            }}
            style={styles.backBtn}
            activeOpacity={0.7}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="arrow-back" size={20} color="#0F172A" />
          </TouchableOpacity>

          <Text style={styles.headerTitle}>Track Order</Text>
        </View>

        <TouchableOpacity style={styles.helpBtn} onPress={handleHelpPress} activeOpacity={0.75}>
          <Text style={styles.helpBtnText}>Help</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 20) + 24 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              fetchOrder();
            }}
            colors={['#047A36']}
          />
        }
      >
        {isCancelled ? (
          <View style={styles.cancelledCard}>
            <Ionicons name="close-circle-outline" size={26} color="#DC2626" />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.cancelledTitle}>Order Cancelled</Text>
              <Text style={styles.cancelledSub}>
                If you paid online, your refund will be credited back automatically.
              </Text>
            </View>
          </View>
        ) : null}

        {/* Minimal Flowchart Timeline Card */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.sectionHeading}>Order Progress</Text>
            <TouchableOpacity onPress={handleStorePress} activeOpacity={0.7}>
              <Text style={styles.storeLink}>{resolvedStoreName}</Text>
            </TouchableOpacity>
          </View>

          {/* 1. Placed an order */}
          <View style={styles.flowRow}>
            <View style={styles.nodeCol}>
              <View style={[styles.nodeDot, styles.nodeDone]}>
                <Ionicons name="checkmark" size={12} color="#FFFFFF" />
              </View>
              <View style={[styles.connectorLine, isShopAccepted && styles.connectorDone]} />
            </View>
            <View style={styles.flowBody}>
              <View style={styles.flowTitleRow}>
                <Text style={styles.flowTitle}>Placed an order</Text>
                <Text style={styles.flowTime}>{placedTime}</Text>
              </View>
              <Text style={styles.flowSub}>Order ID #{displayOrderCode}</Text>

              {displayItems.length > 0 && (
                <View style={styles.itemsBox}>
                  {displayItems.map((it, idx) => (
                    <View key={it.id || idx} style={[styles.itemLine, idx > 0 && styles.itemLineBorder]}>
                      <Text style={styles.itemName} numberOfLines={1}>
                        {it.name} × {it.quantity}
                      </Text>
                      <Text style={styles.itemPrice}>₹{it.price * it.quantity}</Text>
                    </View>
                  ))}
                  <View style={styles.itemTotalLine}>
                    <Text style={styles.itemTotalLabel}>Total ({paymentModeTitle})</Text>
                    <Text style={styles.itemTotalVal}>₹{totalRupees}</Text>
                  </View>
                </View>
              )}
            </View>
          </View>

          {/* 2. Shop accepted / Packing */}
          <View style={styles.flowRow}>
            <View style={styles.nodeCol}>
              <View
                style={[
                  styles.nodeDot,
                  isPackingOrReady ? styles.nodeDone : isShopAccepted ? styles.nodeActive : styles.nodePending,
                ]}
              >
                {isPackingOrReady ? (
                  <Ionicons name="checkmark" size={12} color="#FFFFFF" />
                ) : isShopAccepted ? (
                  <View style={styles.innerPulseDot} />
                ) : null}
              </View>
              <View style={[styles.connectorLine, isRiderPickedUp && styles.connectorDone]} />
            </View>
            <View style={styles.flowBody}>
              <View style={styles.flowTitleRow}>
                <Text style={[styles.flowTitle, !isShopAccepted && styles.flowTitleMuted]}>
                  {isPackingOrReady ? 'Shop accepted & packing' : isShopAccepted ? 'Shop accepted the order' : 'Waiting for shop acceptance'}
                </Text>
                <Text style={styles.flowTime}>{shopTime}</Text>
              </View>
              <Text style={styles.flowSub}>
                {isPackingOrReady
                  ? isRiderPickedUp
                    ? `${resolvedStoreName} packed & sealed your bag.`
                    : `${resolvedStoreName} is packing your items.`
                  : isShopAccepted
                  ? `${resolvedStoreName} confirmed your order and is starting to pack.`
                  : `Sent to ${resolvedStoreName}. They will confirm shortly.`}
              </Text>
            </View>
          </View>

          {/* 3. Rider has your order + Horizontal Scooter Progress Bar + Buffered KM */}
          <View style={styles.flowRow}>
            <View style={styles.nodeCol}>
              <View
                style={[
                  styles.nodeDot,
                  isDelivered ? styles.nodeDone : isRiderPickedUp ? styles.nodeActive : styles.nodePending,
                ]}
              >
                {isDelivered ? (
                  <Ionicons name="checkmark" size={12} color="#FFFFFF" />
                ) : isRiderPickedUp ? (
                  <View style={styles.innerPulseDot} />
                ) : null}
              </View>
              <View style={[styles.connectorLine, isDelivered && styles.connectorDone]} />
            </View>
            <View style={styles.flowBody}>
              <View style={styles.flowTitleRow}>
                <Text style={[styles.flowTitle, !isRiderPickedUp && styles.flowTitleMuted]}>
                  Rider has your order
                </Text>
                <Text style={styles.flowTime}>{riderTime}</Text>
              </View>
              <Text style={styles.flowSub}>
                {isDelivered
                  ? 'Rider reached your doorstep.'
                  : isRiderPickedUp
                  ? `${order?.rider?.name || 'Delivery partner'} is heading to your address.`
                  : effectiveStatus === 'picking_up'
                  ? `${order?.rider?.name || 'Delivery partner'} arrived at the store to pick up your bag.`
                  : effectiveStatus === 'rider_assigned'
                  ? `${order?.rider?.name || 'Delivery partner'} is on the way to the store.`
                  : effectiveStatus === 'rider_searching' || effectiveStatus === 'ready'
                  ? 'Order packed! Assigning a nearby delivery partner...'
                  : 'Rider will pick up your bag once packed.'}
              </Text>

              {/* Horizontal In-Progress Line with Animated Scooter Icon */}
              <View style={styles.scooterTrackBox}>
                <View
                  style={styles.trackWrap}
                  onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
                >
                  <View style={styles.trackBg}>
                    <Animated.View style={[styles.trackFill, { width: fillWidthPct }]} />
                  </View>

                  <Animated.View
                    style={[
                      styles.scooterBadge,
                      {
                        transform: [
                          { translateX: scooterTranslateX },
                          { translateY: scooterBobAnim },
                        ],
                      },
                    ]}
                  >
                    <Ionicons
                      name="bicycle"
                      size={16}
                      color={isRiderPickedUp ? '#047A36' : '#94A3B8'}
                    />
                  </Animated.View>
                </View>

                <View style={styles.distanceRow}>
                  <Text style={styles.distanceText}>
                    {isDelivered
                      ? '0.0 km — Arrived'
                      : isRiderPickedUp
                      ? `${bufferedDistanceKm.toFixed(1)} km away from you`
                      : 'Waiting for pickup'}
                  </Text>
                  {order?.rider?.phone ? (
                    <TouchableOpacity onPress={handleCallRider} style={styles.callChip} activeOpacity={0.75}>
                      <Ionicons name="call-outline" size={13} color="#047A36" />
                      <Text style={styles.callChipText}>Call Rider</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
            </View>
          </View>

          {/* 4. Order received */}
          <View style={styles.flowRow}>
            <View style={styles.nodeCol}>
              <View style={[styles.nodeDot, isDelivered ? styles.nodeDone : styles.nodePending]}>
                {isDelivered ? <Ionicons name="checkmark" size={12} color="#FFFFFF" /> : null}
              </View>
            </View>
            <View style={[styles.flowBody, { paddingBottom: 0 }]}>
              <View style={styles.flowTitleRow}>
                <Text style={[styles.flowTitle, !isDelivered && styles.flowTitleMuted]}>
                  Order received
                </Text>
                <Text style={styles.flowTime}>{deliveredTime}</Text>
              </View>
              <Text style={styles.flowSub}>
                {isDelivered
                  ? 'Delivered safely to your doorstep.'
                  : `Delivering to ${deliveryAddress}`}
              </Text>
            </View>
          </View>
        </View>

        {/* Shortage / Partial Rejection Notice */}
        {!isCancelled && hasShortageOrPartial ? (
          <View
            style={{
              backgroundColor: '#FFFBEB',
              borderWidth: 1,
              borderColor: '#FDE68A',
              borderRadius: 16,
              padding: 14,
              marginBottom: 12,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <Ionicons name="information-circle" size={20} color="#B45309" style={{ marginRight: 10 }} />
            <Text style={{ flex: 1, fontSize: 12.5, color: '#92400E', lineHeight: 18 }}>
              {isPartiallyRejected
                ? 'One store could not fulfill its items. Remaining items will be delivered at your updated total.'
                : `${unavailableItems.length} unavailable item${unavailableItems.length > 1 ? 's were' : ' was'} removed. Your order total has been updated.`}
            </Text>
          </View>
        ) : null}

        {/* Doorstep OTP Strip (shown once rider is assigned / out for delivery) */}
        {!isDelivered &&
        !isCancelled &&
        (isRiderPickedUp || effectiveStatus === 'rider_assigned' || effectiveStatus === 'picking_up') &&
        (order?.deliveryOtp || matchedStoreOrder?.deliveryOtp) ? (
          <View style={styles.otpCard}>
            <Text style={styles.otpTitle}>Doorstep Delivery OTP</Text>
            <View style={styles.otpBadge}>
              <Text style={styles.otpDigits}>{order?.deliveryOtp || matchedStoreOrder?.deliveryOtp}</Text>
            </View>
          </View>
        ) : null}

        {/* Minimal Actions Card */}
        <View style={styles.actionsCard}>
          {canCancelOrder ? (
            <TouchableOpacity
              style={[styles.secondaryActionBtn, { borderColor: '#FECACA', backgroundColor: '#FEF2F2' }]}
              onPress={handleCancelOrder}
              disabled={isCancelling}
              activeOpacity={0.8}
            >
              <Ionicons name="close-circle-outline" size={16} color="#DC2626" />
              <Text style={[styles.secondaryActionText, { color: '#DC2626' }]}>
                {isCancelling ? 'Cancelling...' : 'Cancel Order'}
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.secondaryActionBtn}
              onPress={() => setReceiptModalVisible(true)}
              activeOpacity={0.8}
            >
              <Ionicons name="download-outline" size={16} color="#0F172A" />
              <Text style={styles.secondaryActionText}>Download Invoice</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.primaryActionBtn}
            onPress={handleReorder}
            activeOpacity={0.85}
          >
            <Ionicons name="repeat-outline" size={16} color="#FFFFFF" />
            <Text style={styles.primaryActionText}>Order Again</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <OrderReceiptModal
        visible={receiptModalVisible}
        onClose={() => setReceiptModalVisible(false)}
        order={receiptOrder}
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
  },
  headerBar: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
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
  headerSub: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  helpBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  helpBtnText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 13.5,
    color: '#64748B',
  },
  scrollContent: {
    padding: 16,
    gap: 14,
  },
  cancelledCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 16,
    padding: 14,
  },
  cancelledTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 14.5,
    color: '#991B1B',
  },
  cancelledSub: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 12.5,
    color: '#B91C1C',
    marginTop: 2,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  sectionHeading: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 15,
    color: '#0F172A',
  },
  storeLink: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12.5,
    color: '#047A36',
  },
  flowRow: {
    flexDirection: 'row',
  },
  nodeCol: {
    width: 24,
    alignItems: 'center',
  },
  nodeDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  nodeDone: {
    backgroundColor: '#047A36',
  },
  nodeActive: {
    backgroundColor: '#ECFDF5',
    borderWidth: 2,
    borderColor: '#047A36',
  },
  nodePending: {
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#CBD5E1',
  },
  innerPulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#047A36',
  },
  connectorLine: {
    width: 2,
    flex: 1,
    minHeight: 24,
    backgroundColor: '#E2E8F0',
    marginVertical: 4,
  },
  connectorDone: {
    backgroundColor: '#047A36',
  },
  flowBody: {
    flex: 1,
    paddingLeft: 12,
    paddingBottom: 20,
  },
  flowTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  flowTitle: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 14,
    color: '#0F172A',
    flex: 1,
  },
  flowTitleMuted: {
    color: '#64748B',
  },
  flowTime: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#64748B',
  },
  flowSub: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 3,
    lineHeight: 18,
  },
  itemsBox: {
    marginTop: 10,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  itemLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 5,
    gap: 8,
  },
  itemLineBorder: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  itemName: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: '#334155',
    flex: 1,
  },
  itemPrice: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12.5,
    color: '#0F172A',
  },
  itemTotalLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    marginTop: 4,
    paddingTop: 7,
  },
  itemTotalLabel: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#475569',
  },
  itemTotalVal: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13,
    color: '#0F172A',
  },
  scooterTrackBox: {
    marginTop: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  trackWrap: {
    height: 28,
    justifyContent: 'center',
    position: 'relative',
  },
  trackBg: {
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  trackFill: {
    height: 4,
    borderRadius: 2,
    backgroundColor: '#047A36',
  },
  scooterBadge: {
    position: 'absolute',
    left: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#047A36',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  distanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  distanceText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: '#334155',
  },
  callChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  callChipText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 11.5,
    color: '#047A36',
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  otpCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  otpIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpTitle: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 13.5,
    color: '#0F172A',
  },
  otpSub: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  otpBadge: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  otpDigits: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 15,
    color: '#047A36',
    letterSpacing: 2,
    lineHeight: 19,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  actionsCard: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryActionBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryActionText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 13.5,
    color: '#0F172A',
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  primaryActionBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#047A36',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryActionText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 13.5,
    color: '#FFFFFF',
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
});
