import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { VendorShop } from '../../../api-client/types';
import { useWishlistStore } from '../../../state/useWishlistStore';
import { AppTypography, AppTextColors } from '../../../ui/theme/appTypography';
import { StoreShowcaseTokens } from '../../../ui/theme/instamartTheme';

interface Props {
  shop: VendorShop;
  onPress: (shop: VendorShop) => void;
  highlightItemLabel?: string;
  highlightItemPriceRupees?: number;
  highlightItemImageUrl?: string;
  startingPriceRupees?: number;
  isClosedMuted?: boolean;
}

export const ZomatoShopCard: React.FC<Props> = ({
  shop,
  onPress,
  highlightItemLabel,
  highlightItemPriceRupees,
  highlightItemImageUrl,
  startingPriceRupees,
  isClosedMuted = false,
}) => {
  const isWishlisted = useWishlistStore((s) => s.isShopWishlisted(shop.id));
  const toggleShop = useWishlistStore((s) => s.toggleShop);
  const [heroImageFailed, setHeroImageFailed] = useState(false);

  const handleBookmark = (e: any) => {
    e.stopPropagation();
    toggleShop({
      id: shop.id,
      shopName: shop.shopName,
      areaName: shop.areaName,
      distanceKm: shop.distanceKm,
      deliveryTimeMins: shop.deliveryTimeMins,
      score: shop.score,
      ratingCount: shop.ratingCount,
      bannerPhotoUrl: shop.bannerPhotoUrl,
      category: shop.category,
      address: (shop as any).address || shop.areaName,
      isOpen: shop.isOpen,
    });
  };

  const heroUri = highlightItemImageUrl || shop.bannerPhotoUrl || null;
  const muted = isClosedMuted || !shop.isOpen;

  const realRating =
    typeof shop.score === 'number' && Number.isFinite(shop.score) && shop.score > 0
      ? Number(shop.score).toFixed(1)
      : null;
  const realRatingCount =
    typeof shop.ratingCount === 'number' && Number.isFinite(shop.ratingCount) && shop.ratingCount > 0
      ? shop.ratingCount
      : null;

  const distanceText =
    typeof shop.distanceKm === 'number' && Number.isFinite(shop.distanceKm) && shop.distanceKm >= 0
      ? `${shop.distanceKm.toFixed(1)} km`
      : null;
  const deliveryTimeText =
    typeof shop.deliveryTimeMins === 'number' &&
      Number.isFinite(shop.deliveryTimeMins) &&
      shop.deliveryTimeMins > 0
      ? `${Math.round(shop.deliveryTimeMins)} mins`
      : null;

  return (
    <TouchableOpacity
      style={[styles.cardContainer, muted && styles.cardMuted]}
      onPress={() => onPress(shop)}
      activeOpacity={0.92}
    >
      {/* 1. Hero Store Image */}
      <View style={styles.imageContainer}>
        {heroUri && !heroImageFailed ? (
          <Image
            source={{ uri: heroUri }}
            style={[styles.heroImage, muted && styles.heroImageMuted]}
            resizeMode="cover"
            onError={() => setHeroImageFailed(true)}
          />
        ) : (
          <View style={[styles.heroFallback, muted && styles.heroImageMuted]}>
            <Ionicons
              name="storefront-outline"
              size={34}
              color={StoreShowcaseTokens.textMuted}
            />
          </View>
        )}

        {/* Matched Produce Highlight Pill */}
        {highlightItemLabel ? (
          <View style={styles.itemMatchPill}>
            <Text style={styles.itemMatchText} numberOfLines={1}>
              {highlightItemLabel}
              {highlightItemPriceRupees !== undefined
                ? ` · ₹${highlightItemPriceRupees}`
                : ''}
            </Text>
          </View>
        ) : null}

        {/* Minimal Heart / Favorite Action */}
        <TouchableOpacity
          style={styles.bookmarkButton}
          onPress={handleBookmark}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={
            isWishlisted ? 'Remove shop from favorites' : 'Save shop to favorites'
          }
        >
          <Ionicons
            name={isWishlisted ? 'heart' : 'heart-outline'}
            size={17}
            color={isWishlisted ? '#EF4444' : StoreShowcaseTokens.white}
          />
        </TouchableOpacity>

        {/* Open / Closed Status Tag */}
        {!shop.isOpen && (
          <View style={styles.closedOverlay}>
            <Text style={styles.closedText}>CLOSED</Text>
          </View>
        )}
      </View>

      {/* 2. Shop Details Body */}
      <View style={styles.contentBody}>
        {/* Row 1: Shop Name (Left) & Real Rating (Right, only if score > 0) */}
        <View style={styles.headerRow}>
          <Text
            style={[styles.shopName, muted && styles.mutedText]}
            numberOfLines={1}
          >
            {shop.shopName}
          </Text>
          {realRating ? (
            <View style={styles.ratingInline}>
              <View
                style={[
                  styles.ratingCircle,
                  muted && styles.ratingCircleMuted,
                ]}
              >
                <Ionicons
                  name="star"
                  size={9}
                  color={StoreShowcaseTokens.white}
                />
              </View>
              <Text style={[styles.ratingScore, muted && styles.mutedText]}>
                {realRating}
              </Text>
              {realRatingCount ? (
                <Text style={styles.ratingCount}>({realRatingCount})</Text>
              ) : null}
            </View>
          ) : null}
        </View>

        {/* Row 2: Real Distance + Delivery ETA (only existing segments) */}
        {distanceText || deliveryTimeText ? (
          <View style={styles.ratingAndSpeedRow}>
            {distanceText ? (
              <Text style={styles.distanceText}>{distanceText}</Text>
            ) : null}
            {distanceText && deliveryTimeText ? (
              <Text style={styles.bulletSeparator}>•</Text>
            ) : null}
            {deliveryTimeText ? (
              <Text
                style={[
                  styles.deliveryTimeText,
                  muted && styles.mutedText,
                ]}
              >
                {deliveryTimeText}
              </Text>
            ) : null}
          </View>
        ) : null}

        {/* Row 3 (Optional): Starting Price Row */}
        {startingPriceRupees !== undefined ? (
          <View style={styles.startingPriceRow}>
            <Ionicons
              name="pricetag"
              size={13}
              color={
                muted
                  ? StoreShowcaseTokens.disabledText
                  : StoreShowcaseTokens.primaryGreen
              }
              style={{ marginRight: 5 }}
            />
            <Text style={styles.startingPriceText}>
              Items from ₹{startingPriceRupees}
            </Text>
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    backgroundColor: StoreShowcaseTokens.cardSurface,
    borderRadius: StoreShowcaseTokens.cardRadius,
    marginHorizontal: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: StoreShowcaseTokens.cardBorder,
    shadowColor: StoreShowcaseTokens.cardShadowColor,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
    overflow: 'hidden',
  },
  cardMuted: {
    opacity: 0.82,
    borderColor: StoreShowcaseTokens.closedBorder,
  },
  imageContainer: {
    width: '100%',
    height: 176,
    position: 'relative',
    backgroundColor: StoreShowcaseTokens.imagePlaceholder,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroFallback: {
    width: '100%',
    height: '100%',
    backgroundColor: StoreShowcaseTokens.imagePlaceholder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroImageMuted: {
    opacity: 0.62,
  },
  itemMatchPill: {
    position: 'absolute',
    top: 12,
    left: 12,
    maxWidth: '72%',
    backgroundColor: 'rgba(15, 23, 42, 0.82)',
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  itemMatchText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 12,
    color: '#FFFFFF',
    flexShrink: 1,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  topBadgePill: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: '#DCFCE7',
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },
  topBadgeText: {
    ...AppTypography.badgeText,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  bookmarkButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(28, 28, 28, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closedOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(28, 28, 28, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closedText: {
    ...AppTypography.sectionLabel,
    color: '#FFFFFF',
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  contentBody: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 4,
  },
  shopName: {
    ...AppTypography.cardTitle,
    flex: 1,
    marginRight: 10,
  },
  mutedText: {
    color: '#64748B',
  },
  locationContainer: {
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  distanceText: {
    ...AppTypography.cardMetaStrong,
    fontVariant: ['tabular-nums'],
  },
  areaText: {
    ...AppTypography.cardMeta,
    marginTop: 1,
    maxWidth: 110,
  },
  ratingAndSpeedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
  },
  ratingInline: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  ratingCircle: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: StoreShowcaseTokens.primaryGreen,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  ratingCircleMuted: {
    backgroundColor: StoreShowcaseTokens.closedEyebrow,
  },
  ratingScore: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 12.5,
    color: StoreShowcaseTokens.textPrimary,
    fontVariant: ['tabular-nums'],
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  ratingCount: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: StoreShowcaseTokens.textSecondary,
    marginLeft: 3,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  bulletSeparator: {
    fontSize: 12.5,
    color: StoreShowcaseTokens.textSecondary,
    marginHorizontal: 6,
  },
  speedInline: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  deliveryTimeText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: StoreShowcaseTokens.textSecondary,
  },
  startingPriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 7,
    borderTopWidth: 1,
    borderTopColor: StoreShowcaseTokens.cardBorder,
  },
  startingPriceText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: StoreShowcaseTokens.textTertiary,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  minOrderText: {
    ...AppTypography.cardMeta,
  },
  pipeSeparator: {
    fontSize: 11,
    color: AppTextColors.tertiary,
    marginHorizontal: 6,
  },
  categoriesText: {
    ...AppTypography.cardMeta,
    flex: 1,
  },
  offerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
    marginTop: 9,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  offerText: {
    ...AppTypography.offerText,
    flex: 1,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
});
