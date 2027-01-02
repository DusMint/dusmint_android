import React from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ShopBasketOption } from '../../../services/shopBasketRanker';
import type { StorePriceOption } from '../../../services/voicePriceComparator';
import { useCartStore } from '../../../state/useCartStore';
import type { RealtimeItemFlag } from '../../../state/useVoiceAssistantStore';
import { AppTextColors, AppTypography } from '../../../ui/theme/appTypography';

interface Props {
  baskets: ShopBasketOption[];
  realtimeFlags?: Record<string, RealtimeItemFlag>;
  onAddAllShop: (basket: ShopBasketOption) => void;
  onAddLine: (
    option: StorePriceOption,
    quantity: number,
    priceChangedSinceShown: boolean
  ) => void;
}

export const ShopBasketCard: React.FC<Props> = ({
  baskets,
  realtimeFlags = {},
  onAddAllShop,
  onAddLine,
}) => {
  const incrementItem = useCartStore((s) => s.incrementItem);
  const decrementItem = useCartStore((s) => s.decrementItem);
  const getItemQuantity = useCartStore((s) => s.getItemQuantity);

  if (baskets.length === 0) return null;

  return (
    <View style={styles.wrapper}>
      <Text style={styles.sectionTitle}>Store Basket Comparison</Text>
      {baskets.slice(0, 3).map((basket, idx) => {
        const isPrimary = idx === 0;
        const anyOos = basket.matchedLines.some((line) => {
          const f = realtimeFlags[line.option.item.id];
          return Boolean(f?.isOutOfStock || line.option.item.isInStock === false);
        });
        const bannerText = basket.isCartShop
          ? `Current Cart Shop: ${basket.storeName} • Total ₹${basket.totalRupees}`
          : basket.hasAllItems
          ? `Lowest Basket: ${basket.storeName} • Total ₹${basket.totalRupees}`
          : `${basket.storeName} • ${basket.matchedCount}/${basket.totalRequestedCount} items • ₹${basket.totalRupees}`;

        return (
          <View
            key={basket.vendorId}
            style={[styles.card, isPrimary && styles.primaryCard]}
          >
            <View style={styles.cardHeader}>
              <View style={styles.badgeRow}>
                {basket.badgeLabel && (
                  <View
                    style={[
                      styles.badgePill,
                      basket.isCartShop ? styles.cartShopPill : styles.lowestPill,
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        basket.isCartShop ? styles.cartShopText : styles.lowestText,
                      ]}
                    >
                      {basket.badgeLabel.toUpperCase()}
                    </Text>
                  </View>
                )}
                <Text style={styles.metaSubText}>
                  {basket.distanceKm} km • {basket.deliveryTimeMins} mins
                </Text>
              </View>
              <Text style={styles.headerBanner}>{bannerText}</Text>
            </View>

            {basket.matchedLines.map((line) => {
              const qty = getItemQuantity(line.option.item.id);
              const flag = realtimeFlags[line.option.item.id];
              const isOos = Boolean(flag?.isOutOfStock || line.option.item.isInStock === false);
              const priceChanged = Boolean(flag?.priceChangedSinceShown);

              return (
                <View key={`${basket.vendorId}-${line.option.item.id}`} style={styles.lineRow}>
                  <View style={styles.lineInfo}>
                    <Text style={styles.lineName} numberOfLines={1}>
                      {line.option.item.nameEn}
                    </Text>
                    <Text style={styles.lineMeta}>
                      {line.option.item.unit} ×{line.quantity} • {line.option.unitPriceDisplay}
                      {isOos ? ' • No longer available' : priceChanged ? ' • Price updated' : ''}
                    </Text>
                  </View>

                  <View style={styles.lineRight}>
                    <Text style={styles.linePrice}>
                      ₹{Math.round(line.lineTotalPaise / 100)}
                    </Text>
                    {isOos ? (
                      <View style={styles.oosBtn}>
                        <Text style={styles.oosBtnText}>OOS</Text>
                      </View>
                    ) : qty === 0 ? (
                      <TouchableOpacity
                        style={styles.lineAddBtn}
                        onPress={() => onAddLine(line.option, line.quantity, priceChanged)}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.lineAddText}>ADD</Text>
                      </TouchableOpacity>
                    ) : (
                      <View style={styles.qtyBox}>
                        <TouchableOpacity onPress={() => decrementItem(line.option.item.id)}>
                          <Ionicons name="remove" size={12} color="#FFFFFF" />
                        </TouchableOpacity>
                        <Text style={styles.qtyText}>{qty}</Text>
                        <TouchableOpacity onPress={() => incrementItem(line.option.item.id)}>
                          <Ionicons name="add" size={12} color="#FFFFFF" />
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                </View>
              );
            })}

            {basket.missingItems.length > 0 && (
              <View style={styles.missingRow}>
                <Ionicons name="information-circle-outline" size={13} color="#B45309" />
                <Text style={styles.missingText}>
                  Missing: {basket.missingItems.join(', ')}
                </Text>
              </View>
            )}

            <TouchableOpacity
              style={[styles.addAllBtn, anyOos && styles.addAllBtnDisabled]}
              disabled={anyOos}
              onPress={() => onAddAllShop(basket)}
              activeOpacity={0.85}
            >
              <Text style={styles.addAllText}>
                Add All ({basket.matchedLines.length}) • ₹{basket.totalRupees}
              </Text>
            </TouchableOpacity>
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    marginHorizontal: 16,
    marginVertical: 10,
    gap: 10,
  },
  sectionTitle: {
    ...AppTypography.cardTitle,
    fontSize: 14.5,
    color: AppTextColors.primary,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  primaryCard: {
    borderColor: '#10B981',
    borderWidth: 1.5,
  },
  cardHeader: {
    marginBottom: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  badgePill: {
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  cartShopPill: {
    backgroundColor: '#EDE9FE',
  },
  lowestPill: {
    backgroundColor: '#059669',
  },
  badgeText: {
    ...AppTypography.badgeText,
    fontSize: 10,
    letterSpacing: 0.4,
    lineHeight: 13,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  cartShopText: {
    color: '#6D28D9',
  },
  lowestText: {
    color: '#FFFFFF',
  },
  metaSubText: {
    ...AppTypography.cardMeta,
    fontSize: 11,
    color: '#6B7280',
  },
  headerBanner: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13.5,
    color: AppTextColors.primary,
  },
  lineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  lineInfo: {
    flex: 1,
    marginRight: 10,
  },
  lineName: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: AppTextColors.primary,
  },
  lineMeta: {
    ...AppTypography.cardMeta,
    fontSize: 11,
    color: '#6B7280',
    marginTop: 1,
  },
  lineRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  linePrice: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: AppTextColors.primary,
    fontVariant: ['tabular-nums'],
  },
  lineAddBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#059669',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  lineAddText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11,
    color: '#059669',
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  oosBtn: {
    backgroundColor: '#F3F4F6',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  oosBtnText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 10,
    color: '#9CA3AF',
    lineHeight: 13,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  qtyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#059669',
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 2,
    gap: 5,
  },
  qtyText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11.5,
    color: '#FFFFFF',
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  missingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
    marginTop: 6,
    gap: 6,
  },
  missingText: {
    ...AppTypography.cardMeta,
    fontSize: 11.5,
    color: '#B45309',
    flex: 1,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  addAllBtn: {
    marginTop: 10,
    backgroundColor: '#059669',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  addAllBtnDisabled: {
    backgroundColor: '#9CA3AF',
  },
  addAllText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13,
    color: '#FFFFFF',
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
});
