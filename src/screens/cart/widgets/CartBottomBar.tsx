import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  Animated,
  Image,
} from 'react-native';
import { UPI_ICONS } from '../PaymentMethodsScreen';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { SavedAddressItem } from '../../location/data/locationData';

interface Props {
  grandTotalPaise: number;
  hasOutOfStock: boolean;
  isLoading?: boolean;
  savedAddress?: SavedAddressItem | null;
  receiverDistanceKm?: number | null;
  selectedPaymentLabel?: string | null;
  selectedPaymentId?: string | null;
  onSelectPaymentMethod?: () => void;
  onChangeAddress?: () => void;
  onAddAddress?: () => void;
  onViewDetailedBill?: () => void;
  onProceedToPay: () => void;
}

export const CartBottomBar: React.FC<Props> = ({
  grandTotalPaise,
  hasOutOfStock,
  isLoading = false,
  savedAddress,
  receiverDistanceKm,
  selectedPaymentLabel,
  selectedPaymentId,
  onSelectPaymentMethod,
  onChangeAddress,
  onAddAddress,
  onViewDetailedBill,
  onProceedToPay,
}) => {
  const insets = useSafeAreaInsets();
  const bottomInset = Platform.OS === 'ios' ? insets.bottom : Math.max(insets.bottom, 12);
  const totalRupees = (grandTotalPaise / 100).toFixed(0);

  const popAnim = useRef(
    new Animated.Value(typeof receiverDistanceKm === 'number' ? 1 : 0)
  ).current;

  useEffect(() => {
    Animated.timing(popAnim, {
      toValue: typeof receiverDistanceKm === 'number' ? 1 : 0,
      duration: 280,
      useNativeDriver: false,
    }).start();
  }, [receiverDistanceKm, popAnim]);

  const addressLine = savedAddress
    ? [savedAddress.houseNo, savedAddress.streetArea, savedAddress.landmark].filter(Boolean).join(', ')
    : '';

  return (
    <View style={[styles.container, { paddingBottom: bottomInset }]}>
      {/* Smooth Pop-Out Distance Strip when ordering for someone else */}
      <Animated.View
        style={[
          styles.distanceStrip,
          {
            maxHeight: popAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [0, 40],
            }),
            opacity: popAnim,
            paddingVertical: popAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [0, 8],
            }),
            marginBottom: popAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [0, 8],
            }),
          },
        ]}
      >
        {typeof receiverDistanceKm === 'number' && (
          <Text style={styles.distanceText} numberOfLines={1}>
            Delivering{' '}
            <Text style={styles.distanceBold}>
              {receiverDistanceKm.toFixed(1)} km
            </Text>{' '}
            away from your current address
          </Text>
        )}
      </Animated.View>
      {/* Warning strip if out of stock */}
      {hasOutOfStock && (
        <View style={styles.warningStrip}>
          <Text style={styles.warningText}>
            Some items are out of stock. Remove them to proceed.
          </Text>
        </View>
      )}

      {/* Row 1: Saved Address Dock with GPS Icon */}
      {savedAddress ? (
        <View style={styles.addressSection}>
          <View style={styles.addressLeft}>
            {/* GPS icon with light green bg and black outline */}
            <View style={styles.gpsIconBox}>
              <Ionicons
                name="navigate"
                size={18}
                color="#000000"
              />
            </View>
            <View style={styles.addressTextCol}>
              <Text style={styles.deliveringTitle}>
                Delivering to <Text style={styles.deliveringBold}>{savedAddress.label || 'Home'}</Text>
              </Text>
              <Text style={styles.addressSubtitle} numberOfLines={1}>
                {addressLine}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.changeBtn}
            onPress={onChangeAddress}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 10, right: 10 }}
          >
            <Text style={styles.changeBtnText}>Change</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {savedAddress ? <View style={styles.divider} /> : null}

      {/* Row 2: PAY USING selector (or Total + View Bill if no UPI/payment selected) */}
      <View style={styles.bottomRow}>
        {selectedPaymentLabel ? (
          <TouchableOpacity
            onPress={onSelectPaymentMethod}
            activeOpacity={0.75}
            style={styles.payUsingCol}
          >
            <View style={styles.payUsingTop}>
              <View style={styles.payIconBox}>
                <Ionicons
                  name={selectedPaymentId === 'cod' ? 'cash-outline' : 'flash-outline'}
                  size={15}
                  color="#047A36"
                />
              </View>
              <Text style={styles.payUsingLabel}>PAY USING</Text>
              <Ionicons name="caret-up" size={11} color="#475569" />
            </View>
            <Text style={styles.payMethodName} numberOfLines={1}>
              {selectedPaymentLabel}
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.priceCol}>
            <View style={styles.priceRowInline}>
              <Text style={styles.priceText}>₹{totalRupees}</Text>
              <View style={styles.totalBadge}>
                <Text style={styles.totalBadgeText}>TOTAL</Text>
              </View>
            </View>
            {onViewDetailedBill ? (
              <TouchableOpacity
                onPress={onViewDetailedBill}
                style={styles.viewBillRow}
                activeOpacity={0.7}
                hitSlop={{ top: 6, bottom: 6, left: 4, right: 6 }}
              >
                <Text style={styles.viewBillText}>View Detailed Bill</Text>
                <Ionicons name="chevron-down" size={12} color="#047A36" />
              </TouchableOpacity>
            ) : null}
          </View>
        )}

        {savedAddress ? (
          <TouchableOpacity
            style={[
              styles.actionBtn,
              { flex: 1.25, paddingHorizontal: 16 },
              hasOutOfStock && styles.disabledBtn,
            ]}
            onPress={selectedPaymentLabel ? onProceedToPay : onSelectPaymentMethod}
            disabled={hasOutOfStock || isLoading}
            activeOpacity={0.85}
          >
            {isLoading ? (
              <View style={styles.placeOrderCtaRow}>
                <ActivityIndicator color="#FFFFFF" size="small" style={{ marginRight: 6 }} />
                <Text style={styles.actionBtnText}>Checking...</Text>
              </View>
            ) : selectedPaymentLabel ? (
              <View style={styles.placeOrderInner}>
                <View style={styles.placeOrderPriceCol}>
                  <Text style={styles.placeOrderPrice}>₹{totalRupees}</Text>
                  <Text style={styles.placeOrderTotalLabel}>TOTAL</Text>
                </View>
                <View style={styles.placeOrderCtaRow}>
                  <Text style={styles.actionBtnText}>Place Order</Text>
                  <Ionicons name="caret-forward" size={14} color="#FFFFFF" />
                </View>
              </View>
            ) : (
              <View style={styles.placeOrderCtaRow}>
                <Text style={styles.actionBtnText}>Add Payment Method</Text>
                <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
              </View>
            )}
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={onAddAddress}
            activeOpacity={0.85}
          >
            <Ionicons name="location-outline" size={17} color="#FFFFFF" style={{ marginRight: 6 }} />
            <Text style={styles.actionBtnText}>Add an Address</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingHorizontal: 16,
    paddingTop: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 10,
    zIndex: 100,
  },
  warningStrip: {
    backgroundColor: '#FDECEA',
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 10,
    alignItems: 'center',
  },
  warningText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#D32F2F',
  },
  distanceStrip: {
    backgroundColor: '#BBF7D0',
    marginHorizontal: 14,
    borderRadius: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  distanceText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#0F172A',
  },
  distanceBold: {
    fontFamily: 'PlusJakartaSans-Bold',
    color: '#0F172A',
  },
  addressSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
  },
  addressLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 12,
  },
  gpsIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#DCFCE7', // Light green background
    borderWidth: 1.5,
    borderColor: '#000000', // Outline with black
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  addressTextCol: {
    flex: 1,
  },
  deliveringTitle: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 14,
    color: '#0F172A',
    marginBottom: 2,
  },
  deliveringBold: {
    fontFamily: 'PlusJakartaSans-Bold',
    color: '#0F172A',
  },
  addressSubtitle: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 12,
    color: '#64748B',
  },
  changeBtn: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  changeBtnText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 14,
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#047A36',
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginHorizontal: -16,
    marginBottom: 10,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  priceCol: {
    justifyContent: 'center',
    flexShrink: 0,
  },
  payUsingCol: {
    flex: 0.9,
    justifyContent: 'center',
    paddingRight: 10,
  },
  payUsingTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  payIconBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  payUsingLabel: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 10.5,
    lineHeight: 13,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  payMethodName: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 13.5,
    color: '#0F172A',
    marginTop: 2,
  },
  placeOrderInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  placeOrderPriceCol: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeOrderPrice: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 15,
    color: '#FFFFFF',
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  placeOrderTotalLabel: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 9.5,
    color: '#DCFCE7',
    letterSpacing: 0.4,
    lineHeight: 12,
    includeFontPadding: false,
    textAlignVertical: 'center',
    marginTop: 1,
  },
  placeOrderCtaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  priceRowInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  priceText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 21,
    color: '#0F172A',
    letterSpacing: -0.4,
  },
  totalBadge: {
    backgroundColor: '#F1F5F9',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  totalBadgeText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 9.5,
    lineHeight: 12,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  viewBillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginTop: 2,
  },
  viewBillText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#047A36',
  },
  actionBtn: {
    flex: 1,
    maxWidth: 210,
    marginLeft: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#047A36',
    borderRadius: 14,
    minHeight: 50,
    paddingVertical: 8,
    elevation: 2,
    shadowColor: '#047A36',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  disabledBtn: {
    backgroundColor: '#CBD5E1',
    shadowOpacity: 0,
    elevation: 0,
  },
  actionBtnText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 15,
    lineHeight: 19,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
});
