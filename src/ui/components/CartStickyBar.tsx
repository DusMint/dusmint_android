import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Image,
  ViewStyle,
  Animated,
  Easing,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { useCartStore } from '../../state/useCartStore';

export interface CartStickyBarProps {
  totalItems?: number;
  totalPaise?: number;
  onPressViewCart: () => void;
  style?: ViewStyle;
}

let hasPlayedCartEntrance = false;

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
  const riseAnim = useRef(new Animated.Value(0)).current;
  const expandAnim = useRef(new Animated.Value(hasPlayedCartEntrance ? 1 : 0)).current;
  const prevItemsCount = useRef(totalItems);

  const isFocused = useIsFocused();

  useEffect(() => {
    if (isFocused && totalItems > 0 && !hasPlayedCartEntrance) {
      hasPlayedCartEntrance = true;
      expandAnim.setValue(0);
      Animated.sequence([
        Animated.delay(1000),
        Animated.timing(expandAnim, {
          toValue: 1,
          duration: 360,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [isFocused, totalItems > 0]);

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

  const translateY = riseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [18, 0],
  });
  const animatedScaleX = expandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.22, 1],
  });
  const contentOpacity = expandAnim.interpolate({
    inputRange: [0, 0.45, 1],
    outputRange: [0, 0, 1],
  });

  const pillOpacity = expandAnim.interpolate({
    inputRange: [0, 0.2, 1],
    outputRange: [0, 1, 1],
  });
  const circleOpacity = expandAnim.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [1, 0, 0],
  });
  const lastItemThumb = last2Items[0]?.item?.photoUrl;

  const riseOpacity = riseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1],
  });

  return (
    <Animated.View
      style={[
        styles.container,
        style,
        {
          transform: [{ scale: bounceAnim }],
        },
      ]}
    >
      <Animated.View
        style={[
          styles.pillWrapper,
          {
            width: 302,
            alignSelf: 'center',
            opacity: pillOpacity,
            transform: [{ scaleX: animatedScaleX }],
          },
        ]}
      >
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
                  <Animated.View style={[styles.thumbWrap, styles.moreBadge, { marginLeft: -12, opacity: contentOpacity }]}>
                    <Text style={styles.moreBadgeText}>+{remainingCount}</Text>
                  </Animated.View>
                )}
              </View>

              <Animated.Text style={[styles.summaryText, { opacity: contentOpacity }]} numberOfLines={1}>
                {totalItems} {totalItems === 1 ? 'item' : 'items'}
              </Animated.Text>
            </View>

            {/* Right: Crisp White View Cart Pill + Cross Trigger */}
            <Animated.View style={[styles.rightGroup, { opacity: contentOpacity }]}>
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
            </Animated.View>
          </TouchableOpacity>
        </Animated.View>
      </Animated.View>

      {/* Crisp un-stretched circular icon of the very last item during rise (rendered on top) */}
      <Animated.View
        pointerEvents="none"
        style={[styles.riseCircle, { opacity: circleOpacity }]}
      >
        {lastItemThumb ? (
          <Image
            source={{ uri: lastItemThumb }}
            style={styles.riseCircleImg}
            resizeMode="cover"
          />
        ) : (
          <Ionicons name="bag-handle" size={22} color="#FFFFFF" />
        )}
      </Animated.View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  riseCircle: {
    position: 'absolute',
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#047A36',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    zIndex: 10,
    elevation: 8,
  },
  riseCircleImg: {
    width: '100%',
    height: '100%',
  },
  pillWrapper: {
    position: 'relative',
    height: 54,
    borderRadius: 27,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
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
    backgroundColor: '#FFFFFF',
  },
  removeRevealText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 11.5,
    lineHeight: 14,
    color: '#DC2626',
    includeFontPadding: false,
    textAlignVertical: 'center',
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
    lineHeight: 13,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#047A36',
  },
  summaryText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13.5,
    lineHeight: 17,
    color: '#FFFFFF',
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  rightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  viewCartPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    minHeight: 36,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 18,
    gap: 4,
    flexShrink: 0,
  },
  viewCartText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 12.5,
    lineHeight: 16,
    color: '#047A36',
    includeFontPadding: false,
    textAlignVertical: 'center',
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
