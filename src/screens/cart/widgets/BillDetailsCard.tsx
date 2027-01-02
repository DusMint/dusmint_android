import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BillSummary } from '../data/cartData';
import { InstamartColors } from '../../../ui/theme/instamartTheme';
import { AppTypography, AppTextColors } from '../../../ui/theme/appTypography';

interface Props {
  bill: BillSummary;
  appliedCouponCode?: string | null;
  couponDiscountPaise?: number;
  onAddTipPress?: () => void;
}

export const BillDetailsCard: React.FC<Props> = ({
  bill,
  appliedCouponCode,
  couponDiscountPaise = 0,
}) => {
  const itemTotalRupees = (bill.itemTotalPaise / 100).toFixed(0);
  const itemMrpRupees = (bill.itemMrpPaise / 100).toFixed(0);
  const handlingFeeRupees = (bill.handlingFeePaise / 100).toFixed(0);
  const partnerFeeRupees = (bill.partnerFeePaise / 100).toFixed(0);
  const deliveryFeeRupees = (bill.deliveryFeePaise / 100).toFixed(0);
  const tipRupees = (bill.tipPaise / 100).toFixed(0);
  const grandTotalRupees = (bill.grandTotalPaise / 100).toFixed(0);
  const neededForFreeDelivery = (bill.amountNeededForFreeDeliveryPaise / 100).toFixed(0);

  return (
    <View style={styles.card}>
      <Text style={styles.caption}>Bill Details</Text>
      <View style={styles.headerDivider} />

      {/* 1. Item Total */}
      <View style={styles.row}>
        <View style={styles.labelWithIcon}>
          <Ionicons name="receipt-outline" size={15} color="#475569" />
          <Text style={styles.label}>Item Total</Text>
        </View>
        <View style={styles.valueRow}>
          {bill.itemMrpPaise > bill.itemTotalPaise && (
            <Text style={styles.strikethrough}>₹{itemMrpRupees}</Text>
          )}
          <Text style={styles.boldValue}>₹{itemTotalRupees}</Text>
        </View>
      </View>

      {/* 2. Handling Charge */}
      {bill.handlingFeePaise > 0 && (
        <View style={styles.row}>
          <View style={styles.labelWithIcon}>
            <Ionicons name="bag-handle-outline" size={15} color="#475569" />
            <Text style={styles.label}>Handling Charge</Text>
          </View>
          <View style={styles.valueRow}>
            <Text style={styles.strikethrough}>₹15</Text>
            <Text style={styles.boldValue}>₹{handlingFeeRupees}</Text>
          </View>
        </View>
      )}

      {/* 3. Small Cart Fee (if any) */}
      {bill.smallCartFeePaise > 0 ? (
        <View style={styles.columnRow}>
          <View style={styles.row}>
            <View style={styles.labelWithIcon}>
              <Ionicons name="basket-outline" size={15} color="#475569" />
              <Text style={styles.label}>Small Cart Fee</Text>
            </View>
            <Text style={styles.boldValue}>
              ₹{(bill.smallCartFeePaise / 100).toFixed(0)}
            </Text>
          </View>
          <Text style={styles.subCaption}>No small cart fee on orders above ₹49</Text>
        </View>
      ) : null}

      <View style={styles.divider} />

      {/* 5. Delivery Partner Fee */}
      {bill.partnerFeePaise > 0 && (
        <View style={styles.row}>
          <View style={styles.labelWithIcon}>
            <Ionicons name="person-outline" size={15} color="#475569" />
            <Text style={styles.label}>Delivery Partner Fee</Text>
          </View>
          <Text style={styles.boldValue}>₹{partnerFeeRupees}</Text>
        </View>
      )}

      {/* 6. Delivery Charge */}
      <View style={styles.columnRow}>
        <View style={styles.row}>
          <View style={styles.labelWithIcon}>
            <Ionicons name="bicycle-outline" size={15} color="#475569" />
            <Text style={styles.label}>Delivery Charge</Text>
          </View>
          {bill.isFreeDelivery ? (
            <View style={styles.valueRow}>
              <Text style={styles.strikethrough}>₹35</Text>
              <Text style={[styles.freeText, { color: '#047A36' }]}>FREE</Text>
            </View>
          ) : (
            <Text style={styles.boldValue}>₹{deliveryFeeRupees}</Text>
          )}
        </View>
        {!bill.isFreeDelivery ? (
          <Text style={[styles.subCaption, { color: '#EC4899' }]}>
            Shop for ₹{neededForFreeDelivery} more to get FREE delivery
          </Text>
        ) : (
          <View style={styles.sparkleRow}>
            <Ionicons name="sparkles" size={12} color="#EC4899" />
            <Text style={[styles.subCaption, { color: '#EC4899', marginTop: 0 }]}>
              Special offer for you
            </Text>
          </View>
        )}
      </View>

      {/* 6.5 Zero-Fee Promise Rows */}
      <View style={styles.row}>
        <View style={styles.labelWithIcon}>
          <Ionicons name="apps-outline" size={15} color="#475569" />
          <Text style={[styles.label, { color: '#0F172A', textDecorationLine: 'line-through' }]}>Platform fees</Text>
        </View>
        <Text style={styles.label}>Not on Dusmint</Text>
      </View>

      <View style={styles.row}>
        <View style={styles.labelWithIcon}>
          <Ionicons name="cube-outline" size={15} color="#475569" />
          <Text style={[styles.label, { color: '#0F172A', textDecorationLine: 'line-through' }]}>Packaging Fees</Text>
        </View>
        <Text style={styles.label}>Zero. Always</Text>
      </View>

      {/* Coupon Discount */}
      {couponDiscountPaise > 0 && (
        <View style={styles.row}>
          <View style={styles.labelWithIcon}>
            <Ionicons name="pricetag-outline" size={15} color="#047A36" />
            <Text style={[styles.label, { color: '#047A36', fontFamily: 'PlusJakartaSans-SemiBold' }]}>
              Coupon ({appliedCouponCode || 'Applied'})
            </Text>
          </View>
          <Text style={[styles.boldValue, { color: '#047A36' }]}>
            -₹{Math.round(couponDiscountPaise / 100)}
          </Text>
        </View>
      )}

      <View style={styles.divider} />

      {/* 6. Grand Total (To Pay) */}
      <View style={styles.row}>
        <Text style={styles.toPayLabel}>To Pay</Text>
        <View style={styles.valueRow}>
          {bill.savingsPaise > 0 && (
            <Text style={styles.mrpToPay}>
              ₹{((bill.grandTotalPaise + bill.savingsPaise) / 100).toFixed(0)}
            </Text>
          )}
          <Text style={styles.toPayValue}>₹{grandTotalRupees}</Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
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
  caption: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 14,
    color: '#0F172A',
    marginBottom: 8,
  },
  headerDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginBottom: 6,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  columnRow: {
    paddingVertical: 2,
  },
  labelWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sparkleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  label: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: '#0F172A',
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  strikethrough: {
    ...AppTypography.mrpText,
    fontSize: 12,
  },
  boldValue: {
    ...AppTypography.priceText,
    fontSize: 13,
  },
  freeText: {
    ...AppTypography.badgeText,
    fontSize: 13,
    color: '#1B9A5B',
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  subCaption: {
    ...AppTypography.cardMeta,
    fontSize: 10,
    marginTop: -2,
    marginBottom: 4,
    lineHeight: 13,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  linkText: {
    ...AppTypography.buttonText,
    fontSize: 13,
    color: InstamartColors.accentBlue,
  },
  divider: {
    height: 1,
    backgroundColor: '#EEEEEE',
    marginVertical: 6,
  },
  toPayLabel: {
    ...AppTypography.cardMetaStrong,
    fontSize: 14,
  },
  mrpToPay: {
    ...AppTypography.mrpText,
    fontSize: 13,
  },
  toPayValue: {
    ...AppTypography.cardTitle,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
});

