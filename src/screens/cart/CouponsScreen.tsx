import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { dusmintApi, DusmintCoupon } from '@dusmint/api-client';
import { useCartStore } from '../../state/useCartStore';
import { subscribeDusmintCoupons } from '../../services/realtimeCoupons';

function isCouponVisible(c: any): boolean {
  if (!c || c.is_deleted || !c.is_active) return false;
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

export const CouponsScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const totalPaise = useCartStore((s) => s.getTotalPaise());
  const appliedCoupon = useCartStore((s) => s.appliedCoupon);
  const applyCoupon = useCartStore((s) => s.applyCoupon);
  const removeCoupon = useCartStore((s) => s.removeCoupon);

  const [couponInput, setCouponInput] = useState('');
  const [coupons, setCoupons] = useState<DusmintCoupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const isCouponValidLength = couponInput.length >= 4 && couponInput.length <= 12;

  const loadCoupons = useCallback(async () => {
    try {
      const list = await dusmintApi.getAvailableCoupons();
      setCoupons(list);
    } catch {
      // Keep current list on transient network error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCoupons();
  }, [loadCoupons]);

  // Live WebSocket subscription: no manual refresh needed when admin creates/toggles/deletes
  useEffect(() => {
    return subscribeDusmintCoupons(
      (evt) => {
        const incoming = evt.coupon as DusmintCoupon;
        if (!incoming?.id) return;

        setCoupons((prev) => {
          if (evt.action === 'deleted' || !isCouponVisible(incoming)) {
            return prev.filter((c) => c.id !== incoming.id && c.code !== incoming.code);
          }
          const exists = prev.some((c) => c.id === incoming.id);
          if (exists) {
            return prev.map((c) => (c.id === incoming.id ? { ...c, ...incoming } : c));
          }
          return [incoming, ...prev];
        });

        const currentApplied = useCartStore.getState().appliedCoupon;
        if (
          currentApplied &&
          (currentApplied.id === incoming.id || currentApplied.code === incoming.code) &&
          (evt.action === 'deleted' || !isCouponVisible(incoming))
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
    const cleaned = text.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 12);
    setCouponInput(cleaned);
    if (statusMessage) setStatusMessage(null);
  };

  const handleApplyCouponCode = async (codeToApply: string) => {
    if (!codeToApply || checking) return;
    setChecking(true);
    setStatusMessage(null);
    try {
      const res = await dusmintApi.validateCoupon(codeToApply, totalPaise);
      if (res?.valid && res.coupon) {
        applyCoupon(res.coupon);
        setStatusMessage({
          type: 'success',
          text: res.message || `${res.coupon.code} applied!`,
        });
        setTimeout(() => {
          navigation.goBack();
        }, 350);
      } else {
        setStatusMessage({
          type: 'error',
          text: res?.message || `"${codeToApply}" is not valid or has expired.`,
        });
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        `"${codeToApply}" is not valid or has expired.`;
      setStatusMessage({ type: 'error', text: msg });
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
            maxLength={12}
            style={styles.input}
          />
          <TouchableOpacity
            onPress={() => handleApplyCouponCode(couponInput)}
            disabled={!isCouponValidLength || checking}
            activeOpacity={0.75}
            style={styles.checkBtn}
          >
            {checking ? (
              <ActivityIndicator size="small" color="#047A36" />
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
          <View
            style={[
              styles.statusBanner,
              statusMessage.type === 'success' && styles.statusBannerSuccess,
            ]}
          >
            <Ionicons
              name={statusMessage.type === 'success' ? 'checkmark-circle-outline' : 'information-circle-outline'}
              size={16}
              color={statusMessage.type === 'success' ? '#047A36' : '#B45309'}
            />
            <Text
              style={[
                styles.statusText,
                statusMessage.type === 'success' && styles.statusTextSuccess,
              ]}
            >
              {statusMessage.text}
            </Text>
          </View>
        )}

        {/* Existing Coupons Section */}
        <Text style={styles.sectionTitle}>AVAILABLE COUPONS</Text>
        {loading ? (
          <View style={styles.emptyCard}>
            <ActivityIndicator size="small" color="#047A36" />
            <Text style={styles.emptySub}>Loading available coupons...</Text>
          </View>
        ) : coupons.length > 0 ? (
          coupons.map((coupon) => {
            const isApplied = appliedCoupon?.code === coupon.code;
            const minOrderPaise = Math.round(Number(coupon.min_order_rupees || 0) * 100);
            const neededRupees = Math.max(0, Math.ceil((minOrderPaise - totalPaise) / 100));
            const meetsMin = neededRupees <= 0;

            return (
              <View
                key={coupon.id || coupon.code}
                style={[styles.couponCard, isApplied && styles.couponCardApplied]}
              >
                <View style={styles.couponTopRow}>
                  <View style={styles.codePill}>
                    <Text style={styles.couponCode}>{coupon.code}</Text>
                  </View>

                  {isApplied ? (
                    <TouchableOpacity
                      onPress={() => removeCoupon()}
                      activeOpacity={0.75}
                      style={styles.removeBtn}
                    >
                      <Text style={styles.removeBtnText}>REMOVE</Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      onPress={() => handleApplyCouponCode(coupon.code)}
                      disabled={!meetsMin || checking}
                      activeOpacity={0.75}
                      style={styles.applyBtn}
                    >
                      <Text
                        style={[
                          styles.applyBtnText,
                          !meetsMin && styles.applyBtnTextDisabled,
                        ]}
                      >
                        APPLY
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                <Text style={styles.couponTitle}>{formatOfferHeadline(coupon)}</Text>
                {coupon.description ? (
                  <Text style={styles.couponDesc}>{coupon.description}</Text>
                ) : null}
                {!meetsMin ? (
                  <Text style={styles.minOrderHint}>
                    Add items worth ₹{neededRupees} more to unlock
                  </Text>
                ) : Number(coupon.min_order_rupees || 0) > 0 ? (
                  <Text style={styles.minOrderOk}>
                    Min order ₹{Number(coupon.min_order_rupees)} met
                  </Text>
                ) : null}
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
    color: '#047A36',
    letterSpacing: 0.4,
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
  statusBannerSuccess: {
    backgroundColor: '#ECFDF5',
  },
  statusText: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: '#92400E',
  },
  statusTextSuccess: {
    color: '#047A36',
  },
  sectionTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 11.5,
    color: '#64748B',
    letterSpacing: 0.8,
    marginTop: 22,
    marginBottom: 10,
  },
  couponCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  couponCardApplied: {
    borderColor: '#047A36',
    backgroundColor: '#F0FDF4',
  },
  couponTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  codePill: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  couponCode: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13,
    color: '#047A36',
    letterSpacing: 0.5,
  },
  applyBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  applyBtnText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13,
    color: '#047A36',
    letterSpacing: 0.4,
  },
  applyBtnTextDisabled: {
    color: '#94A3B8',
  },
  removeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  removeBtnText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 12.5,
    color: '#DC2626',
    letterSpacing: 0.3,
  },
  couponTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 14,
    color: '#0F172A',
    marginTop: 8,
  },
  couponDesc: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 3,
  },
  minOrderHint: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11.5,
    color: '#B45309',
    marginTop: 6,
  },
  minOrderOk: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11.5,
    color: '#047A36',
    marginTop: 6,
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
});
