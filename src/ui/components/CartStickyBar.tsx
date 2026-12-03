import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Image,
  ViewStyle,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useCartStore } from '../../state/useCartStore';

export interface CartStickyBarProps {
  totalItems?: number;
  totalPaise?: number;
  onPressViewCart: () => void;
  style?: ViewStyle;
}

export const CartStickyBar: React.FC<CartStickyBarProps> = ({
  totalItems: propTotalItems,
  totalPaise: propTotalPaise,
  onPressViewCart,
  style,
}) => {
  const storeItems = useCartStore((s) => s.items);
  const storeTotalItems = useCartStore((s) => s.getTotalItemsCount());
  const storeTotalPaise = useCartStore((s) => s.getTotalPaise());
  const clearCart = useCartStore((s) => s.clearCart);

  const totalItems = propTotalItems ?? storeTotalItems;
  const totalPaise = propTotalPaise ?? storeTotalPaise;
  const totalRupees = Math.round(totalPaise / 100);

  const [isRemoveRevealed, setIsRemoveRevealed] = useState(false);
  const slideAnim = useRef(new Animated.Value(0)).current;

  const toggleRemoveReveal = () => {
    const next = !isRemoveRevealed;
    setIsRemoveRevealed(next);
    Animated.spring(slideAnim, {
      toValue: next ? -86 : 0,
      friction: 8,
      tension: 80,
      useNativeDriver: true,
    }).start();
  };

  const bounceAnim = useRef(new Animated.Value(1)).current;
  const prevItemsCount = useRef(totalItems);

  useEffect(() => {
    if (isRemoveRevealed) {
      setIsRemoveRevealed(false);
      slideAnim.setValue(0);
    }
    if (totalItems > 0 && totalItems !== prevItemsCount.current) {
      prevItemsCount.current = totalItems;
      Animated.sequence([
        Animated.timing(bounceAnim, {
          toValue: 1.03,
          duration: 90,
          useNativeDriver: true,
        }),
        Animated.spring(bounceAnim, {
          toValue: 1,
          friction: 5,
          tension: 160,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [totalItems, bounceAnim]);

  if (totalItems <= 0) return null;

  const last2Items = storeItems.slice(-2).reverse();
  const remainingCount = Math.max(0, storeItems.length - 2);

  return (
    <Animated.View
      style={[
        styles.container,
        style,
        { transform: [{ scale: bounceAnim }] },
      ]}
    >
      <View style={styles.pillWrapper}>
        {/* Revealed Remove Button on Slide */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => {
            setIsRemoveRevealed(false);
            slideAnim.setValue(0);
            clearCart();
          }}
          style={styles.removeRevealBtn}
          accessibilityRole="button"
          accessibilityLabel="Remove all items from cart"
        >
          <Ionicons name="trash-outline" size={16} color="#DC2626" />
          <Text style={styles.removeRevealText}>Remove</Text>
        </TouchableOpacity>

        {/* Sliding Green Pill */}
        <Animated.View
          style={[
            styles.pill,
            { transform: [{ translateX: slideAnim }] },
          ]}
        >
          <TouchableOpacity
            activeOpacity={0.92}
            onPress={isRemoveRevealed ? toggleRemoveReveal : onPressViewCart}
            style={styles.pillInner}
            accessibilityRole="button"
            accessibilityLabel={`View cart, ${totalItems} items, ${totalRupees} rupees`}
          >
            {/* Left: Last 2 Overlapping Thumbnails + Count/Price */}
            <View style={styles.leftGroup}>
              <View style={styles.thumbnailsStack}>
                {last2Items.map((entry, idx) => (
                  <View
                    key={entry.item.id}
                    style={[
                      styles.thumbWrap,
                      idx > 0 && { marginLeft: -12 },
                    ]}
                  >
                    {(entry.item as any).photoUrl || (entry.item as any).imageUrl ? (
                      <Image
                        source={
                          typeof ((entry.item as any).photoUrl || (entry.item as any).imageUrl) === 'number'
                            ? ((entry.item as any).photoUrl || (entry.item as any).imageUrl)
                            : { uri: (entry.item as any).photoUrl || (entry.item as any).imageUrl }
                        }
                        style={styles.thumbImg}
                        resizeMode="cover"
                      />
                    ) : (
                      <Ionicons name="bag-handle" size={14} color="#047A36" />
                    )}
                  </View>
                ))}
                {remainingCount > 0 && (
                  <View style={[styles.thumbWrap, styles.moreBadge, { marginLeft: -12 }]}>
                    <Text style={styles.moreBadgeText}>+{remainingCount}</Text>
                  </View>
                )}
              </View>

              <Text style={styles.summaryText} numberOfLines={1}>
                {totalItems} {totalItems === 1 ? 'item' : 'items'} • ₹{totalRupees}
              </Text>
            </View>

            {/* Right: Crisp White View Cart Pill + Cross Trigger */}
            <View style={styles.rightGroup}>
              <View style={styles.viewCartPill}>
                <Text style={styles.viewCartText}>View Cart</Text>
                <Ionicons name="arrow-forward" size={13} color="#047A36" />
              </View>

              <TouchableOpacity
                onPress={toggleRemoveReveal}
                style={styles.crossBtn}
                hitSlop={{ top: 8, bottom: 8, left: 6, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Toggle remove cart"
              >
                <Ionicons name="close" size={16} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    paddingHorizontal: 16,
  },
  pillWrapper: {
    position: 'relative',
    height: 54,
    borderRadius: 27,
    overflow: 'hidden',
    backgroundColor: '#FEF2F2',
    shadowColor: '#047A36',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 8,
  },
  removeRevealBtn: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 86,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEE2E2',
    gap: 2,
  },
  removeRevealText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 11.5,
    color: '#DC2626',
    includeFontPadding: false,
  },
  pill: {
    flex: 1,
    backgroundColor: '#047A36',
    borderRadius: 27,
  },
  pillInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 10,
    paddingRight: 8,
  },
  leftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    paddingRight: 6,
  },
  thumbnailsStack: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  thumbWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  moreBadge: {
    backgroundColor: '#DCFCE7',
  },
  moreBadgeText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 10.5,
    color: '#047A36',
  },
  summaryText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13.5,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  rightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  viewCartPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    gap: 4,
  },
  viewCartText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 12.5,
    color: '#047A36',
    includeFontPadding: false,
  },
  crossBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
