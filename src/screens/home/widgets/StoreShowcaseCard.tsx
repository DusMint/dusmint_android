import React, { useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type GestureResponderEvent,
} from 'react-native';
import Svg, { Circle, Path, Text as SvgText } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { CatalogueItem, VendorShop } from '../../../api-client/types';
import { CartItem } from '../../../state/useCartStore';
import { StoreShowcaseTokens } from '../../../ui/theme/instamartTheme';

interface StoreShowcaseCardProps {
  store: VendorShop;
  items: CatalogueItem[];
  cartItems: CartItem[];
  onPressStore: (store: VendorShop) => void;
  onAddItem: (item: CatalogueItem, touch?: { startX?: number; startY?: number }) => void;
  onIncrementItem: (item: CatalogueItem, touch?: { startX?: number; startY?: number }) => void;
  onDecrementItem: (itemId: string) => void;
}

const STAMP_CX = 29;
const STAMP_CY = 29;

function buildArcGlyphs(
  label: string,
  startDeg: number,
  endDeg: number,
  radius: number,
  topSide: boolean
) {
  const chars = Array.from(label);
  const count = Math.max(1, chars.length - 1);
  return chars.map((char, idx) => {
    const angleDeg = startDeg + (idx / count) * (endDeg - startDeg);
    const angleRad = (angleDeg * Math.PI) / 180;
    const x = STAMP_CX + radius * Math.cos(angleRad);
    const y = STAMP_CY + radius * Math.sin(angleRad);
    const rotateDeg = topSide ? angleDeg + 90 : angleDeg - 90;
    return { char, x, y, rotateDeg, key: `${topSide ? 't' : 'b'}-${idx}-${char}` };
  });
}

const STAMP_TOP_GLYPHS = buildArcGlyphs('LOCAL SHOP', -152, -28, 21.2, true);
const STAMP_BOTTOM_GLYPHS = buildArcGlyphs('DAILY FRESH', 155, 25, 23.0, false);

function formatTagLabel(raw: string): string {
  const cleaned = raw.trim().replace(/[_-]+/g, ' ');
  if (!cleaned) return '';
  return cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function getExplicitDietType(item: CatalogueItem): 'veg' | 'non_veg' | null {
  const raw = item as unknown as Record<string, unknown>;
  if (typeof raw.isVeg === 'boolean') {
    return raw.isVeg ? 'veg' : 'non_veg';
  }
  if (typeof raw.dietType === 'string') {
    const normalized = raw.dietType.trim().toLowerCase();
    if (normalized === 'veg') return 'veg';
    if (normalized === 'non_veg' || normalized === 'non-veg' || normalized === 'nonveg') {
      return 'non_veg';
    }
  }
  return null;
}

function getExplicitItemRating(item: CatalogueItem): number | null {
  const raw = item as unknown as Record<string, unknown>;
  const candidate =
    typeof raw.rating === 'number'
      ? raw.rating
      : typeof raw.score === 'number'
      ? raw.score
      : null;
  if (candidate !== null && Number.isFinite(candidate) && candidate > 0) {
    return candidate;
  }
  return null;
}

const DusMintStamp: React.FC<{ muted?: boolean }> = ({ muted }) => {
  const fillTint = muted ? 'rgba(100, 116, 139, 0.05)' : StoreShowcaseTokens.stampFillTint;
  const ringTint = muted ? StoreShowcaseTokens.stampMutedRingTint : StoreShowcaseTokens.stampRingTint;
  const textTint = muted ? StoreShowcaseTokens.stampMutedTextTint : StoreShowcaseTokens.stampTextTint;
  const centerTint = muted ? StoreShowcaseTokens.stampMutedTextTint : StoreShowcaseTokens.stampCenterTint;

  return (
    <View
      style={styles.stampContainer}
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Svg width={56} height={56} viewBox="0 0 58 58">
        <Circle
          cx={STAMP_CX}
          cy={STAMP_CY}
          r={27}
          fill={fillTint}
          stroke={ringTint}
          strokeWidth={1.4}
          strokeDasharray="2.6 2"
        />
        <Circle
          cx={STAMP_CX}
          cy={STAMP_CY}
          r={15.5}
          fill="none"
          stroke={ringTint}
          strokeWidth={1.15}
        />
        <Circle cx={STAMP_CX - 21.2} cy={STAMP_CY} r={1.25} fill={textTint} />
        <Circle cx={STAMP_CX + 21.2} cy={STAMP_CY} r={1.25} fill={textTint} />
        {STAMP_TOP_GLYPHS.map((glyph) => (
          <SvgText
            key={glyph.key}
            x={glyph.x}
            y={glyph.y}
            dy={2}
            fill={textTint}
            fontSize={5.8}
            fontWeight="800"
            textAnchor="middle"
            transform={`rotate(${glyph.rotateDeg.toFixed(1)}, ${glyph.x.toFixed(2)}, ${glyph.y.toFixed(2)})`}
          >
            {glyph.char}
          </SvgText>
        ))}
        {STAMP_BOTTOM_GLYPHS.map((glyph) => (
          <SvgText
            key={glyph.key}
            x={glyph.x}
            y={glyph.y}
            dy={1.8}
            fill={textTint}
            fontSize={5.8}
            fontWeight="800"
            textAnchor="middle"
            transform={`rotate(${glyph.rotateDeg.toFixed(1)}, ${glyph.x.toFixed(2)}, ${glyph.y.toFixed(2)})`}
          >
            {glyph.char}
          </SvgText>
        ))}
        <SvgText
          x={STAMP_CX}
          y={STAMP_CY + 2.2}
          fill={centerTint}
          fontSize={6.2}
          fontWeight="800"
          letterSpacing={0.4}
          textAnchor="middle"
        >
          DUSMINT
        </SvgText>
      </Svg>
    </View>
  );
};

const OfferRosetteIcon: React.FC<{ muted?: boolean }> = ({ muted }) => {
  const fill = muted ? StoreShowcaseTokens.disabledText : StoreShowcaseTokens.primaryGreen;
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24" accessible={false}>
      <Path
        d="M12 1.5l2.3 1.7 2.8-.2 1.1 2.6 2.5 1.3-.2 2.8 1.5 2.4-1.5 2.4.2 2.8-2.5 1.3-1.1 2.6-2.8-.2L12 22.5l-2.3-1.7-2.8.2-1.1-2.6-2.5-1.3.2-2.8L2 12l1.5-2.4-.2-2.8 2.5-1.3 1.1-2.6 2.8.2L12 1.5z"
        fill={fill}
      />
      <Path
        d="M9 15l6-6"
        stroke={StoreShowcaseTokens.white}
        strokeWidth={2}
        strokeLinecap="round"
      />
      <Circle cx={9.5} cy={9.5} r={1.3} fill={StoreShowcaseTokens.white} />
      <Circle cx={14.5} cy={14.5} r={1.3} fill={StoreShowcaseTokens.white} />
    </Svg>
  );
};

export const StoreShowcaseCard: React.FC<StoreShowcaseCardProps> = ({
  store,
  items,
  cartItems,
  onPressStore,
  onAddItem,
  onIncrementItem,
  onDecrementItem,
}) => {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const flatListRef = useRef<FlatList<CatalogueItem>>(null);
  const scrollViewRef = useRef<ScrollView>(null);
  const scrollOffsetRef = useRef(0);
  const isClosed = !store.isOpen;

  const handleScrollNext = () => {
    const nextOffset = scrollOffsetRef.current + 320;
    scrollOffsetRef.current = nextOffset;
    if (items.length > 10) {
      flatListRef.current?.scrollToOffset({ offset: nextOffset, animated: true });
    } else {
      scrollViewRef.current?.scrollTo({ x: nextOffset, animated: true });
    }
  };

  const qtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const ci of cartItems) {
      map.set(ci.item.id, ci.quantity);
    }
    return map;
  }, [cartItems]);

  const { eyebrowLabel, minPriceRupees } = useMemo(() => {
    let highestDiscountPct = 0;
    let lowestPricePaise = Infinity;

    for (const item of items) {
      if (typeof item.pricePaise === 'number' && item.pricePaise > 0) {
        if (item.pricePaise < lowestPricePaise) {
          lowestPricePaise = item.pricePaise;
        }
        if (typeof item.mrpPaise === 'number' && item.mrpPaise > item.pricePaise) {
          const pct = Math.round(((item.mrpPaise - item.pricePaise) / item.mrpPaise) * 100);
          if (pct > highestDiscountPct) {
            highestDiscountPct = pct;
          }
        }
      }
    }

    let label = 'EVERYDAY FRESH PRICES';
    if (isClosed) {
      label = 'CLOSED';
    } else if (highestDiscountPct > 0) {
      label = `SAVE UP TO ${highestDiscountPct}%`;
    } else if (store.badgeText?.trim()) {
      label = store.badgeText.trim().toUpperCase();
    } else if (store.offersText?.trim()) {
      label = store.offersText.trim().toUpperCase();
    }

    const minRupees =
      Number.isFinite(lowestPricePaise) && lowestPricePaise < Infinity
        ? Math.max(1, Math.round(lowestPricePaise / 100))
        : null;

    return { eyebrowLabel: label, minPriceRupees: minRupees };
  }, [items, isClosed, store.badgeText, store.offersText]);

  const ratingValue =
    typeof store.score === 'number' && Number.isFinite(store.score) && store.score > 0
      ? store.score.toFixed(1)
      : null;

  const deliveryTimeLabel =
    typeof store.deliveryTimeMins === 'number' &&
    Number.isFinite(store.deliveryTimeMins) &&
    store.deliveryTimeMins > 0
      ? `${Math.round(store.deliveryTimeMins)} ${Math.round(store.deliveryTimeMins) === 1 ? 'min' : 'mins'}`
      : null;

  const tailInfoLabel = useMemo(() => {
    const rawTags =
      Array.isArray(store.tags) && store.tags.length > 0
        ? store.tags
        : Array.isArray(store.categories) && store.categories.length > 0
        ? store.categories
        : [];
    const cleanedTags = rawTags
      .map((t) => formatTagLabel(t))
      .filter(Boolean)
      .slice(0, 2);

    if (cleanedTags.length > 0) {
      return cleanedTags.join(', ');
    }

    if (
      typeof store.distanceKm === 'number' &&
      Number.isFinite(store.distanceKm) &&
      store.distanceKm >= 0
    ) {
      return `${store.distanceKm.toFixed(1)} km`;
    }
    return null;
  }, [store.tags, store.categories, store.distanceKm]);

  const textMetaSegments = [deliveryTimeLabel, tailInfoLabel].filter(
    (seg): seg is string => Boolean(seg)
  );
  const showInfoRow = Boolean(ratingValue) || textMetaSegments.length > 0;

  const renderProductTile = (item: CatalogueItem) => {
    const qty = qtyMap.get(item.id) || 0;
    const priceRupees = Math.max(1, Math.round(item.pricePaise / 100));
    const mrpRupees =
      typeof item.mrpPaise === 'number' && item.mrpPaise > item.pricePaise
        ? Math.max(1, Math.round(item.mrpPaise / 100))
        : 0;
    const hasDeal = mrpRupees > priceRupees;
    const isOutOfStock = !item.isInStock;
    const isInteractive = !isOutOfStock && !isClosed;
    const showImage = Boolean(item.photoUrl) && !failedImages[item.id];
    const itemRating = getExplicitItemRating(item);
    const dietType = getExplicitDietType(item);
    const unitText = item.unit?.trim() || '';
    const displayName =
      hasDeal && unitText ? `${item.nameEn}, ${unitText}` : item.nameEn;

    const extractTouch = (e: GestureResponderEvent) => ({
      startX: e?.nativeEvent?.pageX,
      startY: e?.nativeEvent?.pageY,
    });

    return (
      <View key={item.id} style={styles.productTile}>
        <View style={styles.imageBox}>
          {showImage ? (
            <Image
              source={{ uri: item.photoUrl }}
              style={[
                styles.productImage,
                (isOutOfStock || isClosed) && styles.productImageDimmed,
              ]}
              resizeMode="cover"
              onError={() =>
                setFailedImages((prev) => ({ ...prev, [item.id]: true }))
              }
            />
          ) : (
            <View
              style={[
                styles.imageFallback,
                (isOutOfStock || isClosed) && styles.productImageDimmed,
              ]}
            >
              <Ionicons
                name="basket-outline"
                size={26}
                color={StoreShowcaseTokens.textMuted}
              />
            </View>
          )}

          {itemRating !== null ? (
            <View style={styles.itemRatingPill}>
              <Ionicons name="star" size={9} color={StoreShowcaseTokens.white} />
              <Text style={styles.itemRatingText}>{itemRating.toFixed(1)}</Text>
            </View>
          ) : null}

          {isOutOfStock ? (
            <View
              style={styles.outOfStockPill}
              accessible
              accessibilityLabel={`${item.nameEn} out of stock`}
            >
              <Text style={styles.outOfStockText}>Out of stock</Text>
            </View>
          ) : qty > 0 ? (
            <View
              style={[
                styles.stepperPill,
                !isInteractive && styles.stepperPillDisabled,
              ]}
            >
              <TouchableOpacity
                style={styles.stepperBtn}
                onPress={() => onDecrementItem(item.id)}
                disabled={!isInteractive}
                activeOpacity={0.75}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 2 }}
                accessibilityRole="button"
                accessibilityLabel={`Remove one ${item.nameEn}`}
                accessibilityState={{ disabled: !isInteractive }}
              >
                <Ionicons name="remove" size={15} color={StoreShowcaseTokens.white} />
              </TouchableOpacity>
              <Text style={styles.stepperQty}>{qty}</Text>
              <TouchableOpacity
                style={styles.stepperBtn}
                onPress={(e) => onIncrementItem(item, extractTouch(e))}
                disabled={!isInteractive}
                activeOpacity={0.75}
                hitSlop={{ top: 6, bottom: 6, left: 2, right: 6 }}
                accessibilityRole="button"
                accessibilityLabel={`Add one more ${item.nameEn}`}
                accessibilityState={{ disabled: !isInteractive }}
              >
                <Ionicons name="add" size={15} color={StoreShowcaseTokens.white} />
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              style={[
                styles.addCircle,
                !isInteractive && styles.addCircleDisabled,
              ]}
              onPress={(e) => onAddItem(item, extractTouch(e))}
              disabled={!isInteractive}
              activeOpacity={0.8}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel={`Add ${item.nameEn}`}
              accessibilityState={{ disabled: !isInteractive }}
            >
              <Ionicons
                name="add"
                size={18}
                color={
                  isInteractive
                    ? StoreShowcaseTokens.primaryGreen
                    : StoreShowcaseTokens.disabledText
                }
              />
            </TouchableOpacity>
          )}
        </View>

        {/* Price Row First */}
        <View style={styles.priceRow}>
          <View
            style={[
              styles.pricePill,
              isOutOfStock && styles.pricePillMuted,
            ]}
          >
            <Text
              style={[
                styles.pricePillText,
                isOutOfStock && styles.priceTextMuted,
              ]}
            >
              ₹{priceRupees}
            </Text>
          </View>
          {hasDeal ? (
            <Text style={styles.mrpStrike}>₹{mrpRupees}</Text>
          ) : unitText ? (
            <Text style={styles.unitText} numberOfLines={1}>
              / {unitText}
            </Text>
          ) : null}
        </View>

        {/* Product Name Row (with explicit diet dot only if backend field exists) */}
        <View style={styles.nameRow}>
          {dietType ? (
            <View
              style={[
                styles.dietBox,
                dietType === 'veg' ? styles.dietVegBorder : styles.dietNonVegBorder,
              ]}
              accessible={false}
            >
              <View
                style={[
                  styles.dietDot,
                  dietType === 'veg' ? styles.dietVegFill : styles.dietNonVegFill,
                ]}
              />
            </View>
          ) : null}
          <Text
            style={[
              styles.productName,
              isOutOfStock && styles.productNameMuted,
            ]}
            numberOfLines={2}
          >
            {displayName}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.card, isClosed && styles.cardClosed]}>
      <View style={styles.cardInner}>
        {/* 1. Header */}
        <TouchableOpacity
          style={styles.header}
          onPress={() => onPressStore(store)}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={`Open ${store.shopName}`}
        >
          <Image
            source={require('../../../../assets/images/dusmint_stamp_badge.png')}
            style={[styles.stampWatermark, isClosed && { opacity: 0.09 }]}
            resizeMode="contain"
          />

          <Text
            style={[styles.eyebrow, isClosed && styles.eyebrowClosed]}
            numberOfLines={1}
          >
            {eyebrowLabel}
          </Text>

          <Text
            style={[styles.storeName, isClosed && styles.storeNameMuted]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {store.shopName}
          </Text>

          {showInfoRow ? (
            <View style={styles.infoRow}>
              {ratingValue ? (
                <View style={styles.ratingPair}>
                  <View
                    style={[
                      styles.ratingCircle,
                      isClosed && styles.ratingCircleMuted,
                    ]}
                  >
                    <Ionicons name="star" size={9} color={StoreShowcaseTokens.white} />
                  </View>
                  <Text style={styles.ratingValue}>{ratingValue}</Text>
                </View>
              ) : null}

              {textMetaSegments.map((segment, index) => {
                const needsBullet = Boolean(ratingValue) || index > 0;
                return (
                  <React.Fragment key={`${segment}-${index}`}>
                    {needsBullet ? <Text style={styles.metaBullet}>•</Text> : null}
                    <Text style={styles.metaText} numberOfLines={1}>
                      {segment}
                    </Text>
                  </React.Fragment>
                );
              })}
            </View>
          ) : null}

          {minPriceRupees !== null || items.length > 3 ? (
            <View style={[styles.offerRow, { justifyContent: 'space-between' }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1 }}>
                {minPriceRupees !== null ? (
                  <>
                    <OfferRosetteIcon muted={isClosed} />
                    <Text style={styles.offerText}>Items from ₹{minPriceRupees}</Text>
                  </>
                ) : null}
              </View>

              {items.length > 3 ? (
                <TouchableOpacity
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                  onPress={handleScrollNext}
                  activeOpacity={0.7}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.swipeMoreText}>Swipe to see more</Text>
                  <Ionicons name="arrow-forward" size={14} color="#0F172A" />
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
        </TouchableOpacity>

        {/* 2. Product Strip */}
        {items.length > 0 ? (
          items.length > 10 ? (
            <FlatList
              ref={flatListRef}
              data={items}
              horizontal
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => renderProductTile(item)}
              showsHorizontalScrollIndicator={false}
              nestedScrollEnabled
              decelerationRate="fast"
              overScrollMode="never"
              onScroll={(e) => {
                scrollOffsetRef.current = e.nativeEvent.contentOffset.x;
              }}
              scrollEventThrottle={16}
              contentContainerStyle={styles.stripContent}
              ItemSeparatorComponent={() => <View style={styles.tileSeparator} />}
              style={isClosed ? styles.stripMuted : undefined}
            />
          ) : (
            <ScrollView
              ref={scrollViewRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              nestedScrollEnabled
              decelerationRate="fast"
              overScrollMode="never"
              onScroll={(e) => {
                scrollOffsetRef.current = e.nativeEvent.contentOffset.x;
              }}
              scrollEventThrottle={16}
              contentContainerStyle={[
                styles.stripContent,
                styles.stripGap,
                isClosed && styles.stripMuted,
              ]}
            >
              {items.map((item) => renderProductTile(item))}
            </ScrollView>
          )
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: StoreShowcaseTokens.cardSurface,
    borderRadius: StoreShowcaseTokens.cardRadius,
    borderWidth: 1,
    borderColor: StoreShowcaseTokens.cardBorder,
    marginBottom: 14,
    shadowColor: StoreShowcaseTokens.cardShadowColor,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  cardInner: {
    borderRadius: StoreShowcaseTokens.cardRadius,
    overflow: 'hidden',
    paddingBottom: 14,
  },
  cardClosed: {
    borderColor: StoreShowcaseTokens.closedBorder,
  },
  header: {
    paddingTop: 14,
    paddingHorizontal: 14,
    position: 'relative',
  },
  stampContainer: {
    position: 'absolute',
    top: 8,
    right: 10,
    width: 56,
    height: 56,
    transform: [{ rotate: '-12deg' }],
  },
  eyebrow: {
    fontFamily: 'PlusJakartaSans-ExtraBold',
    fontSize: 11,
    letterSpacing: 0.4,
    color: StoreShowcaseTokens.darkGreenText,
    textTransform: 'uppercase',
    paddingRight: 68,
  },
  eyebrowClosed: {
    color: StoreShowcaseTokens.closedEyebrow,
  },
  storeName: {
    marginTop: 4,
    paddingRight: 68,
    fontFamily: 'PlusJakartaSans-ExtraBold',
    fontSize: 18,
    lineHeight: 23,
    color: StoreShowcaseTokens.textPrimary,
    letterSpacing: -0.2,
  },
  storeNameMuted: {
    color: StoreShowcaseTokens.textSecondary,
  },
  infoRow: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  ratingPair: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ratingCircle: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: StoreShowcaseTokens.primaryGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratingCircleMuted: {
    backgroundColor: StoreShowcaseTokens.closedEyebrow,
  },
  ratingValue: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 12.5,
    color: StoreShowcaseTokens.textPrimary,
    fontVariant: ['tabular-nums'],
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  metaBullet: {
    fontSize: 12.5,
    color: StoreShowcaseTokens.textSecondary,
  },
  metaText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: StoreShowcaseTokens.textSecondary,
    flexShrink: 1,
  },
  offerRow: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  offerText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: StoreShowcaseTokens.textTertiary,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  stripContent: {
    paddingHorizontal: 14,
    paddingTop: 14,
  },
  stripGap: {
    gap: 11,
  },
  stripMuted: {
    opacity: 0.72,
  },
  tileSeparator: {
    width: 11,
  },
  productTile: {
    width: 124,
  },
  imageBox: {
    width: 124,
    height: 124,
    borderRadius: 16,
    backgroundColor: StoreShowcaseTokens.imagePlaceholder,
    overflow: 'hidden',
    position: 'relative',
  },
  productImage: {
    width: '100%',
    height: '100%',
  },
  productImageDimmed: {
    opacity: 0.55,
  },
  imageFallback: {
    width: '100%',
    height: '100%',
    backgroundColor: StoreShowcaseTokens.imagePlaceholder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemRatingPill: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: StoreShowcaseTokens.itemRatingPillBg,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 5,
    paddingVertical: 2,
    gap: 3,
  },
  itemRatingText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 10.5,
    color: StoreShowcaseTokens.white,
    fontVariant: ['tabular-nums'],
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  addCircle: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: StoreShowcaseTokens.white,
    borderWidth: 1.5,
    borderColor: StoreShowcaseTokens.primaryGreen,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 4,
    elevation: 4,
  },
  addCircleDisabled: {
    backgroundColor: StoreShowcaseTokens.disabledSurface,
    borderColor: StoreShowcaseTokens.textMuted,
    elevation: 0,
    shadowOpacity: 0,
  },
  stepperPill: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    height: 32,
    borderRadius: 16,
    backgroundColor: StoreShowcaseTokens.primaryGreen,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 2,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 4,
    elevation: 4,
  },
  stepperPillDisabled: {
    backgroundColor: StoreShowcaseTokens.disabledText,
  },
  stepperBtn: {
    minWidth: 30,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperQty: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13,
    color: StoreShowcaseTokens.white,
    minWidth: 16,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  outOfStockPill: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    backgroundColor: StoreShowcaseTokens.disabledSurface,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  outOfStockText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 10,
    color: StoreShowcaseTokens.disabledText,
    lineHeight: 13,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  priceRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  pricePill: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  pricePillMuted: {
    backgroundColor: StoreShowcaseTokens.disabledSurface,
  },
  pricePillText: {
    fontFamily: 'PlusJakartaSans-ExtraBold',
    fontSize: 13.5,
    color: StoreShowcaseTokens.darkGreenText,
    fontVariant: ['tabular-nums'],
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  priceTextMuted: {
    color: StoreShowcaseTokens.disabledText,
  },
  mrpStrike: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: StoreShowcaseTokens.textMuted,
    textDecorationLine: 'line-through',
    fontVariant: ['tabular-nums'],
  },
  unitText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11.5,
    color: StoreShowcaseTokens.textUnit,
    flexShrink: 1,
  },
  nameRow: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 5,
  },
  dietBox: {
    width: 12,
    height: 12,
    borderRadius: 2.5,
    borderWidth: 1.4,
    backgroundColor: StoreShowcaseTokens.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    flexShrink: 0,
  },
  dietVegBorder: {
    borderColor: StoreShowcaseTokens.vegGreen,
  },
  dietNonVegBorder: {
    borderColor: StoreShowcaseTokens.nonVegMaroon,
  },
  dietDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  dietVegFill: {
    backgroundColor: StoreShowcaseTokens.vegGreen,
  },
  dietNonVegFill: {
    backgroundColor: StoreShowcaseTokens.nonVegMaroon,
  },
  productName: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12.5,
    lineHeight: 16,
    color: StoreShowcaseTokens.productName,
  },
  stampWatermark: {
    position: 'absolute',
    top: 4,
    right: 8,
    width: 74,
    height: 74,
    opacity: 0.9,
  },
  swipeMoreRow: {
    marginTop: 10,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  swipeMoreText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11,
    color: '#64748B',
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  swipeArrowBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  productNameMuted: {
    color: StoreShowcaseTokens.textUnit,
  },
});
