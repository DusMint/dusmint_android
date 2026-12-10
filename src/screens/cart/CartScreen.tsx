import React, { useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  StatusBar,
  Alert,
  Animated,
  Share,
  Linking,
  Modal,
  TouchableOpacity,
  AppState,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/types';
import { useCartStore } from '../../state/useCartStore';
import { useOrderStore } from '../../state/useOrderStore';
import { useWishlistStore } from '../../state/useWishlistStore';
import { useLocationStore } from '../../state/useLocationStore';
import {
  calculateDistanceKm,
  getCurrentGPSPosition,
} from '../../services/locationService';
import { subscribeVendorInventory } from '../../services/realtimeInventory';
import { dusmintApi } from '@dusmint/api-client';
import { getDistrictFromPincode } from '../../services/pincodeLookup';
import { SavedAddressItem } from '../location/data/locationData';
import { isUpiAppInstalled, launchUpiApp } from '../../utils/UpiLauncher';

// Data & Widgets
import {
  calculateBill,
  ReceiverDetails,
} from './data/cartData';
import { CartAppBar } from './widgets/CartAppBar';
import { CartItemsCard } from './widgets/CartItemsCard';
import { OrderForSomeoneCard } from './widgets/OrderForSomeoneCard';
import { BillDetailsCard } from './widgets/BillDetailsCard';
import { FreeDeliveryCouponsCard } from './widgets/FreeDeliveryCouponsCard';
import { DeliveryPartnerTipCard } from './widgets/DeliveryPartnerTipCard';
import { CartBottomBar } from './widgets/CartBottomBar';
import { EmptyCartView } from './widgets/EmptyCartView';

type Props = NativeStackScreenProps<RootStackParamList, 'Cart'>;

export const CartScreen: React.FC<Props> = ({ navigation, route }) => {
  const scrollRef = useRef<ScrollView>(null);

  // Cart Store
  const items = useCartStore((s) => s.items);
  const currentVendorId = useCartStore((s) => s.currentVendorId);
  const currentVendorName = useCartStore((s) => s.currentVendorName);
  const totalPaise = useCartStore((s) => s.getTotalPaise());
  const incrementItem = useCartStore((s) => s.incrementItem);
  const decrementItem = useCartStore((s) => s.decrementItem);
  const removeItem = useCartStore((s) => s.removeItem);
  const clearCart = useCartStore((s) => s.clearCart);
  const appliedCoupon = useCartStore((s) => s.appliedCoupon);
  const couponDiscountPaise = useCartStore((s) => s.getCouponDiscountPaise());
  const cartInventoryAlerts = useCartStore((s) => s.cartInventoryAlerts);
  const syncInventoryChange = useCartStore((s) => s.syncInventoryChange);
  const dismissInventoryAlert = useCartStore((s) => s.dismissInventoryAlert);

  // Location Store
  const savedAddresses = useLocationStore((s) => s.savedAddresses);
  const setSavedAddresses = useLocationStore((s) => s.setSavedAddresses);
  const activeSavedAddress = savedAddresses.find((a) => a.isSelected) || savedAddresses[0] || null;

  // Cart Local States
  const receiver = useCartStore((s) => s.selectedReceiver);
  const outOfRangeNotice = useCartStore((s) => s.outOfRangeNotice);
  const clearOutOfRangeNotice = useCartStore((s) => s.clearOutOfRangeNotice);
  const validateCartForLocation = useCartStore((s) => s.validateCartForLocation);
  const [paymentErrorDialog, setPaymentErrorDialog] = useState<{
    title: string;
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);
  const [orderSuccessModal, setOrderSuccessModal] = useState<{
    orderId: string;
    orderCode: string;
    items: { id: string; name: string; price: number; quantity: number; quantityLabel?: string; imageUrl?: string }[];
    totalRupees: number;
    deliveryAddress: string;
    paymentModeTitle: string;
    storeName: string;
    vendorId: string;
  } | null>(null);
  const pendingUpiOrderRef = useRef<typeof orderSuccessModal>(null);
  const [liveGpsCoords, setLiveGpsCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);

  const storedUserLat = useLocationStore((s) => s.userLatitude);
  const storedUserLng = useLocationStore((s) => s.userLongitude);
  const userLat = liveGpsCoords?.latitude ?? storedUserLat ?? activeSavedAddress?.latitude;
  const userLng = liveGpsCoords?.longitude ?? storedUserLng ?? activeSavedAddress?.longitude;

  const receiverDistanceKm = (() => {
    if (
      receiver &&
      typeof receiver.latitude === 'number' &&
      typeof receiver.longitude === 'number' &&
      typeof userLat === 'number' &&
      typeof userLng === 'number'
    ) {
      return calculateDistanceKm(userLat, userLng, receiver.latitude, receiver.longitude);
    }
    if (
      liveGpsCoords &&
      activeSavedAddress &&
      typeof activeSavedAddress.latitude === 'number' &&
      typeof activeSavedAddress.longitude === 'number'
    ) {
      const dist = calculateDistanceKm(
        liveGpsCoords.latitude,
        liveGpsCoords.longitude,
        activeSavedAddress.latitude,
        activeSavedAddress.longitude
      );
      return dist > 0.6 ? dist : null;
    }
    return null;
  })();
  const setReceiver = useCartStore((s) => s.setSelectedReceiver);
  const savedReceivers = useCartStore((s) => s.savedReceivers);
  const setSavedReceivers = useCartStore((s) => s.setSavedReceivers);
  const upsertSavedReceiver = useCartStore((s) => s.upsertSavedReceiver);

  React.useEffect(() => {
    const incoming = (route?.params as any)?.selectedReceiver as ReceiverDetails | undefined;
    if (incoming) {
      upsertSavedReceiver(incoming);
    }
  }, [(route?.params as any)?.selectedReceiver, upsertSavedReceiver]);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  // Sync saved addresses & fresh live GPS on screen focus
  useFocusEffect(
    useCallback(() => {
      getCurrentGPSPosition()
        .then((pos) => {
          if (pos) setLiveGpsCoords(pos);
        })
        .catch(() => {});

      dusmintApi
        .getSavedAddresses()
        .then((backendAddrs) => {
          if (backendAddrs && backendAddrs.length > 0) {
            const activeId = useLocationStore.getState().currentAddress?.id;
            const mapped: SavedAddressItem[] = backendAddrs.map((a, idx) => ({
              id: a.id,
              label: (a.label ? a.label.charAt(0).toUpperCase() + a.label.slice(1) : 'Home') as any,
              name: a.label ? a.label.charAt(0).toUpperCase() + a.label.slice(1) : 'Home',
              houseNo: a.houseNo || '',
              streetArea: a.streetArea || a.landmark || '',
              landmark: a.landmark,
              pincode: a.pincode || '',
              distanceKm: '0.2 km',
              latitude: a.latitude || 22.7533,
              longitude: a.longitude || 75.8937,
              isSelected: activeId ? a.id === activeId : (a.isDefault || idx === 0),
              isDefault: a.isDefault || false,
            }));
            const existing = useLocationStore.getState().savedAddresses;
            const merged = [...mapped];
            for (const loc of existing) {
              if (!merged.some((m) => m.id === loc.id || (m.houseNo === loc.houseNo && m.streetArea === loc.streetArea))) {
                merged.push(loc);
              }
            }
            setSavedAddresses(merged);
          }
        })
        .catch(() => {});
      dusmintApi
        .getAllVendors()
        .then((vendors) => {
          const map: Record<string, { name: string; district?: string }> = {};
          for (const v of vendors) {
            const rawAddr = (v as any).address || v.addressText || '';
            const ignored = new Set(['india', 'delhi', 'new delhi', 'west bengal', 'kolkata', 'mumbai', 'maharashtra']);
            const addrParts = rawAddr
              .split(',')
              .map((p: string) => p.trim())
              .filter((p: string) => p && !ignored.has(p.toLowerCase()) && !/^\d{6}$/.test(p));
            const district =
              addrParts.length >= 1
                ? addrParts[addrParts.length - 1]
                : (v as any).city || undefined;
            map[v.id] = { name: v.shopName, district };
          }
          setVendorInfoMap(map);
          const locStore = useLocationStore.getState();
          const curReceiver = useCartStore.getState().selectedReceiver;
          const destLat = curReceiver?.latitude ?? locStore.userLatitude;
          const destLng = curReceiver?.longitude ?? locStore.userLongitude;
          validateCartForLocation(destLat, destLng, vendors).catch(() => {});
        })
        .catch(() => {});

      dusmintApi
        .getSavedReceivers()
        .then((rows) => {
          if (rows && rows.length > 0) {
            setSavedReceivers(
              rows.map((r: any) => ({
                name: r.name,
                phone: r.phone,
                houseNo: r.house_no ?? r.houseNo,
                floorNo: r.floor_no ?? r.floorNo,
                buildingStreet: r.building_street ?? r.buildingStreet,
                areaLocality: r.area_locality ?? r.areaLocality,
                latitude: r.lat ?? r.latitude,
                longitude: r.lng ?? r.longitude,
              }))
            );
          }
        })
        .catch(() => {});
    }, [setSavedAddresses])
  );

  const [tipPaise, setTipPaise] = useState(0);
  const [vendorInfoMap, setVendorInfoMap] = useState<Record<string, { name: string; district?: string }>>({});
  const billGlowAnim = useRef(new Animated.Value(0)).current;
  const billCardY = useRef(0);
  const tipCardY = useRef(0);

  // Calculate dynamic bill
  const bill = calculateBill(totalPaise, tipPaise, couponDiscountPaise);
  const hasOutOfStock = items.some((i) => i.item.isInStock === false);
  const activeCartAlerts = Object.values(cartInventoryAlerts);

  // Realtime inventory sync while CartScreen is focused (Option A + B)
  useFocusEffect(
    useCallback(() => {
      if (!currentVendorId) return undefined;
      return subscribeVendorInventory(currentVendorId, (evt) => {
        syncInventoryChange(evt.vendorId, evt.action, evt.item as Record<string, unknown>);
      });
    }, [currentVendorId, syncInventoryChange])
  );

  React.useEffect(() => {
    const sub = AppState.addEventListener('change', async (nextState) => {
      if (nextState !== 'active' || !pendingUpiOrderRef.current) return;
      const pending = pendingUpiOrderRef.current;
      pendingUpiOrderRef.current = null;
      try {
        const statusRes = await dusmintApi.checkOrderPaymentStatus(pending.orderId);
        if (statusRes?.paid) {
          useOrderStore.getState().addOrder({
            id: pending.orderId,
            orderCode: pending.orderCode,
            status: 'confirmed',
            slotName: 'Instant 9 Mins',
            createdAt: new Date().toISOString(),
            items: pending.items,
            itemCount: pending.items.reduce((acc, i) => acc + i.quantity, 0),
            totalRupees: pending.totalRupees,
            deliveryFeeRupees: Math.round(bill.deliveryFeePaise / 100),
            deliveryOtp: '4291',
            deliveryAddress: pending.deliveryAddress,
            paymentModeTitle: pending.paymentModeTitle,
            storeName: pending.storeName,
            vendorId: pending.vendorId,
          });
          clearCart();
          setOrderSuccessModal(pending);
          return;
        }
      } catch {
        // Payment not verified yet
      }

      setPaymentErrorDialog({
        title: 'Payment Not Completed',
        message: 'We could not confirm your UPI payment yet. Please try again or switch to Cash on Delivery.',
        actionLabel: 'Switch Payment',
        onAction: () => {
          setPaymentErrorDialog(null);
          navigation.navigate('PaymentMethods', {
            totalRupees: Math.round(bill.grandTotalPaise / 100),
          });
        },
      });
    });
    return () => sub.remove();
  }, [bill.deliveryFeePaise, bill.grandTotalPaise, clearCart, navigation]);

  const handleClearCart = () => {
    Alert.alert(
      'Clear Cart',
      'Are you sure you want to remove all items from your cart?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: () => clearCart(),
        },
      ]
    );
  };

  const handleMoveToWishlist = (id: string, name: string) => {
    const found = items.find((ci) => ci.item.id === id);
    if (found) {
      useWishlistStore.getState().addItem(found.item);
    }
    removeItem(id);
    Alert.alert('Saved to Wishlist', `${name} has been moved to your wishlist.`, [
      { text: 'OK', style: 'cancel' },
      { text: 'View Wishlist', onPress: () => navigation.navigate('Wishlist') },
    ]);
  };

  const handleAddMoreItems = () => {
    navigation.navigate('MainTabs', { screen: 'HomeTab' });
  };

  const handleStartShopping = () => {
    navigation.navigate('MainTabs', { screen: 'HomeTab' });
  };

  const handleScrollToBill = () => {
    scrollRef.current?.scrollTo({
      y: Math.max(0, billCardY.current - 16),
      animated: true,
    });
    billGlowAnim.setValue(0);
    Animated.sequence([
      Animated.timing(billGlowAnim, {
        toValue: 1,
        duration: 400,
        useNativeDriver: false,
      }),
      Animated.timing(billGlowAnim, {
        toValue: 0,
        duration: 900,
        useNativeDriver: false,
      }),
    ]).start();
  };

  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<{
    id: string;
    label: string;
    mode: string;
    upiScheme?: string;
    packageName?: string;
  } | null>(null);

  React.useEffect(() => {
    let active = true;
    const detectDefaultUpi = async () => {
      const candidates = [
        { id: 'gpay', label: 'Google Pay UPI', mode: 'upi', upiScheme: 'tez://upi/pay', packageName: 'com.google.android.apps.nbu.paisa.user' },
        { id: 'phonepe', label: 'PhonePe UPI', mode: 'upi', upiScheme: 'phonepe://pay', packageName: 'com.phonepe.app' },
        { id: 'paytm', label: 'Paytm UPI', mode: 'upi', upiScheme: 'paytmmp://pay', packageName: 'net.one97.paytm' },
        { id: 'supermoney', label: 'Super.money UPI', mode: 'upi', upiScheme: 'upi://pay', packageName: 'money.super.payments' },
        { id: 'amazonpay', label: 'Amazon Pay UPI', mode: 'upi', upiScheme: 'amazonpay://pay', packageName: 'in.amazon.mShop.android.shopping' },
      ];
      for (const c of candidates) {
        const ok = await isUpiAppInstalled(c.packageName, c.upiScheme);
        if (ok && active) {
          setSelectedPaymentMethod((prev) => prev || c);
          return;
        }
      }
    };
    detectDefaultUpi();
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    const incomingMethod = (route?.params as any)?.selectedPaymentMethod;
    if (incomingMethod) {
      setSelectedPaymentMethod(incomingMethod);
    }
  }, [(route?.params as any)?.selectedPaymentMethod]);

  const handleShareCart = async () => {
    const lines = items.map(
      (i) => `• ${i.item.nameEn} x${i.quantity} (₹${Math.round((i.item.pricePaise * i.quantity) / 100)})`
    );
    const totalRs = Math.round(bill.grandTotalPaise / 100);
    await Share.share({
      message: `My DusMint Cart (₹${totalRs}):\n${lines.join('\n')}`,
    }).catch(() => {});
  };

  const handleProceedToPay = async () => {
    const locState = useLocationStore.getState();
    const hasStreetAddress = Boolean(
      (activeSavedAddress?.houseNo || locState.currentAddress?.houseNo || '').trim() ||
        (activeSavedAddress?.streetArea || locState.currentAddress?.streetArea || '').trim()
    );
    if (!hasStreetAddress) {
      Alert.alert(
        'Street Address Required',
        'Please add your house/flat number and street address for your current GPS location before placing the order.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Add Address',
            onPress: () =>
              navigation.navigate('SelectLocation', {
                returnSelected: true,
              }),
          },
        ]
      );
      return;
    }

    if (!selectedPaymentMethod) {
      navigation.navigate('PaymentMethods', {
        totalRupees: Math.round(bill.grandTotalPaise / 100),
      });
      return;
    }
    setIsProcessing(true);
    try {
      const res = await dusmintApi.createOrder({
        clusterId: (activeSavedAddress as any)?.clusterId || '30ed6f87-45ec-484c-9a49-d70166473aa2',
        deliverySlotId: 'asap',
        addressId: activeSavedAddress?.id || '',
        substitutionPreference: 'remove_if_unavailable',
        items: items.map((i) => ({
          itemId: i.item.id,
          vendorId: i.item.vendorId,
          quantity: i.quantity,
        })),
        paymentMode: selectedPaymentMethod.mode as any,
        tipAmount: Math.round(tipPaise / 100),
        distanceKm: receiverDistanceKm ?? 2.5,
        receiverDetails: receiver || null,
        couponCode: couponDiscountPaise > 0 ? appliedCoupon?.code : null,
      });

      const orderPayloadSnapshot = {
        orderId: res.orderId,
        orderCode: res.orderCode,
        items: items.map((i) => ({
          id: i.item.id,
          name: i.item.nameEn,
          price: Math.round(i.item.pricePaise / 100),
          quantity: i.quantity,
          quantityLabel: i.item.unit,
          imageUrl: i.item.photoUrl,
        })),
        totalRupees: Math.round(bill.grandTotalPaise / 100),
        deliveryAddress:
          (receiver
            ? [receiver.houseNo, receiver.buildingStreet, receiver.areaLocality].filter(Boolean).join(', ')
            : [activeSavedAddress?.houseNo, activeSavedAddress?.streetArea, activeSavedAddress?.landmark]
                .filter(Boolean)
                .join(', ')) || 'Saved Delivery Address',
        paymentModeTitle: selectedPaymentMethod.label,
        storeName: currentVendorName || items[0]?.item.vendorName || 'Local Store',
        vendorId: items[0]?.item.vendorId || '',
      };

      if (selectedPaymentMethod.mode === 'upi') {
        const amountRs = (bill.grandTotalPaise / 100).toFixed(2);
        const rawIntent =
          res?.upiIntentUrl ||
          `upi://pay?pa=${encodeURIComponent('anga9763826.rzp@rxairtel')}&pn=${encodeURIComponent('RIKSHO')}&am=${amountRs}&cu=INR&tn=${encodeURIComponent('DusMint Order')}`;

        pendingUpiOrderRef.current = orderPayloadSnapshot;
        try {
          await launchUpiApp(
            rawIntent,
            selectedPaymentMethod.packageName,
            selectedPaymentMethod.upiScheme
          );
        } catch {
          pendingUpiOrderRef.current = null;
          setPaymentErrorDialog({
            title: `${selectedPaymentMethod.label} Couldn't Open`,
            message: `Make sure ${selectedPaymentMethod.label} is logged in with an active UPI bank account, or choose another payment method like Cash on Delivery.`,
            actionLabel: 'Choose Payment Method',
            onAction: () => {
              setPaymentErrorDialog(null);
              navigation.navigate('PaymentMethods', {
                totalRupees: Math.round(bill.grandTotalPaise / 100),
              });
            },
          });
        }
      } else if (selectedPaymentMethod.mode === 'upi_on_delivery') {
        useOrderStore.getState().addOrder({
          id: orderPayloadSnapshot.orderId,
          orderCode: orderPayloadSnapshot.orderCode,
          status: 'confirmed',
          slotName: 'Instant 9 Mins',
          createdAt: new Date().toISOString(),
          items: orderPayloadSnapshot.items,
          itemCount: orderPayloadSnapshot.items.reduce((acc, i) => acc + i.quantity, 0),
          totalRupees: orderPayloadSnapshot.totalRupees,
          deliveryFeeRupees: Math.round(bill.deliveryFeePaise / 100),
          deliveryOtp: '4291',
          deliveryAddress: orderPayloadSnapshot.deliveryAddress,
          paymentModeTitle: orderPayloadSnapshot.paymentModeTitle,
          storeName: orderPayloadSnapshot.storeName,
          vendorId: orderPayloadSnapshot.vendorId,
        });
        clearCart();
        setOrderSuccessModal(orderPayloadSnapshot);
      }
    } catch (err: any) {
      const serverMsg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        'Could not place order. Please try again.';
      const isDistanceError = /10\s*km|delivery limit|outside/i.test(String(serverMsg));
      setPaymentErrorDialog({
        title: isDistanceError ? 'Outside Delivery Area' : 'Order Could Not Be Placed',
        message: serverMsg,
        ...(isDistanceError
          ? {
              actionLabel: 'Change Address',
              onAction: () => {
                setPaymentErrorDialog(null);
                navigation.navigate('SelectLocation');
              },
            }
          : {}),
      });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" translucent={true} />

      {/* 1. Pinned App Bar with 'Your Cart' */}
      <CartAppBar
        onBackPress={() => navigation.goBack()}
        onClearCart={items.length > 0 ? handleClearCart : undefined}
        onSharePress={items.length > 0 ? handleShareCart : undefined}
        showTrustBanner={items.length > 0}
      />

      {items.length === 0 ? (
        <EmptyCartView onStartShopping={handleStartShopping} />
      ) : (
        <>
          

          {/* 3. Scrollable Cart Content */}
          <ScrollView
            ref={scrollRef}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {activeCartAlerts.length > 0 && (
              <View style={styles.liveInventoryBanner}>
                <Ionicons name="alert-circle-outline" size={18} color="#B45309" />
                <View style={styles.liveInventoryTextWrap}>
                  {activeCartAlerts.slice(0, 3).map((alert) => (
                    <Text key={alert.itemId} style={styles.liveInventoryText}>
                      {alert.message}
                    </Text>
                  ))}
                </View>
                <TouchableOpacity
                  onPress={() => dismissInventoryAlert()}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="close" size={17} color="#92400E" />
                </TouchableOpacity>
              </View>
            )}

            {/* Cart Items Card */}
            <CartItemsCard
              items={items}
              vendorName={currentVendorName || items[0]?.item.vendorName}
              vendorInfoMap={vendorInfoMap}
              onIncrement={incrementItem}
              onDecrement={decrementItem}
              onMoveToWishlist={handleMoveToWishlist}
              onAddMoreItems={handleAddMoreItems}
            />

            {/* Free Delivery Progress + See All Coupons */}
            <FreeDeliveryCouponsCard
              itemTotalPaise={bill.itemTotalPaise}
              freeDeliveryThresholdPaise={bill.freeDeliveryThresholdPaise}
              appliedCouponCode={couponDiscountPaise > 0 ? appliedCoupon?.code : null}
              couponDiscountPaise={couponDiscountPaise}
              onPressSeeAllCoupons={() => navigation.navigate('Coupons')}
              onPressAddMore={handleAddMoreItems}
            />

            {/* Transparent Bill Details Card with soft green glow */}
            <Animated.View
              onLayout={(e) => {
                billCardY.current = e.nativeEvent.layout.y;
              }}
              style={{
                borderRadius: 18,
                paddingBottom: 12,
                shadowColor: '#22C55E',
                shadowOffset: { width: 0, height: 0 },
                shadowRadius: 14,
                shadowOpacity: billGlowAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, 0.35],
                }),
                backgroundColor: billGlowAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['transparent', '#F0FDF4'],
                }),
              }}
            >
              <BillDetailsCard
                bill={bill}
                onAddTipPress={() => {
                  scrollRef.current?.scrollTo({
                    y: Math.max(0, tipCardY.current - 16),
                    animated: true,
                  });
                }}
              />
            </Animated.View>

            {/* Delivery Partner Tip */}
            <View
              onLayout={(e) => {
                tipCardY.current = e.nativeEvent.layout.y;
              }}
            >
              <DeliveryPartnerTipCard
                selectedTipPaise={tipPaise}
                onSelectTip={setTipPaise}
              />
            </View>

            {/* Receiver Details */}
            <OrderForSomeoneCard
              receiver={receiver}
              savedReceivers={savedReceivers}
              onSaveReceiver={(newRec) => {
                setReceiver(newRec);
              }}
              onAddNewReceiver={() => navigation.navigate('ReceiverLocation')}
              onEditReceiver={(item) =>
                navigation.navigate('ReceiverLocation', { initialReceiver: item })
              }
            />

            {/* Cancellation Policy */}
            <View style={styles.policyCard}>
              <Text style={styles.policyTitle}>Cancellation Policy</Text>
              <Text style={styles.policyText}>
                Orders cannot be cancelled once packed or out for delivery.
                If you need to cancel before packing, please contact support immediately.
                Refunds for eligible cancellations are processed within 3–5 business days.
              </Text>
            </View>

            {/* Picked with Love Banner */}
            <View style={styles.pickedBannerWrap}>
              <Image
                source={require('../../../assets/images/picked_with_love_banner.png')}
                style={styles.pickedBannerImg}
                resizeMode="cover"
              />
            </View>

            {/* Bottom Padding for Pinned Bar */}
            <View style={{ height: activeSavedAddress ? 40 : 24 }} />
          </ScrollView>

          {/* 4. Pinned Bottom Bar */}
          <CartBottomBar
            grandTotalPaise={bill.grandTotalPaise}
            hasOutOfStock={hasOutOfStock}
            isLoading={isProcessing}
            receiverDistanceKm={receiverDistanceKm}
            selectedPaymentLabel={selectedPaymentMethod?.label || null}
            selectedPaymentId={selectedPaymentMethod?.id || null}
            onSelectPaymentMethod={() =>
              navigation.navigate('PaymentMethods', {
                totalRupees: Math.round(bill.grandTotalPaise / 100),
                selectedPaymentId: selectedPaymentMethod?.id,
              })
            }
            savedAddress={
              receiver
                ? {
                    ...(activeSavedAddress || {
                      id: 'receiver-addr',
                      userId: '',
                      pincode: '',
                      latitude: receiver.latitude || 0,
                      longitude: receiver.longitude || 0,
                      isDefault: false,
                    }),
                    label: receiver.name as any,
                    houseNo: [
                      receiver.houseNo,
                      receiver.floorNo,
                      receiver.buildingStreet,
                    ]
                      .filter(Boolean)
                      .join(', '),
                    streetArea: receiver.areaLocality || '',
                  }
                : activeSavedAddress
            }
            onChangeAddress={() => navigation.navigate('SelectLocation')}
            onAddAddress={() => navigation.navigate('ConfirmLocationMap')}
            onViewDetailedBill={handleScrollToBill}
            onProceedToPay={handleProceedToPay}
          />
        </>
      )}

      {/* Sleek Modal when Cart is cleared due to > 10 km location switch */}
      <Modal
        visible={Boolean(outOfRangeNotice)}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={clearOutOfRangeNotice}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={[styles.modalIconCircle, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}>
              <Ionicons name="location-outline" size={26} color="#D97706" />
            </View>
            <Text style={styles.modalTitle}>Shop Too Far</Text>
            <Text style={styles.modalMessage}>{outOfRangeNotice}</Text>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalPrimaryBtn}
                onPress={() => {
                  clearOutOfRangeNotice();
                  navigation.navigate('MainTabs', { screen: 'HomeTab' });
                }}
                activeOpacity={0.85}
              >
                <Text style={styles.modalPrimaryText}>Browse Nearby Stores</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Branded Payment / Order Error Modal */}
      <Modal
        visible={Boolean(paymentErrorDialog)}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setPaymentErrorDialog(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalIconCircle}>
              <Ionicons name="alert-circle-outline" size={28} color="#DC2626" />
            </View>
            <Text style={styles.modalTitle}>{paymentErrorDialog?.title}</Text>
            <Text style={styles.modalMessage}>{paymentErrorDialog?.message}</Text>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalSecondaryBtn}
                onPress={() => setPaymentErrorDialog(null)}
                activeOpacity={0.8}
              >
                <Text style={styles.modalSecondaryText}>
                  {paymentErrorDialog?.actionLabel ? 'Cancel' : 'Got it'}
                </Text>
              </TouchableOpacity>
              {paymentErrorDialog?.actionLabel && paymentErrorDialog?.onAction ? (
                <TouchableOpacity
                  style={styles.modalPrimaryBtn}
                  onPress={paymentErrorDialog.onAction}
                  activeOpacity={0.85}
                >
                  <Text style={styles.modalPrimaryText}>{paymentErrorDialog.actionLabel}</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        </View>
      </Modal>
      {/* Congratulatory Order Placed Modal (Cash on Delivery / Verified Payment) */}
      <Modal
        visible={Boolean(orderSuccessModal)}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {}}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View
              style={[
                styles.modalIconCircle,
                { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
              ]}
            >
              <Ionicons name="checkmark-circle" size={32} color="#047A36" />
            </View>
            <Text style={styles.modalTitle}>Congratulations!</Text>
            <Text style={[styles.modalMessage, { marginBottom: 10 }]}>
              Your order has been placed
            </Text>
            {orderSuccessModal?.orderCode ? (
              <View
                style={{
                  backgroundColor: '#F8FAFC',
                  borderWidth: 1,
                  borderColor: '#E2E8F0',
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  marginBottom: 20,
                }}
              >
                <Text
                  style={{
                    fontFamily: 'PlusJakartaSans-SemiBold',
                    fontSize: 12.5,
                    color: '#0F172A',
                  }}
                >
                  Order #{orderSuccessModal.orderCode}
                </Text>
              </View>
            ) : null}
            <View style={{ width: '100%', gap: 10 }}>
              <TouchableOpacity
                style={[styles.modalPrimaryBtn, { flex: 0, width: '100%' }]}
                onPress={() => {
                  const target = orderSuccessModal;
                  setOrderSuccessModal(null);
                  if (target) {
                    navigation.replace('OrderTracking', {
                      orderId: target.orderId,
                      orderCode: target.orderCode,
                      status: 'placed',
                      items: target.items,
                      totalRupees: target.totalRupees,
                      deliveryAddress: target.deliveryAddress,
                      paymentModeTitle: target.paymentModeTitle,
                      storeName: target.storeName,
                      vendorId: target.vendorId,
                    });
                  }
                }}
                activeOpacity={0.85}
              >
                <Text style={styles.modalPrimaryText}>Track Order</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSecondaryBtn, { flex: 0, width: '100%' }]}
                onPress={() => {
                  setOrderSuccessModal(null);
                  navigation.navigate('MainTabs', { screen: 'HomeTab' });
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.modalSecondaryText}>Back to Home</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  trustBanner: {
    backgroundColor: '#047A36',
    paddingVertical: 10,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 4,
    elevation: 2,
    shadowColor: '#047A36',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  trustBannerText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12.5,
    color: '#FFFFFF',
    letterSpacing: 0.1,
  },
  scrollContent: {
    paddingTop: 8,
    paddingBottom: 180,
  },
  liveInventoryBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginHorizontal: 12,
    marginTop: 8,
    gap: 8,
  },
  liveInventoryTextWrap: {
    flex: 1,
    gap: 2,
  },
  liveInventoryText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: '#92400E',
    lineHeight: 17,
  },
  policyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginHorizontal: 12,
    marginTop: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 2,
  },
  policyTitle: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 14,
    color: '#0F172A',
    marginBottom: 6,
  },
  policyText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: '#64748B',
    lineHeight: 19,
  },
  pickedBannerWrap: {
    marginHorizontal: 14,
    marginTop: 14,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#FAFAFA',
  },
  pickedBannerImg: {
    width: '100%',
    height: 170,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
    elevation: 14,
  },
  modalIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FEF2F2',
    borderWidth: 1.5,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 18,
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 8,
  },
  modalMessage: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 13.5,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  modalSecondaryBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSecondaryText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 14,
    color: '#334155',
  },
  modalPrimaryBtn: {
    flex: 1.4,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#047A36',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  modalPrimaryText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 14,
    color: '#FFFFFF',
  },
});
