import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Animated,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/types';
import { dusmintApi } from '@dusmint/api-client';
import { useCartStore } from '../../state/useCartStore';

type Props = NativeStackScreenProps<RootStackParamList, 'OrderWaiting'>;

export const OrderWaitingScreen: React.FC<Props> = ({ route, navigation }) => {
  const { orderId, orderCode } = route.params;
  const insets = useSafeAreaInsets();
  const clearCart = useCartStore((s) => s.clearCart);

  const [orderStatus, setOrderStatus] = useState<string>('awaiting_vendors');
  const [vendorParts, setVendorParts] = useState<
    Array<{ id?: string; vendorName: string; status: string }>
  >([]);
  const [confirmed, setConfirmed] = useState(false);

  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.12, duration: 850, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 850, useNativeDriver: true }),
      ])
    ).start();
  }, [pulseAnim]);

  const checkOrder = useCallback(async () => {
    try {
      const detail = await dusmintApi.getOrderDetail(orderId);
      if (!detail) return;
      setOrderStatus(detail.status || 'awaiting_vendors');
      if (Array.isArray(detail.vendorParts)) {
        setVendorParts(detail.vendorParts);
      }
      if (
        ['confirmed', 'rider_searching', 'rider_assigned', 'picking_up', 'out_for_delivery', 'ready'].includes(
          detail.status
        )
      ) {
        setConfirmed(true);
        clearCart();
      }
    } catch {
      // keep polling
    }
  }, [orderId, clearCart]);

  useEffect(() => {
    checkOrder();
    const poll = setInterval(checkOrder, 2500);

    return () => {
      clearInterval(poll);
    };
  }, [orderId, checkOrder]);

  useEffect(() => {
    if (!confirmed) return;
    const t = setTimeout(() => {
      navigation.replace('OrderTracking', { orderId });
    }, 1800);
    return () => clearTimeout(t);
  }, [confirmed, navigation, orderId]);

  return (
    <View style={[styles.container, { paddingTop: insets.top + 16, paddingBottom: Math.max(insets.bottom, 20) }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => navigation.navigate('MainTabs', { screen: 'HomeTab' })} style={styles.closeBtn}>
          <Ionicons name="close" size={22} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.orderCodeBadge}>{orderCode}</Text>
        <View style={{ width: 38 }} />
      </View>

      <View style={styles.centerContent}>
        <Animated.View
          style={[
            styles.iconCircle,
            confirmed && styles.iconCircleConfirmed,
            { transform: [{ scale: confirmed ? 1 : pulseAnim }] },
          ]}
        >
          <Ionicons
            name={confirmed ? 'checkmark-circle' : 'storefront-outline'}
            size={44}
            color={confirmed ? '#047A36' : '#0E8A72'}
          />
        </Animated.View>

        <Text style={styles.title}>
          {confirmed ? 'Order Confirmed!' : 'Confirming with store...'}
        </Text>
        <Text style={styles.subtitle}>
          {confirmed
            ? 'Your order is confirmed. Assigning a nearby delivery partner.'
            : 'Please wait while the store confirms your items.'}
        </Text>

        {!confirmed && (
          <View style={styles.loaderRow}>
            <ActivityIndicator size="small" color="#047A36" />
            <Text style={styles.loaderText}>Live status: {orderStatus.replace(/_/g, ' ')}</Text>
          </View>
        )}

        {vendorParts.length > 0 && (
          <View style={styles.partsCard}>
            {vendorParts.map((p, idx) => {
              const isAcc = ['accepted', 'packing', 'ready', 'picked_up', 'delivered'].includes(p.status);
              const isRej = ['rejected', 'expired'].includes(p.status);
              return (
                <View key={p.id || idx} style={[styles.partRow, idx > 0 && styles.partRowBorder]}>
                  <Text style={styles.partName}>{p.vendorName}</Text>
                  <View style={styles.partStatusPill}>
                    <Ionicons
                      name={isAcc ? 'checkmark-circle' : isRej ? 'close-circle' : 'time-outline'}
                      size={15}
                      color={isAcc ? '#047A36' : isRej ? '#DC2626' : '#D97706'}
                    />
                    <Text
                      style={[
                        styles.partStatusText,
                        { color: isAcc ? '#047A36' : isRej ? '#DC2626' : '#D97706' },
                      ]}
                    >
                      {isAcc ? 'Confirmed' : isRej ? 'Unavailable' : 'Waiting...'}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>

      {confirmed && (
        <TouchableOpacity
          style={styles.trackBtn}
          onPress={() => navigation.replace('OrderTracking', { orderId })}
          activeOpacity={0.85}
        >
          <Text style={styles.trackBtnText}>Track Order →</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 20,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderCodeBadge: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13,
    color: '#047A36',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  centerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 40,
  },
  iconCircle: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: '#F0FDFA',
    borderWidth: 2,
    borderColor: '#99F6E4',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  iconCircleConfirmed: {
    backgroundColor: '#ECFDF5',
    borderColor: '#86EFAC',
  },
  title: {
    fontFamily: 'PlusJakartaSans-ExtraBold',
    fontSize: 22,
    color: '#0F172A',
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 8,
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 16,
  },
  loaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 18,
  },
  loaderText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12.5,
    color: '#047A36',
    textTransform: 'capitalize',
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  partsCard: {
    width: '100%',
    marginTop: 28,
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 16,
  },
  partRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  partRowBorder: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  partName: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 14,
    color: '#0F172A',
  },
  partStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  partStatusText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 13,
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  trackBtn: {
    backgroundColor: '#047A36',
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
  },
  trackBtnText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 15,
    color: '#FFFFFF',
    lineHeight: 19,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
});
