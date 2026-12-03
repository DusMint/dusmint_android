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
      toValue: next ? -84 : 0,
      friction: 8,
      tension: 80,
      useNativeDriver: true,
    }).start();
  };

  // Joyful Spring Pulse Animation when items are added/modified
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
          toValue: 1.04,
          duration: 90,
          useNativeDriver: true,
        }),
        Animated.spring(bounceAnim, {
          toValue: 1,
          friction: 4,
          tension: 160,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [totalItems, bounceAnim]);

  if (totalItems <= 0) return null;

  // Last 2 items added (most recent first)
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
        {/* White background revealed on the right when slid left */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => {
            setIsRemoveRevealed(false);
            slideAnim.setValue(0);
            clearCart();
          }}
          style={styles.removeRevealBtn}
        >
          <Text style={styles.removeRevealText}>Remove</Text>
        </TouchableOpacity>

        {/* Sliding Green Pill Content */}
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
          >
            {/* Left: Last 3 Item Icons + Total Items & Total Amount */}
            <View style={styles.leftGroup}>
          {/* Overlapping Thumbnails of last 2 items */}
          <View style={styles.thumbnailsStack}>
            {last2Items.map((cartItem, idx) => {
              const imgUri =
                cartItem.item.photoUrl ||
                'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=100';

              return (
                <View
                  key={cartItem.item.id || `thumb-${idx}`}
                  style={[
                    styles.thumbnailBox,
                    idx > 0 && { marginLeft: -9 },
                    { zIndex: 10 - idx },
                  ]}
                >
                  <Image
                    source={{ uri: imgUri }}
                    style={styles.thumbnailImg}
                    resizeMode="cover"
                  />
                </View>
              );
            })}

            {remainingCount > 0 && (
              <View style={[styles.moreBadge, { marginLeft: -8, zIndex: 0 }]}>
                <Text style={styles.moreBadgeText}>+{remainingCount}</Text>
              </View>
            )}
          </View>

          {/* Total items and Total Amount */}
          <View style={styles.infoCol}>
            <Text style={styles.itemsCountText}>
              {totalItems} {totalItems === 1 ? 'item' : 'items'}
            </Text>
            <Text style={styles.totalAmountText}>₹{totalRupees}</Text>
          </View>
        </View>

            {/* Right: View Cart Action + Cross Button */}
            <View style={styles.rightActions}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={onPressViewCart}
                style={styles.viewCartBtn}
              >
                <Text style={styles.viewCartText}>Cart</Text>
                <Ionicons name="arrow-forward" size={14} color="#FFFFFF" />
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.75}
                onPress={toggleRemoveReveal}
                style={styles.closeBtn}
                hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillWrapper: {
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    minWidth: 290,
    maxWidth: 340,
    alignSelf: 'center',
    overflow: 'hidden',
    shadowColor: '#047A36',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  removeRevealBtn: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 84,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeRevealText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13,
    color: '#DC2626',
  },
  pill: {
    backgroundColor: '#047A36',
    borderRadius: 16,
  },
  pillInner: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  leftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  thumbnailsStack: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  thumbnailBox: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2,
    elevation: 2,
  },
  thumbnailImg: {
    width: '100%',
    height: '100%',
  },
  moreBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#025224',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreBadgeText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 9,
    color: '#FFFFFF',
  },
  infoCol: {
    justifyContent: 'center',
  },
  itemsCountText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11,
    color: '#DCFCE7',
    lineHeight: 14,
  },
  totalAmountText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 15,
    color: '#FFFFFF',
    letterSpacing: 0.1,
    lineHeight: 18,
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewCartBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
    gap: 4,
  },
  viewCartText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13,
    color: '#FFFFFF',
    letterSpacing: 0.1,
  },
});
