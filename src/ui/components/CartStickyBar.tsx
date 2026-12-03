import React, { useEffect, useRef } from 'react';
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

  const totalItems = propTotalItems ?? storeTotalItems;
  const totalPaise = propTotalPaise ?? storeTotalPaise;
  const totalRupees = Math.round(totalPaise / 100);

  const bounceAnim = useRef(new Animated.Value(1)).current;
  const prevItemsCount = useRef(totalItems);

  useEffect(() => {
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

  const latestItem = storeItems[storeItems.length - 1];

  return (
    <Animated.View
      style={[
        styles.container,
        style,
        { transform: [{ scale: bounceAnim }] },
      ]}
    >
      <TouchableOpacity
        activeOpacity={0.92}
        onPress={onPressViewCart}
        style={styles.pill}
        accessibilityRole="button"
        accessibilityLabel={`View cart, ${totalItems} items, ${totalRupees} rupees`}
      >
        {/* Left: Single Circular Thumbnail + Items • Price */}
        <View style={styles.leftGroup}>
          {latestItem?.item.imageUrl ? (
            <Image
              source={
                typeof latestItem.item.imageUrl === 'number'
                  ? latestItem.item.imageUrl
                  : { uri: latestItem.item.imageUrl }
              }
              style={styles.thumbCircle}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.thumbPlaceholder}>
              <Ionicons name="bag-handle" size={16} color="#047A36" />
            </View>
          )}

          <Text style={styles.summaryText} numberOfLines={1}>
            {totalItems} {totalItems === 1 ? 'item' : 'items'}  •  ₹{totalRupees}
          </Text>
        </View>

        {/* Right: Crisp White View Cart Pill */}
        <View style={styles.viewCartPill}>
          <Text style={styles.viewCartText}>View Cart</Text>
          <Ionicons name="arrow-forward" size={14} color="#047A36" />
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    paddingHorizontal: 16,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#047A36',
    height: 54,
    borderRadius: 27,
    paddingLeft: 10,
    paddingRight: 8,
    shadowColor: '#047A36',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.24,
    shadowRadius: 12,
    elevation: 8,
  },
  leftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    paddingRight: 8,
  },
  thumbCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.85)',
  },
  thumbPlaceholder: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 14,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  viewCartPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    gap: 5,
  },
  viewCartText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13,
    color: '#047A36',
    includeFontPadding: false,
  },
});
