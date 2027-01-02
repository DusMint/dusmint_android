import React, { useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  TouchableWithoutFeedback,
  Alert,
  Share,
  Animated,
  Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { PlacedOrder } from '../../../state/useOrderStore';
import { InstamartColors } from '../../../ui/theme/instamartTheme';

interface Props {
  visible: boolean;
  onClose: () => void;
  order: PlacedOrder | null;
  onReorder?: (order: PlacedOrder) => void;
}

export const OrderReceiptModal: React.FC<Props> = ({
  visible,
  onClose,
  order,
  onReorder,
}) => {
  const insets = useSafeAreaInsets();
  const sheetHeight = Dimensions.get('window').height * 0.88;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const sheetTranslateY = useRef(new Animated.Value(sheetHeight)).current;

  useEffect(() => {
    if (visible) {
      backdropOpacity.setValue(0);
      sheetTranslateY.setValue(sheetHeight);
      Animated.parallel([
        Animated.timing(backdropOpacity, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.spring(sheetTranslateY, { toValue: 0, useNativeDriver: true, tension: 65, friction: 11 }),
      ]).start();
    }
  }, [visible, sheetHeight, backdropOpacity, sheetTranslateY]);

  const handleClose = () => {
    Animated.parallel([
      Animated.timing(backdropOpacity, { toValue: 0, duration: 180, useNativeDriver: true }),
      Animated.timing(sheetTranslateY, { toValue: sheetHeight, duration: 220, useNativeDriver: true }),
    ]).start(() => onClose());
  };

  if (!order) return null;

  const orderDate = new Date(order.createdAt);
  const formattedDate = orderDate.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const formattedTime = orderDate.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const itemsTotal = order.items.reduce(
    (sum, i) => sum + i.price * i.quantity,
    0
  );
  const deliveryFee = order.deliveryFeeRupees || 0;
  const handlingFee = itemsTotal > 0 ? 10 : 0;
  const partnerFee = itemsTotal > 0 ? 20 : 0;
  const smallCartFee = itemsTotal > 0 && itemsTotal < 49 ? 15 : 0;
  const baseTotal = itemsTotal + deliveryFee + handlingFee + partnerFee + smallCartFee;
  const grandTotal = order.totalRupees || baseTotal;
  const inferredDiscount = Math.max(0, baseTotal - grandTotal);

  const isDelivered = order.status === 'delivered';
  const isCancelled = order.status === 'cancelled';
  const isUod = /cash|cod|delivery/i.test(order.paymentModeTitle || '');

  const handleDownloadInvoice = () => {
    handleShareReceipt();
  };

  const handleShareReceipt = async () => {
    try {
      const itemsList = order.items
        .map((i) => `• ${i.name} (x${i.quantity}) - ₹${i.price * i.quantity}`)
        .join('\n');
      await Share.share({
        title: `DusMint Receipt: #${order.orderCode}`,
        message: `DusMint Order Receipt #${order.orderCode}\nStore: ${order.storeName}\nDate: ${formattedDate}, ${formattedTime}\n\nItems:\n${itemsList}\n\nTotal Paid: ₹${grandTotal} via ${order.paymentModeTitle}\nDelivered To: ${order.deliveryAddress}`,
      });
    } catch {
      // ignore
    }
  };

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleClose}

    >
      <View style={styles.overlay}>
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
          <TouchableWithoutFeedback onPress={handleClose}>
            <View style={StyleSheet.absoluteFill} />
          </TouchableWithoutFeedback>
        </Animated.View>
        <Animated.View
          style={[
            styles.sheetContainer,
            {
              paddingBottom: Math.max(insets.bottom, 20) + 8,
              transform: [{ translateY: sheetTranslateY }],
            },
          ]}
        >

              {/* Drag Handle Indicator */}
              <View style={styles.dragHandleBox}>
                <View style={styles.dragHandle} />
              </View>

              {/* Header Bar */}
              <View style={styles.headerRow}>
                <View style={styles.headerTitleBox}>
                  <Text style={styles.headerTitle}>Order Receipt & Bill</Text>
                  <Text style={styles.headerSubtitle}>
                    Order #{order.orderCode} • {formattedDate}
                  </Text>
                </View>

                <View style={styles.headerActions}>
                  <TouchableOpacity
                    style={styles.actionIconBtn}
                    onPress={handleShareReceipt}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="share-outline" size={19} color="#374151" />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.closeBtn}
                    onPress={handleClose}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="close" size={20} color="#374151" />
                  </TouchableOpacity>
                </View>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
              >
                {/* 1. Status & Store Hero Card */}
                <View style={styles.storeHeroCard}>
                  <View style={styles.storeRow}>
                    <View style={styles.storeIconCircle}>
                      <Ionicons name="storefront" size={20} color="#0066FF" />
                    </View>
                    <View style={styles.storeInfo}>
                      <Text style={styles.storeName}>{order.storeName}</Text>
                      <Text style={styles.storeMeta}>
                        Verified DusMint Partner
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.statusPill,
                        {
                          backgroundColor: isDelivered
                            ? '#E4F7F1'
                            : isCancelled
                            ? '#FEF2F2'
                            : '#E3EEFB',
                        },
                      ]}
                    >
                      <Ionicons
                        name={
                          isDelivered
                            ? 'checkmark-circle'
                            : isCancelled
                            ? 'close-circle'
                            : 'time'
                        }
                        size={12}
                        color={
                          isDelivered
                            ? '#1B9A5B'
                            : isCancelled
                            ? '#DC2626'
                            : '#0066FF'
                        }
                        style={{ marginRight: 3 }}
                      />
                      <Text
                        style={[
                          styles.statusText,
                          {
                            color: isDelivered
                              ? '#1B9A5B'
                              : isCancelled
                              ? '#DC2626'
                              : '#0066FF',
                          },
                        ]}
                      >
                        {isDelivered ? 'Delivered' : isCancelled ? 'Cancelled' : 'In Progress'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.slotDeliveryRow}>
                    <Ionicons name="flash" size={13} color="#F59E0B" />
                    <Text style={styles.slotDeliveryText}>
                      Delivery Slot: <Text style={styles.bold}>{order.slotName}</Text>
                    </Text>
                  </View>
                </View>

                {/* 2. Items Ordered List */}
                <View style={styles.cardSection}>
                  <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>
                      ITEMS ORDERED ({order.items.length})
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Ionicons name="checkmark-circle" size={12} color="#15803D" style={{ marginRight: 3 }} />
                      <Text style={styles.sectionRightBadge}>Scale Verified</Text>
                    </View>
                  </View>

                  {order.items.map((item, idx) => (
                    <View
                      key={item.id || idx}
                      style={[
                        styles.itemRow,
                        idx !== order.items.length - 1 && styles.itemRowBorder,
                      ]}
                    >
                      <View style={styles.vegSquare}>
                        <View style={styles.vegDot} />
                      </View>

                      <View style={styles.itemDetails}>
                        <Text style={styles.itemName}>{item.name}</Text>
                        <Text style={styles.itemQuantityLabel}>
                          {item.quantityLabel || 'Standard Pack'} • Qty: {item.quantity}
                        </Text>
                      </View>

                      <View style={styles.itemPriceBox}>
                        <Text style={styles.itemPrice}>
                          ₹{item.price * item.quantity}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>

                {/* 3. Detailed Bill Summary */}
                <View style={styles.cardSection}>
                  <Text style={styles.sectionTitle}>BILL SUMMARY</Text>

                  <View style={styles.billRow}>
                    <Text style={styles.billLabel}>Item Total</Text>
                    <Text style={styles.billValue}>₹{itemsTotal}</Text>
                  </View>

                  <View style={styles.billRow}>
                    <Text style={styles.billLabel}>Handling Fee</Text>
                    <View style={styles.strikethroughRow}>
                      <Text style={styles.strikeText}>₹15</Text>
                      <Text style={styles.billValue}>₹{handlingFee}</Text>
                    </View>
                  </View>

                  <View style={styles.billRow}>
                    <Text style={styles.billLabel}>Partner & Packing Fee</Text>
                    <Text style={styles.billValue}>₹{partnerFee}</Text>
                  </View>

                  {smallCartFee > 0 ? (
                    <View style={styles.billRow}>
                      <Text style={styles.billLabel}>Small Cart Fee</Text>
                      <Text style={styles.billValue}>₹{smallCartFee}</Text>
                    </View>
                  ) : null}

                  <View style={styles.billRow}>
                    <Text style={styles.billLabel}>Delivery Fee</Text>
                    <View style={styles.strikethroughRow}>
                      {deliveryFee === 0 ? <Text style={styles.strikeText}>₹35</Text> : null}
                      <Text style={styles.freeGreenText}>
                        {deliveryFee === 0 ? 'FREE' : `₹${deliveryFee}`}
                      </Text>
                    </View>
                  </View>

                  {inferredDiscount > 0 ? (
                    <View style={styles.billRow}>
                      <Text style={styles.billLabel}>Coupon / Discount</Text>
                      <Text style={styles.freeGreenText}>-₹{inferredDiscount}</Text>
                    </View>
                  ) : null}

                  <View style={styles.dashedDivider} />

                  <View style={styles.grandTotalRow}>
                    <View>
                      <Text style={styles.grandTotalLabel}>
                        {isUod && !isDelivered ? 'Total Payable' : 'Total Paid'}
                      </Text>
                      {(inferredDiscount > 0 || deliveryFee === 0) ? (
                        <Text style={styles.savingsPill}>
                          Saved ₹{inferredDiscount + (deliveryFee === 0 ? 35 : 0)} on this order
                        </Text>
                      ) : null}
                    </View>
                    <Text style={styles.grandTotalValue}>₹{grandTotal}</Text>
                  </View>

                  {/* Payment Mode Banner */}
                  <View style={styles.paymentModeBanner}>
                    <View style={styles.paymentModeLeft}>
                      <Ionicons name="card" size={16} color="#0066FF" />
                      <Text style={styles.paymentModeText}>
                        {isUod && !isDelivered ? 'Mode: ' : 'Paid via '}
                        {order.paymentModeTitle || 'Online UPI'}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.paidBadge,
                        isCancelled && { backgroundColor: '#FEF2F2' },
                      ]}
                    >
                      <Ionicons
                        name={isCancelled ? 'close' : isUod && !isDelivered ? 'time-outline' : 'checkmark-done'}
                        size={13}
                        color={isCancelled ? '#DC2626' : '#1B9A5B'}
                      />
                      <Text
                        style={[
                          styles.paidBadgeText,
                          isCancelled && { color: '#DC2626' },
                        ]}
                      >
                        {isCancelled ? 'CANCELLED' : isUod && !isDelivered ? 'PAY ON DELIVERY' : 'PAID'}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* 4. Delivery Address & Handover */}
                <View style={styles.cardSection}>
                  <Text style={styles.sectionTitle}>DELIVERY DETAILS</Text>

                  <View style={styles.addressRow}>
                    <Ionicons
                      name="location-sharp"
                      size={18}
                      color="#0066FF"
                      style={{ marginTop: 2, marginRight: 8 }}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.addressLabel}>Delivered To</Text>
                      <Text style={styles.addressText}>
                        {order.deliveryAddress}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.otpRow}>
                    {order.deliveryOtp ? (
                      <View style={styles.otpPill}>
                        <Ionicons name="key-outline" size={13} color="#666666" />
                        <Text style={styles.otpLabel}>Doorstep OTP:</Text>
                        <Text style={styles.otpCode}>{order.deliveryOtp}</Text>
                      </View>
                    ) : null}
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Ionicons name="checkmark-circle" size={13} color="#15803D" style={{ marginRight: 3 }} />
                      <Text style={styles.verifiedText}>Verified by Partner</Text>
                    </View>
                  </View>
                </View>

                {/* 5. Share Receipt Button */}
                <TouchableOpacity
                  style={styles.downloadInvoiceBtn}
                  onPress={handleDownloadInvoice}
                  activeOpacity={0.8}
                >
                  <Ionicons name="share-social-outline" size={18} color="#0066FF" />
                  <Text style={styles.downloadInvoiceText}>
                    Share Order Receipt
                  </Text>
                </TouchableOpacity>

                {/* Need Help link */}
                <TouchableOpacity
                  style={styles.helpLinkBox}
                  onPress={() => {
                    onClose();
                    Alert.alert(
                      'DusMint Support',
                      'Need help with this order? Visit Account -> Help & Support or email team.dusmint@gmail.com.'
                    );
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={styles.helpLinkText}>Need help with this order?</Text>
                </TouchableOpacity>

                <View style={{ height: 20 }} />
              </ScrollView>
        </Animated.View>
        </View>

    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',

  },
  sheetContainer: {
    backgroundColor: '#F8FAFC',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '88%',
    paddingBottom: 24,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 20,
  },
  dragHandleBox: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D1D5DB',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },
  headerTitleBox: {
    flex: 1,
  },
  headerTitle: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 16,
    color: InstamartColors.ink,
  },
  headerSubtitle: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 11.5,
    color: '#6B7280',
    marginTop: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: 16,
    gap: 12,
  },
  storeHeroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  storeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  storeIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  storeInfo: {
    flex: 1,
  },
  storeName: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 14,
    color: InstamartColors.ink,
  },
  storeMeta: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 20,
  },
  statusText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11,
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  slotDeliveryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 4,
  },
  slotDeliveryText: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 11.5,
    color: '#475569',
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  bold: {
    fontFamily: 'PlusJakartaSans-Medium',
    color: InstamartColors.ink,
  },
  cardSection: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11,
    color: '#64748B',
    letterSpacing: 0.5,
  },
  sectionRightBadge: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 10.5,
    color: '#16A34A',
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  itemRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  vegSquare: {
    width: 14,
    height: 14,
    borderWidth: 1,
    borderColor: '#16A34A',
    borderRadius: 3,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  vegDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#16A34A',
  },
  itemDetails: {
    flex: 1,
  },
  itemName: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: InstamartColors.ink,
    lineHeight: 18,
  },
  itemQuantityLabel: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  itemPriceBox: {
    marginLeft: 8,
  },
  itemPrice: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: InstamartColors.ink,
  },
  billRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  billLabel: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 12.5,
    color: '#475569',
  },
  billValue: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: InstamartColors.ink,
  },
  strikethroughRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  strikeText: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 11.5,
    color: '#94A3B8',
    textDecorationLine: 'line-through',
  },
  freeGreenText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: '#16A34A',
  },
  dashedDivider: {
    height: 1,
    borderWidth: 0.8,
    borderColor: '#E2E8F0',
    borderStyle: 'dashed',
    marginVertical: 10,
  },
  grandTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  grandTotalLabel: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 15,
    color: InstamartColors.ink,
  },
  savingsPill: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11,
    color: '#16A34A',
    marginTop: 2,
  },
  grandTotalValue: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 18,
    color: InstamartColors.ink,
  },
  paymentModeBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 10,
  },
  paymentModeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  paymentModeText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11.5,
    color: '#334155',
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  paidBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  paidBadgeText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11,
    color: '#16A34A',
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  addressLabel: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11,
    color: '#64748B',
  },
  addressText: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 12,
    color: InstamartColors.ink,
    marginTop: 1,
    lineHeight: 17,
  },
  otpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  otpPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  otpLabel: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 11,
    color: '#64748B',
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  otpCode: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: InstamartColors.ink,
    letterSpacing: 1,
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  verifiedText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11,
    color: '#16A34A',
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  downloadInvoiceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    height: 44,
    gap: 8,
    marginTop: 4,
  },
  downloadInvoiceText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: '#0066FF',
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  helpLinkBox: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  helpLinkText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#64748B',
    textDecorationLine: 'underline',
  },
});

