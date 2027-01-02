import React from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { InstamartColors, InstamartRadii, InstamartTypography } from '../../../ui/theme/instamartTheme';
import { AppTypography, AppTextColors } from '../../../ui/theme/appTypography';
import { ProductItem, resolveProductVendor } from '../data/homeData';
import { useCartStore } from '../../../state/useCartStore';
import { useWishlistStore } from '../../../state/useWishlistStore';
import { useDropAnimationStore } from '../../../state/useDropAnimationStore';

interface Props {
  product: ProductItem;
  onPress?: () => void;
}

export const ProductCard: React.FC<Props> = ({ product, onPress }) => {
  const quantity = useCartStore((s) => s.getItemQuantity(product.id));
  const addItem = useCartStore((s) => s.addItem);
  const incrementItem = useCartStore((s) => s.incrementItem);
  const decrementItem = useCartStore((s) => s.decrementItem);
  const isWishlisted = useWishlistStore((s) => s.isWishlisted(product.id));
  const toggleWishlist = useWishlistStore((s) => s.toggleItem);

  const resolvedShop = resolveProductVendor(product);
  const targetVendorId = resolvedShop.id;
  const targetVendorName = resolvedShop.shopName;

  const handleToggleWishlist = (e?: any) => {
    e?.stopPropagation?.();
    toggleWishlist({
      id: product.id,
      vendorId: targetVendorId,
      vendorName: targetVendorName,
      categoryId: product.category === 'fresh' ? 'cat-fresh' : 'cat-dairy',
      nameEn: product.name,
      unit: product.quantityLabel,
      stepQuantity: 1,
      pricePaise: product.price * 100,
      mrpPaise: product.mrp ? product.mrp * 100 : undefined,
      photoUrl: product.imageUrl,
      isInStock: product.inStock,
      deliveryMins: product.deliveryMins || '9 MINS',
    });
  };

  const discountPercent =
    product.mrp > product.price
      ? Math.round(((product.mrp - product.price) / product.mrp) * 100)
      : 0;

  const handleAdd = (e?: any) => {
    e?.stopPropagation?.();
    const pageX = e?.nativeEvent?.pageX;
    const pageY = e?.nativeEvent?.pageY;
    useDropAnimationStore.getState().triggerDrop({
      startX: pageX,
      startY: pageY,
      imageUrl: product.imageUrl,
    });
    const cart = useCartStore.getState();

    if (cart.items.length > 0 && cart.currentVendorId && cart.currentVendorId !== targetVendorId) {
      const existingVendorName = cart.currentVendorName || 'another store';
      Alert.alert(
        'Replace cart items?',
        `Your cart contains items from ${existingVendorName}. Do you want to discard them and add items from ${targetVendorName}?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Replace Cart',
            style: 'destructive',
            onPress: () => {
              cart.clearCart();
              addItem({
                id: product.id,
                vendorId: targetVendorId,
                vendorName: targetVendorName,
                categoryId: product.category || 'cat-veg',
                nameEn: product.name,
                unit: product.quantityLabel,
                stepQuantity: 1,
                pricePaise: product.price * 100,
                photoUrl: product.imageUrl,
                isInStock: product.inStock,
              });
            },
          },
        ]
      );
      return;
    }

    addItem({
      id: product.id,
      vendorId: targetVendorId,
      vendorName: targetVendorName,
      categoryId: product.category || 'cat-veg',
      nameEn: product.name,
      unit: product.quantityLabel,
      stepQuantity: 1,
      pricePaise: product.price * 100,
      photoUrl: product.imageUrl,
      isInStock: product.inStock,
    });
  };

  const handleIncrement = (e?: any) => {
    e?.stopPropagation?.();
    const pageX = e?.nativeEvent?.pageX;
    const pageY = e?.nativeEvent?.pageY;
    useDropAnimationStore.getState().triggerDrop({
      startX: pageX,
      startY: pageY,
      imageUrl: product.imageUrl,
    });
    incrementItem(product.id);
  };

  const handleDecrement = (e?: any) => {
    e?.stopPropagation?.();
    decrementItem(product.id);
  };

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.9}>
      {/* Image Container */}
      <View style={styles.imageBox}>
        <Image source={{ uri: product.imageUrl }} style={styles.image} resizeMode="contain" />

        {/* Top-Left Tag */}
        {product.tag && (
          <View style={styles.tagBadge}>
            <Text style={styles.tagText}>{product.tag}</Text>
          </View>
        )}

        {/* Top-Right Heart */}
        <TouchableOpacity
          style={[styles.heartBox, isWishlisted && styles.heartBoxActive]}
          onPress={handleToggleWishlist}
          activeOpacity={0.7}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
        >
          <Ionicons
            name={isWishlisted ? 'heart' : 'heart-outline'}
            size={14}
            color={isWishlisted ? '#E11D48' : '#71717A'}
          />
        </TouchableOpacity>

        {/* Floating Add / Stepper Button */}
        {quantity === 0 ? (
          <TouchableOpacity
            style={styles.floatingAdd}
            onPress={handleAdd}
            disabled={!product.inStock}
            activeOpacity={0.8}
          >
            <Text style={styles.addPlus}>+</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.stepperContainer}>
            <TouchableOpacity style={styles.stepperBtn} onPress={handleDecrement} activeOpacity={0.7}>
              <Ionicons name="remove" size={14} color="#FFFFFF" />
            </TouchableOpacity>
            <Text style={styles.stepperQty}>{quantity}</Text>
            <TouchableOpacity style={styles.stepperBtn} onPress={handleIncrement} activeOpacity={0.7}>
              <Ionicons name="add" size={14} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Quantity Chip */}
      <View style={styles.quantityChip}>
        <Text style={styles.quantityText}>{product.quantityLabel}</Text>
      </View>

      {/* Name */}
      <Text style={InstamartTypography.productName} numberOfLines={1}>
        {product.name}
      </Text>

      {/* Store Source Tag (Zomato Multi-Vendor Model) */}
      <Text style={styles.storeSourceText} numberOfLines={1}>
        {resolvedShop.shopName.split(',')[0]}
      </Text>

      {/* Price & Discount */}
      <View style={styles.priceRow}>
        <Text style={InstamartTypography.productPrice}>₹{product.price}</Text>
        {product.mrp > product.price && (
          <Text style={InstamartTypography.mrp}>₹{product.mrp}</Text>
        )}
      </View>

      {discountPercent > 0 && (
        <Text style={InstamartTypography.discount}>{discountPercent}% OFF</Text>
      )}

      {/* Meta Row: Rating & Delivery Mins */}
      <View style={styles.metaRow}>
        <Ionicons name="star" size={10} color={InstamartColors.successGreen} />
        <Text style={styles.ratingText}>{product.rating}</Text>
        <Text style={InstamartTypography.meta}> &bull; {product.deliveryMins}</Text>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    width: 132,
    marginRight: 10,
  },
  imageBox: {
    width: 132,
    height: 132,
    backgroundColor: InstamartColors.imagePlaceholder,
    borderRadius: InstamartRadii.card,
    padding: 8,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: 110,
    height: 110,
    borderRadius: 8,
  },
  tagBadge: {
    position: 'absolute',
    top: 0,
    left: 0,
    backgroundColor: InstamartColors.tagBlueBg,
    paddingVertical: 3,
    paddingHorizontal: 7,
    borderTopLeftRadius: 6,
    borderBottomRightRadius: 8,
  },
  tagText: {
    ...AppTypography.badgeText,
    fontSize: 9,
    color: InstamartColors.tagBlueText,
    lineHeight: 11,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  heartBox: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  heartBoxActive: {
    backgroundColor: '#FFF1F2',
    borderColor: '#FECDD3',
  },
  floatingAdd: {
    position: 'absolute',
    bottom: -6,
    right: 6,
    width: 36,
    height: 36,
    backgroundColor: '#FFFFFF',
    borderRadius: InstamartRadii.plusButton,
    borderWidth: 1.5,
    borderColor: InstamartColors.accentBlue,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  addPlus: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 22,
    color: InstamartColors.accentBlue,
    lineHeight: 24,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  stepperContainer: {
    position: 'absolute',
    bottom: -6,
    right: 4,
    width: 86,
    height: 34,
    backgroundColor: InstamartColors.accentBlue,
    borderRadius: InstamartRadii.plusButton,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  stepperBtn: {
    padding: 4,
  },
  stepperQty: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#FFFFFF',
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  quantityChip: {
    backgroundColor: InstamartColors.quantityChipBg,
    borderRadius: InstamartRadii.chip,
    paddingVertical: 1,
    paddingHorizontal: 6,
    alignSelf: 'flex-start',
    marginTop: 10,
    marginBottom: 4,
  },
  quantityText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 10,
    color: InstamartColors.inkSoft,
    lineHeight: 13,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  ratingText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 10,
    color: InstamartColors.successGreen,
    marginLeft: 2,
    lineHeight: 13,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  storeSourceText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 9.5,
    color: '#0055FF',
    marginTop: 2,
    marginBottom: 1,
  },
});
