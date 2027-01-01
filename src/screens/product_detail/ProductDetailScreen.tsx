import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  StatusBar,
  NativeSyntheticEvent,
  NativeScrollEvent,
  Alert,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RootStackParamList } from '../../navigation/types';
import {
  ProductVariantDetail,
  ProductDetailModel,
} from './data/productDetailData';
import { DetailHeroGallery } from './widgets/DetailHeroGallery';
import { DetailCollapsedAppBar } from './widgets/DetailCollapsedAppBar';
import { ProductInfoCard } from './widgets/ProductInfoCard';
import { PaymentOffersCard } from './widgets/PaymentOffersCard';
import { TrustStripCard } from './widgets/TrustStripCard';
import { ProductAttributesCard } from './widgets/ProductAttributesCard';
import { SimilarProductsSection } from './widgets/SimilarProductsSection';
import { DetailBottomBar } from './widgets/DetailBottomBar';
import { ProductItem } from '../home/data/homeData';
import { dusmintApi, VendorShop } from '@dusmint/api-client';
import { useWishlistStore } from '../../state/useWishlistStore';
import { useCartStore } from '../../state/useCartStore';

type Props = NativeStackScreenProps<RootStackParamList, 'ProductDetail'>;

const FALLBACK_PRODUCT_SHOP: VendorShop = {
  id: '',
  clusterId: '',
  shopName: 'Verified Store',
  ownerName: '',
  category: 'groceries',
  addressText: 'Nearby',
  areaName: 'Nearby',
  score: 4.8,
  isOpen: true,
  totalDeliveredOrders: 0,
  deliveryTimeMins: 12,
};

export const ProductDetailScreen: React.FC<Props> = ({ route, navigation }) => {
  const insets = useSafeAreaInsets();
  const totalItemsCount = useCartStore((s) => s.getTotalItemsCount());
  const { productId, initialVariantId, vendorId: passedVendorId } = route.params;
  const [product, setProduct] = useState<ProductDetailModel>(() => ({
    id: productId,
    name: 'Loading product...',
    shortDescription: 'Fetching product details from local stores...',
    categoryId: 'groceries',
    categoryName: 'Groceries & Kitchen',
    images: [],
    deliveryMins: '9 MINS',
    variants: [],
    offers: [],
    attributes: [],
    similarProducts: [],
  }));
  const [liveVendorId, setLiveVendorId] = useState<string | undefined>(passedVendorId);
  const [liveShop, setLiveShop] = useState<VendorShop | null>(null);

  const resolvedShop: VendorShop = useMemo(() => {
    if (liveShop) return liveShop;
    return {
      ...FALLBACK_PRODUCT_SHOP,
      id: liveVendorId || passedVendorId || '',
      category: (product.categoryId as VendorShop['category']) || 'groceries',
    };
  }, [liveShop, liveVendorId, passedVendorId, product.categoryId]);

  const initialVariant =
    product.variants.find((v) => v.id === initialVariantId) ||
    product.variants[0] || {
      id: productId,
      label: '1 unit',
      price: 0,
      mrp: 0,
      unitPriceLabel: '₹0/unit',
      inStock: true,
    };

  const [selectedVariant, setSelectedVariant] = useState<ProductVariantDetail>(initialVariant);
  const isWishlisted = useWishlistStore((s) => s.isWishlisted(productId));
  const toggleWishlist = useWishlistStore((s) => s.toggleItem);
  const [isCollapsedBarVisible, setIsCollapsedBarVisible] = useState(false);

  const handleWishlistToggle = () => {
    toggleWishlist({
      id: productId,
      vendorId: resolvedShop.id,
      vendorName: resolvedShop.shopName,
      categoryId: product.categoryId || 'cat-fresh',
      nameEn: product.name,
      unit: selectedVariant.label,
      stepQuantity: 1,
      pricePaise: selectedVariant.price * 100,
      mrpPaise: selectedVariant.mrp * 100,
      photoUrl: product.images?.[0],
      isInStock: selectedVariant.inStock,
      deliveryMins: product.deliveryMins,
    });
  };

  useEffect(() => {
    let active = true;
    Promise.allSettled([dusmintApi.getAllItems(), dusmintApi.getAllVendors()]).then(
      ([itemsRes, vendorsRes]) => {
        if (!active) return;
        const items = itemsRes.status === 'fulfilled' ? itemsRes.value : [];
        const vendors = vendorsRes.status === 'fulfilled' ? vendorsRes.value : [];
        const match = items.find((i) => i.id === productId);
        if (match) {
          if (match.vendorId) setLiveVendorId(match.vendorId);
          const matchedVendor = vendors.find((v) => v.id === (match.vendorId || passedVendorId));
          if (matchedVendor) setLiveShop(matchedVendor);
          const price = Math.round(match.pricePaise / 100);
          const mrp = match.mrpPaise ? Math.round(match.mrpPaise / 100) : price;
          const updatedVariant: ProductVariantDetail = {
            id: match.id,
            label: match.unit || '1 pc',
            price,
            mrp,
            unitPriceLabel: `₹${price}/${match.unit || '1 pc'}`,
            inStock: match.isInStock,
            discountPercent: mrp > price ? Math.round(((mrp - price) / mrp) * 100) : undefined,
          };
          const relatedLive: ProductItem[] = items
            .filter(
              (other) =>
                other.id !== match.id &&
                other.isInStock &&
                (other.vendorId === match.vendorId || other.categorySlug === match.categorySlug)
            )
            .slice(0, 6)
            .map((other) => {
              const oPrice = Math.round(other.pricePaise / 100);
              const oMrp = other.mrpPaise ? Math.round(other.mrpPaise / 100) : oPrice;
              return {
                id: other.id,
                name: other.nameEn,
                quantityLabel: other.unit || '1 pc',
                price: oPrice,
                mrp: oMrp,
                rating: 4.8,
                ratingCount: 0,
                deliveryMins: matchedVendor?.deliveryTimeMins ? `${matchedVendor.deliveryTimeMins} MINS` : '9 MINS',
                imageUrl: other.photoUrl || '',
                inStock: other.isInStock,
                category: other.categorySlug || 'groceries',
                vendorId: other.vendorId,
              };
            });

          setSelectedVariant(updatedVariant);
          setProduct({
            id: match.id,
            name: match.nameEn,
            shortDescription:
              (match as any).descriptionEn ||
              `${match.nameEn} (${match.unit || 'Standard Pack'}) sourced from ${matchedVendor?.shopName || 'verified local stores'}.`,
            categoryId: match.categorySlug || 'groceries',
            categoryName: match.categoryName || 'Groceries & Kitchen',
            images: match.photoUrl ? [match.photoUrl] : [],
            deliveryMins: matchedVendor?.deliveryTimeMins ? `${matchedVendor.deliveryTimeMins} MINS` : '9 MINS',
            variants: [updatedVariant],
            offers: [
              {
                id: 'offer-free-del',
                title: 'Free Delivery on orders ₹200+',
                description: 'Applies automatically in Cart on eligible orders.',
              },
              {
                id: 'offer-upi',
                title: 'Instant UPI & Pay on Delivery',
                description: 'Pay seamlessly via Razorpay UPI or on delivery.',
              },
            ],
            attributes: [
              {
                id: 'highlights',
                title: 'Highlights',
                rows: [
                  { label: 'Unit', value: match.unit || '1 pc' },
                  { label: 'Store', value: matchedVendor?.shopName || 'Local Store' },
                  { label: 'Category', value: match.categoryName || match.categorySlug || 'Groceries' },
                  { label: 'Availability', value: match.isInStock ? 'In Stock' : 'Out of Stock' },
                ],
              },
            ],
            similarProducts: relatedLive,
          });
        } else {
          if (passedVendorId) {
            const matchedVendor = vendors.find((v) => v.id === passedVendorId);
            if (matchedVendor) setLiveShop(matchedVendor);
          }
          setProduct((prev) => ({
            ...prev,
            name: prev.name === 'Loading product...' ? 'Product Unavailable' : prev.name,
            shortDescription: 'This product may be out of stock or removed by the store.',
          }));
        }
      }
    );
    return () => {
      active = false;
    };
  }, [productId, passedVendorId]);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetY = event.nativeEvent.contentOffset.y;
    setIsCollapsedBarVisible(offsetY > 220);
  };

  const handleCategoryLink = () => {
    navigation.navigate('ItemList', {
      categoryId: product.categoryId,
      title: product.categoryName,
    });
  };

  const handleOffersPress = () => {
    Alert.alert(
      'Available Payment Offers',
      '1. Apply store & cart coupons directly inside Cart.\n2. Instant UPI & Pay on Delivery available.\n3. Free Delivery automatically applied on orders ₹200+.',
      [{ text: 'Got it' }]
    );
  };

  const handleSimilarProductPress = (simProduct: ProductItem) => {
    navigation.push('ProductDetail', {
      productId: simProduct.id,
    });
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent={true} />

      {/* 1. Collapsed Pinned App Bar (revealed on scroll) */}
      <DetailCollapsedAppBar
        visible={isCollapsedBarVisible}
        productName={product.name}
        isWishlisted={isWishlisted}
        onBackPress={() => navigation.goBack()}
        onWishlistToggle={handleWishlistToggle}
      />

      {/* 2. Scrollable Detail Feed */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        bounces={true}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Hero Gallery with Image Carousel & Floating Top Buttons */}
        <DetailHeroGallery
          images={product.images}
          deliveryMins={product.deliveryMins}
          productName={product.name}
          isWishlisted={isWishlisted}
          onBackPress={() => navigation.goBack()}
          onWishlistToggle={handleWishlistToggle}
        />

        {/* Info Card with Title, Description, Quantity & Variant Selector */}
        <ProductInfoCard
          product={product}
          selectedVariant={selectedVariant}
          shop={resolvedShop}
          onSelectVariant={(v) => setSelectedVariant(v)}
          onCategoryLinkPress={handleCategoryLink}
          onStorePress={(s) => navigation.navigate('VendorShop', { vendorId: s.id, shop: s })}
        />

        {/* Payment Offers Card */}
        <PaymentOffersCard
          offers={product.offers}
          onOffersPress={handleOffersPress}
        />

        {/* Trust Strip Card (48H Refund, Fast Delivery, 24/7 Support) */}
        <TrustStripCard />

        {/* Product Attributes Tabs Card (Highlights, Description, Benefits, Storage) */}
        <ProductAttributesCard tabs={product.attributes} />

        {/* Similar Products Carousel */}
        <SimilarProductsSection
          products={product.similarProducts}
          onProductPress={handleSimilarProductPress}
        />

        {/* Bottom spacer so content is never hidden behind the bottom bar */}
        <View
          style={{
            height:
              Math.max(insets.bottom, 16) + (totalItemsCount > 0 ? 114 : 74),
          }}
        />
      </ScrollView>

      {/* 3. Pinned Detail Bottom Bar with Floating Cart Strip */}
      <DetailBottomBar
        variant={selectedVariant}
        productName={product.name}
        productImage={product.images[0] || ''}
        vendorId={resolvedShop.id}
        vendorName={resolvedShop.shopName}
        onViewCart={() => navigation.navigate('Cart')}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#EEF2F8',
  },
  scrollContent: {
    paddingBottom: 20,
  },
});

