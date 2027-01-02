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
  Easing,
  Share,
  Modal,
  TouchableOpacity,
  AppState,
  BackHandler,
  DeviceEventEmitter,
  Linking,
  NativeModules,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import RazorpayCheckout from 'react-native-razorpay';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/types';
import { useCartStore } from '../../state/useCartStore';
import { useOrderStore } from '../../state/useOrderStore';
import { useWishlistStore } from '../../state/useWishlistStore';
import { useLocationStore } from '../../state/useLocationStore';
import { useAuthStore } from '../../state/useAuthStore';
import {
  calculateDistanceKm,
  getCurrentGPSPosition,
  checkNotificationPermission,
  promptEnableNotifications,
} from '../../services/locationService';
import { subscribeVendorInventory } from '../../services/realtimeInventory';
import { dusmintApi } from '@dusmint/api-client';
import { getDistrictFromPincode } from '../../services/pincodeLookup';
import { SavedAddressItem } from '../location/data/locationData';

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
import { CartBottomBar } from './widgets/CartBottomBar';
import { EmptyCartView } from './widgets/EmptyCartView';

type Props = NativeStackScreenProps<RootStackParamList, 'Cart'>;

export const CartScreen: React.FC<Props> = ({ navigation, route }) => {
  const scrollRef = useRef<ScrollView>(null);
  const insets = useSafeAreaInsets();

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
  const removeCoupon = useCartStore((s) => s.removeCoupon);
  const cartInventoryAlerts = useCartStore((s) => s.cartInventoryAlerts);
  const syncInventoryChange = useCartStore((s) => s.syncInventoryChange);
  const dismissInventoryAlert = useCartStore((s) => s.dismissInventoryAlert);

  // Location Store
  const savedAddresses = useLocationStore((s) => s.savedAddresses);
  const setSavedAddresses = useLocationStore((s) => s.setSavedAddresses);
  const currentCluster = useLocationStore((s) => s.currentCluster);
  const activeSavedAddress = savedAddresses.find((a) => a.isSelected) || savedAddresses[0] || null;
  const authUser = useAuthStore((s) => s.user);

  // Cart Local States
  const receiver = useCartStore((s) => s.selectedReceiver);
  const substitutionPreference = useCartStore((s) => s.substitutionPreference);
  const validateCartForLocation = useCartStore((s) => s.validateCartForLocation);
  const [hasNotificationPermission, setHasNotificationPermission] = useState<boolean>(true);
  const [paymentErrorDialog, setPaymentErrorDialog] = useState<{
    title: string;
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);
  const [orderSuccessModal, setOrderSuccessModal] = useState<{
    orderId: string;
    orderCode: string;
    status?: string;
    deliveryOtp?: string;
    items: { id: string; name: string; price: number; quantity: number; quantityLabel?: string; imageUrl?: string }[];
    totalRupees: number;
    deliveryAddress: string;
    paymentModeTitle: string;
    storeName: string;
    vendorId: string;
  } | null>(null);
  const pendingUpiOrderRef = useRef<typeof orderSuccessModal>(null);
  const appLeftForegroundRef = useRef(false);
  const paymentStartTimeRef = useRef(0);
  const isPollingRef = useRef(false);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasCompletedPaymentRef = useRef(false);
  const isVerifyingPaymentRef = useRef(false);
  const pollWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const billRef = useRef({ deliveryFeePaise: 0, grandTotalPaise: 0 });

  // Floating Bottom Toast + Running Descending Progress Bar (DusMint Green Aesthetics)
  const [toast, setToast] = useState<{
    title: string;
    subtitle: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);
  const toastSlideAnim = useRef(new Animated.Value(100)).current;
  const toastOpacityAnim = useRef(new Animated.Value(0)).current;
  const progressAnim = useRef(new Animated.Value(1)).current;
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismissToast = useCallback(() => {
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
      toastTimeoutRef.current = null;
    }
    Animated.parallel([
      Animated.timing(toastSlideAnim, {
        toValue: 100,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(toastOpacityAnim, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => setToast(null));
  }, [toastSlideAnim, toastOpacityAnim]);

  const showPaymentToast = useCallback(
    (title: string, subtitle: string, actionLabel?: string, onAction?: () => void) => {
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
      const durationMs = 3500;
      setToast({ title, subtitle, actionLabel, onAction });
      progressAnim.setValue(1);
      toastSlideAnim.setValue(100);
      toastOpacityAnim.setValue(0);

      Animated.parallel([
        Animated.timing(toastSlideAnim, {
          toValue: 0,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(toastOpacityAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();

      Animated.timing(progressAnim, {
        toValue: 0,
        duration: durationMs,
        easing: Easing.linear,
        useNativeDriver: false,
      }).start();

      toastTimeoutRef.current = setTimeout(() => {
        dismissToast();
      }, durationMs);
    },
    [progressAnim, toastSlideAnim, toastOpacityAnim, dismissToast]
  );

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  const stopOrderPolling = useCallback(() => {
    isPollingRef.current = false;
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (pollWatchdogRef.current) {
      clearTimeout(pollWatchdogRef.current);
      pollWatchdogRef.current = null;
    }
  }, []);

  const finalizeSuccessOrder = useCallback(
    (snapshot: NonNullable<typeof orderSuccessModal>) => {
      try {
        NativeModules.UpiLauncher?.dismissCheckout?.();
      } catch {}
      if (hasCompletedPaymentRef.current) return;
      hasCompletedPaymentRef.current = true;
      isVerifyingPaymentRef.current = false;
      stopOrderPolling();
      pendingUpiOrderRef.current = null;
      appLeftForegroundRef.current = false;
      setIsProcessing(false);
      useOrderStore.getState().addOrder({
        id: snapshot.orderId,
        orderCode: snapshot.orderCode,
        status: (snapshot.status as any) || 'awaiting_vendors',
        slotName: 'Instant 9 Mins',
        createdAt: new Date().toISOString(),
        items: snapshot.items,
        itemCount: snapshot.items.reduce((acc, i) => acc + i.quantity, 0),
        totalRupees: snapshot.totalRupees,
        deliveryFeeRupees: Math.round(billRef.current.deliveryFeePaise / 100),
        deliveryOtp: snapshot.deliveryOtp,
        deliveryAddress: snapshot.deliveryAddress,
        paymentModeTitle: snapshot.paymentModeTitle,
        storeName: snapshot.storeName,
        vendorId: snapshot.vendorId,
      });
      clearCart();
      setOrderSuccessModal(snapshot);
    },
    [clearCart, stopOrderPolling]
  );

  const failAndUnlockOrder = useCallback(() => {
    try {
      NativeModules.UpiLauncher?.dismissCheckout?.();
    } catch {}
    stopOrderPolling();
    isVerifyingPaymentRef.current = false;
    pendingUpiOrderRef.current = null;
    appLeftForegroundRef.current = false;
    setIsProcessing(false);
    showPaymentToast(
      'Payment not confirmed yet',
      'If any amount was debited, it will auto-refund in 3–5 days',
      'Switch',
      () => {
        dismissToast();
        navigation.navigate('PaymentMethods', {
          totalRupees: Math.round(billRef.current.grandTotalPaise / 100),
          selectedPaymentId: 'upi',
        });
      }
    );
  }, [stopOrderPolling, showPaymentToast, dismissToast, navigation]);

  const pollingOrderIdRef = useRef<string | null>(null);

  const startOrderStatusPolling = useCallback(
    (snapshot: NonNullable<typeof orderSuccessModal>) => {
      if (isPollingRef.current && pollingOrderIdRef.current === snapshot.orderId) {
        return;
      }
      stopOrderPolling();
      pollingOrderIdRef.current = snapshot.orderId;
      isPollingRef.current = true;
      isVerifyingPaymentRef.current = true;
      setIsProcessing(true);
      let attempts = 0;
      const maxAttempts = 10; // ~20s polling window for slower UPI intent callbacks

      // Watchdog so spinner cannot hang indefinitely if bank/gateway stalls
      pollWatchdogRef.current = setTimeout(() => {
        if (!hasCompletedPaymentRef.current && isPollingRef.current) {
          pollingOrderIdRef.current = null;
          failAndUnlockOrder();
        }
      }, 22000);

      const runPoll = async () => {
        if (!isPollingRef.current || hasCompletedPaymentRef.current) return;
        attempts++;
        try {
          const statusRes = await dusmintApi.checkOrderPaymentStatus(snapshot.orderId);
          if (!isPollingRef.current || hasCompletedPaymentRef.current) return;
          if (statusRes?.paid) {
            pollingOrderIdRef.current = null;
            finalizeSuccessOrder(snapshot);
            return;
          }
        } catch {}

        if (attempts >= maxAttempts) {
          pollingOrderIdRef.current = null;
          failAndUnlockOrder();
          return;
        }

        if (isPollingRef.current) {
          pollTimerRef.current = setTimeout(runPoll, 2000);
        }
      };

      runPoll();
    },
    [stopOrderPolling, finalizeSuccessOrder, failAndUnlockOrder]
  );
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

  // Sync notification permission, saved addresses & fresh live GPS on screen focus + Settings resume
  useFocusEffect(
    useCallback(() => {
      checkNotificationPermission()
        .then((granted) => setHasNotificationPermission(granted))
        .catch(() => {});

      const appSub = AppState.addEventListener('change', (next) => {
        if (next === 'active') {
          checkNotificationPermission()
            .then((granted) => setHasNotificationPermission(granted))
            .catch(() => {});
        }
      });

      getCurrentGPSPosition()
        .then((pos) => {
          if (pos) setLiveGpsCoords(pos);
        })
        .catch(() => {});

      dusmintApi
        .getSavedAddresses()
        .then((backendAddrs) => {
          const customerAddrs = (Array.isArray(backendAddrs) ? backendAddrs : []).filter((a) => {
            if ((a.label || '').toLowerCase() === 'shop' || (a.label || '').toLowerCase() === 'receiver') return false;
            const combined = `${a.houseNo || ''} ${a.streetArea || ''} ${a.landmark || ''}`.toLowerCase();
            if (combined.includes('shanti heights') && combined.includes('vijay nagar')) return false;
            return true;
          });
          if (customerAddrs.length > 0) {
            const activeId = useLocationStore.getState().currentAddress?.id;
            const mapped: SavedAddressItem[] = customerAddrs.map((a, idx) => ({
              id: a.id,
              label: (a.label ? a.label.charAt(0).toUpperCase() + a.label.slice(1) : 'Home') as any,
              name: a.label ? a.label.charAt(0).toUpperCase() + a.label.slice(1) : 'Home',
              houseNo: a.houseNo || '',
              streetArea: a.streetArea || a.landmark || '',
              landmark: a.landmark,
              pincode: a.pincode || '',
              distanceKm: '0.2 km',
              latitude: a.latitude || 0,
              longitude: a.longitude || 0,
              isSelected: activeId ? a.id === activeId : (a.isDefault || idx === 0),
              isDefault: a.isDefault || false,
            }));
            setSavedAddresses(mapped);
          } else {
            setSavedAddresses([]);
            useLocationStore.setState({ currentAddress: null, hasManualAddressSelection: false });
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

      return () => {
        appSub.remove();
      };
    }, [setSavedAddresses])
  );

  const [tipPaise, setTipPaise] = useState(0);
  const [vendorInfoMap, setVendorInfoMap] = useState<Record<string, { name: string; district?: string }>>({});
  const billGlowAnim = useRef(new Animated.Value(0)).current;
  const billCardY = useRef(0);
  const tipCardY = useRef(0);

  // Calculate dynamic bill
  const bill = calculateBill(totalPaise, tipPaise, couponDiscountPaise);
  billRef.current = {
    deliveryFeePaise: bill.deliveryFeePaise,
    grandTotalPaise: bill.grandTotalPaise,
  };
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

  const handleBackNavigation = useCallback(() => {
    const isVerifying =
      isProcessing || isVerifyingPaymentRef.current || isPollingRef.current || Boolean(pendingUpiOrderRef.current);
    if (isVerifying) {
      showPaymentToast('Payment in progress', 'Please wait while we confirm your payment');
      return;
    }
    navigation.goBack();
  }, [isProcessing, navigation, showPaymentToast]);

  // Block Android hardware back while verifying payment
  React.useEffect(() => {
    const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
      const isVerifying =
        isProcessing || isVerifyingPaymentRef.current || isPollingRef.current || Boolean(pendingUpiOrderRef.current);
      if (isVerifying) {
        showPaymentToast('Payment in progress', 'Please wait while we confirm your payment');
        return true;
      }
      return false;
    });
    return () => backSub.remove();
  }, [isProcessing, showPaymentToast]);

  // Multi-channel listeners: DeviceEventEmitter + AppState + Linking (matching Riksho Buddy)
  React.useEffect(() => {
    const successSub = DeviceEventEmitter.addListener('Razorpay::PAYMENT_SUCCESS', async (data: any) => {
      const pending = pendingUpiOrderRef.current;
      if (!pending || hasCompletedPaymentRef.current) return;
      if (data?.razorpay_order_id && data?.razorpay_payment_id && data?.razorpay_signature) {
        try {
          const verifyRes = await dusmintApi.verifyOrderPayment(pending.orderId, {
            razorpay_order_id: data.razorpay_order_id,
            razorpay_payment_id: data.razorpay_payment_id,
            razorpay_signature: data.razorpay_signature,
          });
          if (verifyRes?.verified) {
            finalizeSuccessOrder(pending);
            return;
          }
        } catch {}
      }
      startOrderStatusPolling(pending);
    });

    const errorSub = DeviceEventEmitter.addListener('Razorpay::PAYMENT_ERROR', () => {
      const pending = pendingUpiOrderRef.current;
      if (!pending || hasCompletedPaymentRef.current) return;
      if (!appLeftForegroundRef.current) {
        // Immediate cancel/back before leaving app — check once quickly instead of noisy race
        setTimeout(() => {
          if (!hasCompletedPaymentRef.current && pendingUpiOrderRef.current && AppState.currentState === 'active') {
            startOrderStatusPolling(pendingUpiOrderRef.current);
          }
        }, 250);
      }
    });

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      const pending = pendingUpiOrderRef.current;
      if (!pending || hasCompletedPaymentRef.current) return;

      if (nextState === 'background' || nextState === 'inactive') {
        appLeftForegroundRef.current = true;
        return;
      }

      if (nextState === 'active') {
        try {
          NativeModules.UpiLauncher?.dismissCheckout?.();
        } catch {}
        appLeftForegroundRef.current = false;
        const elapsed = Date.now() - paymentStartTimeRef.current;
        if (elapsed < 180000) {
          startOrderStatusPolling(pending);
        }
      }
    });

    const linkSub = Linking.addEventListener('url', () => {
      const pending = pendingUpiOrderRef.current;
      if (!pending || hasCompletedPaymentRef.current) return;
      const elapsed = Date.now() - paymentStartTimeRef.current;
      if (elapsed < 180000) {
        startOrderStatusPolling(pending);
      }
    });

    return () => {
      successSub.remove();
      errorSub.remove();
      appStateSub.remove();
      linkSub.remove();
      stopOrderPolling();
    };
  }, [finalizeSuccessOrder, startOrderStatusPolling, stopOrderPolling]);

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
  }>({ id: 'upi', label: 'Pay via UPI', mode: 'upi' });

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
    const hasSavedDeliveryAddress = Boolean(
      activeSavedAddress &&
        ((activeSavedAddress.houseNo || '').trim() || (activeSavedAddress.streetArea || '').trim())
    );
    const hasReceiverAddress = Boolean(
      receiver && ((receiver.houseNo || '').trim() || (receiver.areaLocality || '').trim())
    );
    if (!hasSavedDeliveryAddress && !hasReceiverAddress) {
      navigation.navigate('SelectLocation');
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
        clusterId: (activeSavedAddress as any)?.clusterId || currentCluster?.clusterId || '',
        deliverySlotId: 'asap',
        // When ordering for someone else, pass empty addressId so backend always binds the Receiver's address
        addressId: receiver ? '' : activeSavedAddress?.id || '',
        substitutionPreference: substitutionPreference || 'remove_if_unavailable',
        items: items.map((i) => ({
          itemId: i.item.id,
          vendorId: i.item.vendorId,
          quantity: i.quantity,
        })),
        paymentMode: selectedPaymentMethod.mode as any,
        tipAmount: Math.round(tipPaise / 100),
        distanceKm: 2.5,
        receiverDetails: receiver || null,
        couponCode: couponDiscountPaise > 0 ? appliedCoupon?.code : null,
      });

      const orderPayloadSnapshot = {
        orderId: res.orderId,
        orderCode: res.orderCode,
        status: (res as any).status || 'awaiting_vendors',
        deliveryOtp: (res as any).deliveryOtp,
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
        if (!res.razorpayOrderId || !res.keyId) {
          throw new Error('Payment gateway order unavailable right now.');
        }

        hasCompletedPaymentRef.current = false;
        isVerifyingPaymentRef.current = true;
        appLeftForegroundRef.current = false;
        paymentStartTimeRef.current = Date.now();
        pendingUpiOrderRef.current = orderPayloadSnapshot;

        const rawPhone = String(authUser?.phone || receiver?.phone || '');
        let cleanPhone = rawPhone.replace(/\D/g, '');
        if (cleanPhone.length > 10) cleanPhone = cleanPhone.slice(-10);
        const isValidPhone = cleanPhone.length === 10 && /^[6-9]\d{9}$/.test(cleanPhone);

        const options: any = {
          description: `DusMint ${res.orderCode}`,
          currency: 'INR',
          key: res.keyId,
          amount: Math.round(res.amountPaise || bill.grandTotalPaise),
          order_id: res.razorpayOrderId,
          name: 'DusMint',
          prefill: {
            contact: isValidPhone ? cleanPhone : undefined,
            email: isValidPhone ? `${cleanPhone}@dusmint.app` : undefined,
            name: ((authUser as any)?.fullName || (authUser as any)?.name || receiver?.name || 'DusMint Customer').replace(/["\\]/g, ''),
          },
          theme: {
            color: '#047A36',
          },
          retry: {
            enabled: false,
            max_count: 0,
          },
          modal: {
            confirm_close: false,
            backdropclose: true,
          },
          send_sms_hash: false,
        };

        if (!RazorpayCheckout || typeof RazorpayCheckout.open !== 'function') {
          pendingUpiOrderRef.current = null;
          isVerifyingPaymentRef.current = false;
          setIsProcessing(false);
          throw new Error('Razorpay payment module is unavailable in this build. Please update the app or choose Cash on Delivery.');
        }

        RazorpayCheckout.open(options)
          .then(async (data: any) => {
            if (data?.razorpay_order_id && data?.razorpay_payment_id && data?.razorpay_signature) {
              try {
                const verifyRes = await dusmintApi.verifyOrderPayment(res.orderId, {
                  razorpay_order_id: data.razorpay_order_id,
                  razorpay_payment_id: data.razorpay_payment_id,
                  razorpay_signature: data.razorpay_signature,
                });
                if (verifyRes?.verified) {
                  finalizeSuccessOrder(orderPayloadSnapshot);
                  return;
                }
              } catch {}
            }
            startOrderStatusPolling(orderPayloadSnapshot);
          })
          .catch((rzpErr: any) => {
            // If user cancelled Razorpay modal immediately without switching to a UPI app, unlock quickly
            const errDesc = String(rzpErr?.description || rzpErr?.error?.description || rzpErr?.message || '');
            const userDismissedModal =
              !appLeftForegroundRef.current &&
              (rzpErr?.code === 0 || /cancel|dismiss|back/i.test(errDesc));
            if (userDismissedModal) {
              failAndUnlockOrder();
              return;
            }
            setTimeout(() => {
              if (hasCompletedPaymentRef.current || !pendingUpiOrderRef.current) return;
              if (AppState.currentState === 'active') {
                startOrderStatusPolling(orderPayloadSnapshot);
              }
            }, 250);
          });
        return;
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
          deliveryOtp: undefined,
          deliveryAddress: orderPayloadSnapshot.deliveryAddress,
          paymentModeTitle: orderPayloadSnapshot.paymentModeTitle,
          storeName: orderPayloadSnapshot.storeName,
          vendorId: orderPayloadSnapshot.vendorId,
        });
        clearCart();
        setOrderSuccessModal(orderPayloadSnapshot);
      }
    } catch (err: any) {
      setIsProcessing(false);
      const serverMsg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        'Could not place order. Please try again.';
      const isDistanceError = /10\s*km|delivery limit|outside/i.test(String(serverMsg));
      if (isDistanceError) {
        showPaymentToast(
          'Outside Delivery Area',
          serverMsg,
          'Change Address',
          () => {
            dismissToast();
            navigation.navigate('SelectLocation');
          }
        );
      } else {
        setPaymentErrorDialog({
          title: 'Order Could Not Be Placed',
          message: serverMsg,
        });
      }
    }
    if (selectedPaymentMethod.mode === 'upi_on_delivery') {
      setIsProcessing(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" translucent={true} />

      {/* 1. Pinned App Bar with 'Your Cart' */}
      <CartAppBar
        onBackPress={handleBackNavigation}
        onClearCart={items.length > 0 ? handleClearCart : undefined}
        onSharePress={items.length > 0 ? handleShareCart : undefined}
        showTrustBanner={items.length > 0}
        hasNotificationPermission={hasNotificationPermission}
        onEnableNotificationsPress={async () => {
          const granted = await promptEnableNotifications();
          setHasNotificationPermission(granted);
        }}
      />

      {items.length === 0 ? (
        <EmptyCartView onStartShopping={handleStartShopping} />
      ) : (
        <>
          

          {/* 3. Scrollable Cart Content */}
          <ScrollView
            ref={scrollRef}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: 140 + Math.max(insets.bottom, 24) },
            ]}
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
              onRemoveCoupon={removeCoupon}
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
                appliedCouponCode={couponDiscountPaise > 0 ? appliedCoupon?.code : null}
                couponDiscountPaise={couponDiscountPaise}
              />
            </Animated.View>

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
            onAddAddress={() => navigation.navigate('SelectLocation')}
            onViewDetailedBill={handleScrollToBill}
            onProceedToPay={handleProceedToPay}
          />
        </>
      )}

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
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text
                  style={{
                    fontFamily: 'PlusJakartaSans-SemiBold',
                    fontSize: 12.5,
                    lineHeight: 16,
                    includeFontPadding: false,
                    textAlignVertical: 'center',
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

      {/* Floating Bottom Payment Toast with Running Descending Progress Bar (DusMint Green Aesthetics) */}
      {toast && (
        <Animated.View
          style={{
            position: 'absolute',
            bottom: Math.max(insets.bottom, 12) + 86,
            left: 16,
            right: 16,
            zIndex: 99999,
            elevation: 20,
            opacity: toastOpacityAnim,
            transform: [{ translateY: toastSlideAnim }],
          }}
        >
          <View style={styles.toastCard}>
            <View style={styles.toastBody}>
              <View style={styles.toastIconBox}>
                <Ionicons name="alert-circle-outline" size={20} color="#047A36" />
              </View>
              <View style={styles.toastTextCol}>
                <Text style={styles.toastTitle} numberOfLines={1}>
                  {toast.title}
                </Text>
                <Text style={styles.toastSubtitle} numberOfLines={2}>
                  {toast.subtitle}
                </Text>
              </View>
              {toast.actionLabel && toast.onAction ? (
                <TouchableOpacity
                  onPress={toast.onAction}
                  activeOpacity={0.8}
                  style={styles.toastActionBtn}
                >
                  <Text style={styles.toastActionText}>{toast.actionLabel}</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                onPress={dismissToast}
                activeOpacity={0.7}
                style={styles.toastCloseBtn}
              >
                <Ionicons name="close" size={15} color="#64748B" />
              </TouchableOpacity>
            </View>
            <View style={styles.toastProgressTrack}>
              <Animated.View style={[styles.toastProgressFill, { width: progressWidth }]} />
            </View>
          </View>
        </Animated.View>
      )}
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
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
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
    includeFontPadding: false,
    textAlignVertical: 'center',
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
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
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
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  toastCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 10,
  },
  toastBody: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    gap: 10,
  },
  toastIconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastTextCol: {
    flex: 1,
  },
  toastTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13.5,
    color: '#0F172A',
  },
  toastSubtitle: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  toastActionBtn: {
    backgroundColor: '#047A36',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
  },
  toastActionText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 12,
    color: '#FFFFFF',
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  toastCloseBtn: {
    padding: 5,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  toastProgressTrack: {
    width: '100%',
    height: 4,
    backgroundColor: '#ECFDF5',
    overflow: 'hidden',
  },
  toastProgressFill: {
    height: '100%',
    backgroundColor: '#047A36',
  },
});
