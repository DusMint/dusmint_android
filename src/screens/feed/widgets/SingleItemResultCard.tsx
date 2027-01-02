import React from 'react';
import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { CatalogueItem } from '../../../api-client/types';
import type { PriceComparisonResult, StorePriceOption } from '../../../services/voicePriceComparator';
import { useCartStore } from '../../../state/useCartStore';
import type { RealtimeItemFlag } from '../../../state/useVoiceAssistantStore';
import { AppTextColors, AppTypography } from '../../../ui/theme/appTypography';

interface Props {
  result: PriceComparisonResult;
  requestedQuantity?: number;
  realtimeFlags?: Record<string, RealtimeItemFlag>;
  onItemPress?: (item: CatalogueItem) => void;
  onAddOption: (
    option: StorePriceOption,
    quantity: number,
    priceChangedSinceShown: boolean
  ) => void;
}

export const SingleItemResultCard: React.FC<Props> = ({
  result,
  requestedQuantity = 1,
  realtimeFlags = {},
  onItemPress,
  onAddOption,
}) => {
  const { winner, competitors, totalStoresCount, productName } = result;
  const incrementItem = useCartStore((s) => s.incrementItem);
  const decrementItem = useCartStore((s) => s.decrementItem);
  const getItemQuantity = useCartStore((s) => s.getItemQuantity);

  const winnerQty = getItemQuantity(winner.item.id);
  const winnerFlag = realtimeFlags[winner.item.id];
  const winnerOutOfStock = Boolean(winnerFlag?.isOutOfStock || winner.item.isInStock === false);
  const winnerPriceChanged = Boolean(winnerFlag?.priceChangedSinceShown);

  return (
    <View style={styles.container}>
      <View style={styles.comparisonHeader}>
        <View style={styles.headerLeft}>
          <Text style={styles.comparisonTitle}>Best Price Match</Text>
          <Text style={styles.comparisonSubtitle}>
            Compared across {totalStoresCount} nearby {totalStoresCount === 1 ? 'store' : 'stores'}
          </Text>
        </View>
        <View style={styles.verifiedBadge}>
          <Ionicons name="shield-checkmark" size={13} color="#059669" />
          <Text style={styles.verifiedText}>Live Rates</Text>
        </View>
      </View>

      <TouchableOpacity
        style={[styles.winnerCard, winnerOutOfStock && styles.winnerCardDisabled]}
        activeOpacity={0.9}
        onPress={() => onItemPress?.(winner.item)}
      >
        <View style={styles.winnerBadgeRow}>
          {winnerOutOfStock ? (
            <View style={styles.oosBadge}>
              <Ionicons name="alert-circle" size={12} color="#FFFFFF" />
              <Text style={styles.oosBadgeText}>NO LONGER AVAILABLE</Text>
            </View>
          ) : (
            <View style={styles.lowestPriceBadge}>
              <Ionicons name="flash" size={12} color="#FFFFFF" />
              <Text style={styles.lowestPriceBadgeText}>LOWEST PRICE</Text>
            </View>
          )}
          {winnerPriceChanged && !winnerOutOfStock ? (
            <View style={styles.priceUpdatedPill}>
              <Text style={styles.priceUpdatedText}>Price Updated</Text>
            </View>
          ) : winner.savingsVsCompetitorRupees > 0 ? (
            <View style={styles.savingsPill}>
              <Text style={styles.savingsPillText}>
                Save ₹{winner.savingsVsCompetitorRupees}/{winner.unitPriceLabel}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.winnerContentRow}>
          <View style={styles.imageContainer}>
            {winner.item.photoUrl ? (
              <Image source={{ uri: winner.item.photoUrl }} style={styles.productImage} />
            ) : (
              <View style={styles.placeholderImage}>
                <Ionicons name="basket-outline" size={26} color="#9CA3AF" />
              </View>
            )}
          </View>

          <View style={styles.productDetails}>
            <Text style={styles.productName} numberOfLines={1}>
              {winner.item.nameEn || productName}
            </Text>
            <Text style={styles.unitText}>
              {winner.item.unit || '1 unit'}
              {requestedQuantity > 1 ? ` • Suggested ×${requestedQuantity}` : ''}
            </Text>

            <View style={styles.storeInfoRow}>
              <Ionicons name="storefront-outline" size={12} color="#6B7280" />
              <Text style={styles.storeNameText} numberOfLines={1}>
                {winner.storeName}
              </Text>
              <Text style={styles.bulletSeparator}>•</Text>
              <Ionicons name="time-outline" size={12} color="#059669" />
              <Text style={styles.deliveryTimeText}>{winner.deliveryTimeMins}m</Text>
            </View>

            <View style={styles.pricingRow}>
              <Text style={styles.priceCurrent}>₹{winner.priceRupees}</Text>
              {winner.mrpRupees !== undefined && winner.mrpRupees > winner.priceRupees && (
                <Text style={styles.priceMrp}>₹{winner.mrpRupees}</Text>
              )}
              {winner.discountPercent > 0 && (
                <View style={styles.discountBadge}>
                  <Text style={styles.discountText}>{winner.discountPercent}% OFF</Text>
                </View>
              )}
            </View>
            <Text style={styles.unitPriceText}>{winner.unitPriceDisplay}</Text>
          </View>

          <View style={styles.actionColumn}>
            {winnerOutOfStock ? (
              <View style={styles.disabledAddBtn}>
                <Text style={styles.disabledAddText}>UNAVAILABLE</Text>
              </View>
            ) : winnerQty === 0 ? (
              <TouchableOpacity
                style={styles.addButton}
                onPress={() => onAddOption(winner, requestedQuantity, winnerPriceChanged)}
                activeOpacity={0.8}
              >
                <Text style={styles.addButtonText}>ADD</Text>
                <Ionicons name="add" size={14} color="#059669" />
              </TouchableOpacity>
            ) : (
              <View style={styles.qtyContainer}>
                <TouchableOpacity
                  style={styles.qtyButton}
                  onPress={() => decrementItem(winner.item.id)}
                >
                  <Ionicons name="remove" size={13} color="#FFFFFF" />
                </TouchableOpacity>
                <Text style={styles.qtyText}>{winnerQty}</Text>
                <TouchableOpacity
                  style={styles.qtyButton}
                  onPress={() => incrementItem(winner.item.id)}
                >
                  <Ionicons name="add" size={13} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>

      {competitors.length > 0 && (
        <View style={styles.competitorsContainer}>
          <Text style={styles.competitorsHeaderTitle}>
            Other stores selling this item ({competitors.length})
          </Text>

          {competitors.map((comp, idx) => {
            const compQty = getItemQuantity(comp.item.id);
            const compFlag = realtimeFlags[comp.item.id];
            const compOos = Boolean(compFlag?.isOutOfStock || comp.item.isInStock === false);
            const compPriceChanged = Boolean(compFlag?.priceChangedSinceShown);

            return (
              <View key={comp.item.id || `comp-${idx}`} style={styles.competitorRow}>
                <View style={styles.compStoreInfo}>
                  <Text style={styles.compStoreName} numberOfLines={1}>
                    {comp.storeName}
                  </Text>
                  <Text style={styles.compMetaText}>
                    {comp.item.unit || '1 unit'} • {comp.distanceKm} km • {comp.deliveryTimeMins} mins
                    {compOos ? ' • Unavailable' : compPriceChanged ? ' • Price updated' : ''}
                  </Text>
                </View>

                <View style={styles.compPriceAndAction}>
                  <View style={styles.compPriceCol}>
                    <Text style={styles.compPrice}>₹{comp.priceRupees}</Text>
                    <Text style={styles.compUnitPrice}>{comp.unitPriceDisplay}</Text>
                  </View>

                  {compOos ? (
                    <View style={styles.compDisabledBtn}>
                      <Text style={styles.compDisabledText}>OOS</Text>
                    </View>
                  ) : compQty === 0 ? (
                    <TouchableOpacity
                      style={styles.compAddBtn}
                      onPress={() => onAddOption(comp, requestedQuantity, compPriceChanged)}
                    >
                      <Text style={styles.compAddBtnText}>ADD</Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={styles.compQtyBox}>
                      <TouchableOpacity onPress={() => decrementItem(comp.item.id)}>
                        <Ionicons name="remove" size={12} color="#111827" />
                      </TouchableOpacity>
                      <Text style={styles.compQtyNum}>{compQty}</Text>
                      <TouchableOpacity onPress={() => incrementItem(comp.item.id)}>
                        <Ionicons name="add" size={12} color="#111827" />
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginHorizontal: 16,
    marginVertical: 10,
  },
  comparisonHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  headerLeft: { flex: 1 },
  comparisonTitle: {
    ...AppTypography.cardTitle,
    fontSize: 15,
    color: AppTextColors.primary,
  },
  comparisonSubtitle: {
    ...AppTypography.cardMeta,
    fontSize: 11.5,
    color: AppTextColors.secondary,
    marginTop: 1,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    gap: 4,
  },
  verifiedText: {
    ...AppTypography.badgeText,
    fontSize: 11,
    color: '#059669',
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  winnerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#10B981',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  winnerCardDisabled: {
    borderColor: '#D1D5DB',
    opacity: 0.72,
  },
  winnerBadgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  lowestPriceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#059669',
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 6,
    gap: 4,
  },
  lowestPriceBadgeText: {
    ...AppTypography.badgeText,
    color: '#FFFFFF',
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 10,
    letterSpacing: 0.5,
    lineHeight: 13,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  oosBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DC2626',
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 6,
    gap: 4,
  },
  oosBadgeText: {
    ...AppTypography.badgeText,
    color: '#FFFFFF',
    fontSize: 10,
    letterSpacing: 0.4,
    lineHeight: 13,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  priceUpdatedPill: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 6,
    borderWidth: 0.5,
    borderColor: '#FCD34D',
  },
  priceUpdatedText: {
    ...AppTypography.badgeText,
    color: '#B45309',
    fontSize: 10.5,
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  savingsPill: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 6,
    borderWidth: 0.5,
    borderColor: '#FCD34D',
  },
  savingsPillText: {
    ...AppTypography.badgeText,
    color: '#B45309',
    fontSize: 11,
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  winnerContentRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  imageContainer: {
    width: 68,
    height: 68,
    borderRadius: 12,
    backgroundColor: '#F3F4F6',
    overflow: 'hidden',
  },
  productImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  placeholderImage: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  productDetails: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  productName: {
    ...AppTypography.cardTitle,
    fontSize: 14.5,
    color: AppTextColors.primary,
  },
  unitText: {
    ...AppTypography.cardMeta,
    fontSize: 12,
    color: AppTextColors.secondary,
    marginTop: 1,
  },
  storeInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
    gap: 4,
  },
  storeNameText: {
    ...AppTypography.cardMeta,
    fontSize: 11,
    color: '#4B5563',
    maxWidth: 110,
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  bulletSeparator: {
    fontSize: 10,
    color: '#9CA3AF',
  },
  deliveryTimeText: {
    ...AppTypography.cardMetaStrong,
    fontSize: 11,
    color: '#059669',
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  pricingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 5,
    gap: 6,
  },
  priceCurrent: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 16,
    color: '#111827',
    fontVariant: ['tabular-nums'],
  },
  unitPriceText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11,
    color: '#059669',
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  priceMrp: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#9CA3AF',
    textDecorationLine: 'line-through',
    fontVariant: ['tabular-nums'],
  },
  discountBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
  },
  discountText: {
    ...AppTypography.badgeText,
    fontSize: 9.5,
    color: '#15803D',
    lineHeight: 13,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  actionColumn: {
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#059669',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 2,
  },
  addButtonText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#059669',
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  disabledAddBtn: {
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  disabledAddText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 10,
    color: '#9CA3AF',
    lineHeight: 13,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  qtyContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#059669',
    borderRadius: 8,
    paddingHorizontal: 4,
    paddingVertical: 3,
    gap: 6,
  },
  qtyButton: { padding: 3 },
  qtyText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: '#FFFFFF',
    minWidth: 16,
    textAlign: 'center',
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  competitorsContainer: {
    marginTop: 10,
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  competitorsHeaderTitle: {
    ...AppTypography.sectionLabel,
    fontSize: 10.5,
    color: '#6B7280',
    marginBottom: 6,
  },
  competitorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 7,
    borderBottomWidth: 0.5,
    borderBottomColor: '#E5E7EB',
  },
  compStoreInfo: { flex: 1, marginRight: 8 },
  compStoreName: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: AppTextColors.primary,
  },
  compMetaText: {
    ...AppTypography.cardMeta,
    fontSize: 11,
    color: '#6B7280',
    marginTop: 2,
  },
  compPriceAndAction: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  compPriceCol: { alignItems: 'flex-end' },
  compPrice: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13.5,
    color: AppTextColors.primary,
    fontVariant: ['tabular-nums'],
  },
  compUnitPrice: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 10,
    color: '#6B7280',
  },
  compAddBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  compAddBtnText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 10.5,
    color: '#374151',
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  compDisabledBtn: {
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  compDisabledText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 10,
    color: '#9CA3AF',
    lineHeight: 13,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  compQtyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 6,
    paddingHorizontal: 4,
    paddingVertical: 2,
    gap: 4,
  },
  compQtyNum: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11,
    color: '#111827',
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
});
