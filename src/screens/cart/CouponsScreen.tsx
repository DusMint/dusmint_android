import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Image,
  Modal,
  LayoutAnimation,
  Platform,
  UIManager,
} from 'react-native';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { dusmintApi, DusmintCoupon } from '@dusmint/api-client';
import { useCartStore } from '../../state/useCartStore';
import { subscribeDusmintCoupons } from '../../services/realtimeCoupons';

function isCouponVisibleInList(c: any): boolean {
  if (!c || c.is_deleted || !c.is_active) return false;
  if (c.show_in_list === false || c.coupon_type === 'simple') return false;
  if (c.expires_at && new Date(c.expires_at) < new Date()) return false;
  if (c.max_redemptions != null && (c.redemption_count ?? 0) >= c.max_redemptions) return false;
  return true;
}

function formatOfferHeadline(coupon: DusmintCoupon): string {
  if (coupon.title?.trim()) return coupon.title.trim();
  if (coupon.discount_type === 'percent') {
    const cap = coupon.max_discount_rupees ? ` up to ₹${coupon.max_discount_rupees}` : '';
    return `${coupon.discount_value}% OFF${cap}`;
  }
  return `Flat ₹${coupon.discount_value} OFF`;
}

function getCouponPoints(coupon: DusmintCoupon): string[] {
  if (Array.isArray(coupon.terms_points) && coupon.terms_points.length > 0) {
    return coupon.terms_points.filter(Boolean).slice(0, 8);
  }
  const fallback: string[] = [];
  if (coupon.description?.trim()) fallback.push(coupon.description.trim());
  if (Number(coupon.min_order_rupees || 0) > 0) {
    fallback.push(`Total value of items must be ₹${Number(coupon.min_order_rupees)} or more to avail the offer`);
  }
  return fallback;
}

export const CouponsScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const totalPaise = useCartStore((s) => s.getTotalPaise());
  const appliedCoupon = useCartStore((s) => s.appliedCoupon);
  const applyCoupon = useCartStore((s) => s.applyCoupon);
  const removeCoupon = useCartStore((s) => s.removeCoupon);

  const [couponInput, setCouponInput] = useState('');
  const [coupons, setCoupons] = useState<DusmintCoupon[]>([]);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [celebrationModal, setCelebrationModal] = useState<{
    code: string;
    savedRupees: number;
  } | null>(null);

  const isCouponValidLength = couponInput.length >= 4 && couponInput.length <= 12;

  const loadCoupons = useCallback(async () => {
    try {
      const list = await dusmintApi.getAvailableCoupons();
      setCoupons(list);
    } catch {
      // Keep existing list on transient network issue
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCoupons();
  }, [loadCoupons]);

  // Live WebSocket subscription: no refresh needed when admin adds/pauses/deletes
  useEffect(() => {
    return subscribeDusmintCoupons(
      (evt) => {
        const incoming = evt.coupon as DusmintCoupon;
        if (!incoming?.id) return;

        setCoupons((prev) => {
          if (evt.action === 'deleted' || !isCouponVisibleInList(incoming)) {
            return prev.filter((c) => c.id !== incoming.id && c.code !== incoming.code);
          }
          const exists = prev.some((c) => c.id === incoming.id);
          if (exists) {
            return prev.map((c) => (c.id === incoming.id ? { ...c, ...incoming } : c));
          }
          return [incoming, ...prev];
        });

        const currentApplied = useCartStore.getState().appliedCoupon;
        const stillValid =
          evt.action !== 'deleted' &&
          !incoming.is_deleted &&
          incoming.is_active &&
          (!incoming.expires_at || new Date(incoming.expires_at) >= new Date());
        if (
          currentApplied &&
          (currentApplied.id === incoming.id || currentApplied.code === incoming.code) &&
          !stillValid
        ) {
          useCartStore.getState().removeCoupon();
        }
      },
      () => {
        loadCoupons();
      }
    );
  }, [loadCoupons]);

  const handleCouponChange = (text: string) => {
    const cleaned = text.replace(/[^a-zA-Z0-9_-]/g, '').toUpperCase().slice(0, 24);
    setCouponInput(cleaned);
    if (statusMessage) setStatusMessage(null);
  };

  const toggleReadMore = (key: string) => {
    LayoutAnimation.configureNext({
      duration: 240,
      create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
      update: { type: LayoutAnimation.Types.easeInEaseOut },
      delete: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
    });
    setExpandedIds((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleApplyCouponCode = async (codeToApply: string) => {
    if (!codeToApply || checking) return;
    setChecking(true);
    setStatusMessage(null);
    try {
      const res = await dusmintApi.validateCoupon(codeToApply, totalPaise);
      if (res?.valid && res.coupon) {
        const savedRupees = Math.max(0, Math.round((res.discountPaise || 0) / 100));
        if (savedRupees <= 0) {
          setStatusMessage(
            res?.message || `"${codeToApply}" gives ₹0 discount on this order total.`
          );
          return;
        }
        applyCoupon(res.coupon);
        setCelebrationModal({
          code: res.coupon.code,
          savedRupees,
        });
      } else {
        setStatusMessage(res?.message || `"${codeToApply}" is not valid or has expired.`);
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        `"${codeToApply}" is not valid or has expired.`;
      setStatusMessage(msg);
    } finally {
      setChecking(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Apply Coupon</Text>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 20) + 20 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {/* Enter Coupon Code Box */}
        <View style={styles.inputCard}>
          <TextInput
            value={couponInput}
            onChangeText={handleCouponChange}
            placeholder="Enter coupon code"
            placeholderTextColor="#94A3B8"
            autoCapitalize="characters"
            maxLength={24}
            style={styles.input}
          />
          <TouchableOpacity
            onPress={() => handleApplyCouponCode(couponInput)}
            disabled={!isCouponValidLength || checking}
            activeOpacity={0.75}
            style={styles.checkBtn}
          >
            {checking ? (
              <ActivityIndicator size="small" color="#227E1B" />
            ) : (
              <Text
                style={[
                  styles.checkBtnText,
                  !isCouponValidLength && styles.checkBtnTextDisabled,
                ]}
              >
                CHECK
              </Text>
            )}
          </TouchableOpacity>
        </View>

        {statusMessage && (
          <View style={styles.statusBanner}>
            <Ionicons name="information-circle-outline" size={16} color="#B45309" />
            <Text style={styles.statusText}>{statusMessage}</Text>
          </View>
        )}

        {/* Available Coupons Section */}
        <Text style={styles.sectionTitle}>AVAILABLE COUPONS</Text>
        {loading ? (
          <View style={styles.emptyCard}>
            <ActivityIndicator size="small" color="#227E1B" />
            <Text style={styles.emptySub}>Loading available coupons...</Text>
          </View>
        ) : coupons.length > 0 ? (
          coupons.map((coupon) => {
            const cardKey = coupon.id || coupon.code;
            const isApplied = appliedCoupon?.code === coupon.code;
            const points = getCouponPoints(coupon);
            const isExpanded = Boolean(expandedIds[cardKey]);
            const visiblePoints = isExpanded ? points : points.slice(0, 2);
            const hasMorePoints = points.length > 2;

            return (
              <View key={cardKey} style={styles.couponCard}>
                {/* Top Row: Icon + Name & Use code + Green Apply Button */}
                <View style={styles.cardTopRow}>
                  <View style={styles.iconBox}>
                    {coupon.icon_url ? (
                      <Image
                        source={{ uri: coupon.icon_url }}
                        style={styles.couponIconImg}
                        resizeMode="contain"
                      />
                    ) : (
                      <Ionicons name="pricetag" size={20} color="#227E1B" />
                    )}
                  </View>

                  <View style={styles.cardTitleCol}>
                    <Text style={styles.couponTitle} numberOfLines={1}>
                      {formatOfferHeadline(coupon)}
                    </Text>
                    <Text style={styles.useCodeLine}>
                      Use code <Text style={styles.useCodeBold}>{coupon.code}</Text>
                    </Text>
                  </View>

                  <TouchableOpacity
                    disabled={checking}
                    activeOpacity={0.8}
                    onPress={() => {
                      if (isApplied) {
                        removeCoupon();
                      } else {
                        handleApplyCouponCode(coupon.code);
                      }
                    }}
                    style={isApplied ? styles.removeBtn : styles.applyBtn}
                  >
                    <Text style={isApplied ? styles.removeBtnText : styles.applyBtnText}>
                      {isApplied ? 'Remove' : 'Apply'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Ticket Notch + Dashed Separator */}
                {points.length > 0 && (
                  <>
                    <View style={styles.dashedRow}>
                      <View style={styles.notchLeft} />
                      <View style={styles.dashedLine} />
                      <View style={styles.notchRight} />
                    </View>

                    <TouchableOpacity
                      activeOpacity={hasMorePoints ? 0.75 : 1}
                      disabled={!hasMorePoints}
                      onPress={() => toggleReadMore(cardKey)}
                      style={styles.pointsWrap}
                    >
                      {visiblePoints.map((pt, idx) => (
                        <View key={idx} style={styles.bulletRow}>
                          <Text style={styles.bulletDot}>•</Text>
                          <Text style={styles.bulletText}>{pt}</Text>
                        </View>
                      ))}

                      {hasMorePoints && (
                        <View style={styles.readMoreBtn}>
                          <Text style={styles.readMoreText}>
                            {isExpanded ? '– Read less' : '+ Read more'}
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  </>
                )}
              </View>
            );
          })
        ) : (
          <View style={styles.emptyCard}>
            <Ionicons name="pricetag-outline" size={32} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No coupons available right now</Text>
          </View>
        )}
      </ScrollView>

      {/* Congratulatory Applied Modal */}
      <Modal
        visible={Boolean(celebrationModal)}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {
          setCelebrationModal(null);
          navigation.goBack();
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalCheckCircle}>
              <Ionicons name="checkmark" size={28} color="#FFFFFF" />
            </View>

            <Text style={styles.modalCodeTag}>
              &ldquo;{celebrationModal?.code}&rdquo; APPLIED
            </Text>

            <Text style={styles.modalTitle}>Yay! Code Applied</Text>

            <Text style={styles.modalSubtitle}>
              You saved{' '}
              <Text style={styles.modalSavedHighlight}>
                ₹{celebrationModal?.savedRupees ?? 0}
              </Text>{' '}
              on this order!
            </Text>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                setCelebrationModal(null);
                navigation.goBack();
              }}
              style={styles.modalAwesomeBtn}
            >
              <Text style={styles.modalAwesomeText}>Awesome</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F6F9',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
    gap: 12,
  },
  backBtn: {
    padding: 2,
  },
  headerTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 17,
    color: '#0F172A',
  },
  content: {
    padding: 16,
  },
  inputCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  input: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 10,
  },
  checkBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  checkBtnText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13,
    color: '#227E1B',
    letterSpacing: 0.4,
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  checkBtnTextDisabled: {
    color: '#94A3B8',
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 10,
  },
  statusText: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: '#92400E',
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  sectionTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 11.5,
    color: '#64748B',
    letterSpacing: 0.8,
    marginTop: 22,
    marginBottom: 12,
  },
  couponCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  couponIconImg: {
    width: 34,
    height: 34,
    borderRadius: 6,
  },
  cardTitleCol: {
    flex: 1,
  },
  couponTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 15.5,
    color: '#111827',
  },
  useCodeLine: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 13,
    color: '#4B5563',
    marginTop: 2,
  },
  useCodeBold: {
    fontFamily: 'PlusJakartaSans-Bold',
    color: '#1F2937',
  },
  applyBtn: {
    borderWidth: 1,
    borderColor: '#227E1B',
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 10,
  },
  applyBtnText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13.5,
    color: '#227E1B',
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  applyBtnDisabled: {
    backgroundColor: '#E5E7EB',
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 10,
  },
  applyBtnDisabledText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13.5,
    color: '#9CA3AF',
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  removeBtn: {
    borderWidth: 1,
    borderColor: '#DC2626',
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  removeBtnText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13,
    color: '#DC2626',
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  dashedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
    height: 14,
  },
  notchLeft: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#F4F6F9',
    marginLeft: -6,
    borderRightWidth: 1,
    borderColor: '#E5E7EB',
  },
  dashedLine: {
    flex: 1,
    height: 1,
    borderTopWidth: 1,
    borderColor: '#E5E7EB',
    borderStyle: 'dashed',
  },
  notchRight: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#F4F6F9',
    marginRight: -6,
    borderLeftWidth: 1,
    borderColor: '#E5E7EB',
  },
  pointsWrap: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 14,
    gap: 7,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  bulletDot: {
    fontSize: 14,
    lineHeight: 19,
    color: '#374151',
  },
  bulletText: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 12.5,
    lineHeight: 18.5,
    color: '#4B5563',
  },
  readMoreBtn: {
    paddingTop: 2,
    alignSelf: 'flex-start',
  },
  readMoreText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: '#4B5563',
    textDecorationLine: 'underline',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 14.5,
    color: '#0F172A',
    marginTop: 10,
  },
  emptySub: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
  },
  modalCheckCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#227E1B',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  modalCodeTag: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 11.5,
    color: '#227E1B',
    letterSpacing: 0.8,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 8,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  modalTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 19,
    color: '#0F172A',
    textAlign: 'center',
  },
  modalSubtitle: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 20,
  },
  modalSavedHighlight: {
    fontFamily: 'PlusJakartaSans-Bold',
    color: '#227E1B',
  },
  modalAwesomeBtn: {
    width: '100%',
    backgroundColor: '#227E1B',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalAwesomeText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 14.5,
    color: '#FFFFFF',
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
});
