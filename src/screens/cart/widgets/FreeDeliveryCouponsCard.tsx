import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface Props {
  itemTotalPaise: number;
  freeDeliveryThresholdPaise: number;
  appliedCouponCode?: string | null;
  couponDiscountPaise?: number;
  onPressSeeAllCoupons: () => void;
  onRemoveCoupon?: () => void;
  onPressAddMore?: () => void;
}

export const FreeDeliveryCouponsCard: React.FC<Props> = ({
  itemTotalPaise,
  freeDeliveryThresholdPaise,
  appliedCouponCode,
  couponDiscountPaise = 0,
  onPressSeeAllCoupons,
  onRemoveCoupon,
  onPressAddMore,
}) => {
  const isFreeDelivery = itemTotalPaise >= freeDeliveryThresholdPaise;
  const neededRupees = Math.max(
    0,
    Math.ceil((freeDeliveryThresholdPaise - itemTotalPaise) / 100)
  );
  const progress = Math.min(1, Math.max(0, itemTotalPaise / freeDeliveryThresholdPaise));

  const progressAnim = useRef(new Animated.Value(progress)).current;
  const iconTransitionAnim = useRef(new Animated.Value(isFreeDelivery ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: progress,
      duration: 350,
      useNativeDriver: false,
    }).start();
  }, [progress, progressAnim]);

  useEffect(() => {
    Animated.spring(iconTransitionAnim, {
      toValue: isFreeDelivery ? 1 : 0,
      friction: 6,
      tension: 80,
      useNativeDriver: true,
    }).start();
  }, [isFreeDelivery, iconTransitionAnim]);

  const scootyScale = iconTransitionAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0],
  });
  const scootyOpacity = iconTransitionAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 0, 0],
  });
  const tickScale = iconTransitionAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.2, 1.15, 1],
  });
  const tickOpacity = iconTransitionAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, 1, 1],
  });

  const barWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={styles.card}>
      {/* Top: Free Delivery Progress */}
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={!isFreeDelivery ? onPressAddMore : undefined}
        disabled={isFreeDelivery || !onPressAddMore}
        style={styles.topSection}
      >
        <View style={styles.iconBox}>
          <Animated.View
            style={[
              styles.iconLayer,
              { opacity: scootyOpacity, transform: [{ scale: scootyScale }] },
            ]}
          >
            <Ionicons name="bicycle" size={22} color="#EC4899" />
          </Animated.View>
          <Animated.View
            style={[
              styles.iconLayer,
              { opacity: tickOpacity, transform: [{ scale: tickScale }] },
            ]}
          >
            <Ionicons name="checkmark-circle" size={24} color="#EC4899" />
          </Animated.View>
        </View>

        <View style={styles.textCol}>
          <Text style={styles.titleText}>
            {isFreeDelivery ? 'Yay! You got FREE Delivery' : 'Get FREE delivery'}
          </Text>
          <View style={styles.subRow}>
            <Text style={styles.subText}>
              {isFreeDelivery
                ? 'No coupon needed'
                : `Add products worth ₹${neededRupees} more`}
            </Text>
            <Ionicons name="chevron-forward" size={13} color="#475569" />
          </View>

          {/* Hot Pink Progress Bar */}
          <View style={styles.progressTrack}>
            <Animated.View style={[styles.progressFill, { width: barWidth }]} />
          </View>
        </View>
      </TouchableOpacity>

      <View style={styles.divider} />

      {/* Bottom: Applied Coupon Bar OR See all coupons */}
      {appliedCouponCode && couponDiscountPaise > 0 ? (
        <View style={styles.appliedCouponRow}>
          <View style={styles.appliedLeft}>
            <View style={styles.appliedBadgeWrap}>
              <View style={styles.appliedBadge}>
                <Ionicons name="checkmark" size={13} color="#FFFFFF" />
              </View>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.appliedTitle} numberOfLines={1}>
                {appliedCouponCode} applied
              </Text>
              <Text style={styles.appliedSub} numberOfLines={1}>
                Saving ₹{Math.round(couponDiscountPaise / 100)} on this order
              </Text>
            </View>
          </View>

          <View style={styles.appliedActions}>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={onPressSeeAllCoupons}
              style={styles.changeCouponBtn}
            >
              <Text style={styles.changeCouponText}>Change</Text>
            </TouchableOpacity>
            {onRemoveCoupon && (
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={onRemoveCoupon}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={styles.deleteCouponBtn}
              >
                <Ionicons name="trash-outline" size={17} color="#0F172A" />
              </TouchableOpacity>
            )}
          </View>
        </View>
      ) : (
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={onPressSeeAllCoupons}
          style={styles.couponsRow}
        >
          <Text style={styles.couponsText}>See all coupons</Text>
          <Ionicons name="chevron-forward" size={16} color="#0F172A" />
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    marginHorizontal: 12,
    marginTop: 12,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 2,
  },
  topSection: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    backgroundColor: '#FDF2F8',
    gap: 12,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  iconLayer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
  },
  titleText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13.5,
    color: '#EC4899',
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
    gap: 2,
  },
  subText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#334155',
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: '#FBCFE8',
    marginTop: 8,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#EC4899',
    borderRadius: 2,
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
  },
  couponsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    gap: 4,
  },
  couponsText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 13,
    color: '#0F172A',
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  appliedCouponRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 14,
    backgroundColor: '#F0FDF4',
    gap: 12,
  },
  appliedLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  appliedBadgeWrap: {
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appliedBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#047A36',
    alignItems: 'center',
    justifyContent: 'center',
  },
  appliedTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13.5,
    color: '#047A36',
  },
  appliedSub: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#15803D',
    marginTop: 2,
  },
  appliedActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  changeCouponBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  changeCouponText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 12.5,
    color: '#047A36',
    textDecorationLine: 'underline',
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  deleteCouponBtn: {
    padding: 4,
  },
});
