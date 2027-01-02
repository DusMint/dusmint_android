/**
 * API Contracts and Data Models for Dusmint Mobile & Backend
 * Generated based on tech.md and Supabase SQL schema
 */

export interface UserProfile {
  id: string;
  phone: string;
  fullName?: string;
  email?: string;
  isEmailVerified?: boolean;
  preferredLanguage: 'en' | 'hi' | 'mr';
  trustTier: 1 | 2 | 3;
  isVegOnly: boolean;
  avatarUrl?: string;
  createdAt: string;
}

export interface Address {
  id: string;
  userId: string;
  clusterId?: string;
  label: 'home' | 'work' | 'other';
  houseNo: string;
  buildingName?: string;
  streetArea: string;
  landmark?: string;
  pincode: string;
  latitude: number;
  longitude: number;
  isDefault: boolean;
}

export interface ClusterInfo {
  clusterId: string;
  clusterName: string;
  city: string;
  distanceMeters: number;
  isServiceable: boolean;
}

export interface DeliverySlot {
  id: string;
  clusterId: string;
  name: string;
  slotType: 'morning' | 'evening';
  startTime: string; // HH:mm:ss
  endTime: string;
  orderCutoffTime: string;
  maxOrdersCapacity: number;
  isActive: boolean;
}

export interface VendorShop {
  id: string;
  clusterId: string;
  shopName: string;
  ownerName: string;
  ownerPhone?: string;
  category:
    | 'vegetables'
    | 'fruits'
    | 'dairy'
    | 'meat'
    | 'staples'
    | 'groceries'
    | 'bakery'
    | 'sweets'
    | 'medicine';
  categories?: string[];
  addressText: string;
  fssaiLicenseNo?: string;
  drugLicenseNo?: string;
  pharmacistName?: string;
  isDrugLicenseVerified?: boolean;
  rxEnabled?: boolean;
  score: number;
  isOpen: boolean;
  lat?: number | null;
  lng?: number | null;
  bannerPhotoUrl?: string;
  totalDeliveredOrders: number;
  distanceKm?: number;
  deliveryTimeMins?: number;
  offersText?: string;
  featuredDishImageUrl?: string;
  featuredDishName?: string;
  featuredDishPrice?: number;
  tags?: string[];
  areaName?: string;
  minOrderText?: string;
  badgeText?: string;
  ratingCount?: number;
  listedItemsCount?: number;
}

export interface CatalogueCategory {
  id: string;
  nameEn: string;
  nameHi?: string;
  slug: string;
  iconUrl?: string;
  displayOrder: number;
}

export interface CatalogueItem {
  id: string;
  vendorId: string;
  vendorName?: string;
  vendorIsOpen?: boolean;
  vendorDistanceKm?: number;
  deliveryTimeMins?: number;
  categoryId: string;
  categorySlug?: string;
  categoryName?: string;
  nameEn: string;
  nameHi?: string;
  unit: string;
  stepQuantity: number;
  pricePaise: number;
  mrpPaise?: number;
  mandiBandMinPaise?: number;
  mandiBandMaxPaise?: number;
  photoUrl?: string;
  isInStock: boolean;
  matchScore?: number;
}

export type OrderStatus =
  | 'placed'
  | 'awaiting_vendors'
  | 'confirmed'
  | 'packing'
  | 'ready'
  | 'ready_for_pickup'
  | 'rider_searching'
  | 'rider_assigned'
  | 'picking_up'
  | 'assigned_to_rider'
  | 'picked_up'
  | 'out_for_delivery'
  | 'on_the_way'
  | 'delivered'
  | 'completed'
  | 'partially_rejected'
  | 'cancelled';

export interface OrderCartItem {
  itemId: string;
  quantity: number;
  vendorId: string;
  pricePaise: number;
  unit: string;
  nameEn: string;
}

export interface CreateOrderPayload {
  clusterId: string;
  deliverySlotId: string;
  addressId: string;
  substitutionPreference?: 'replace_with_similar' | 'remove_if_unavailable';
  customerNotes?: string;
  items: {
    itemId: string;
    vendorId: string;
    quantity: number;
  }[];
  paymentMode:
    | 'upi_intent'
    | 'upi_on_delivery'
    | 'card_or_netbanking'
    | 'upi'
    | 'card'
    | 'wallet'
    | 'paylater'
    | 'netbanking';
  tipAmount?: number;
  distanceKm?: number;
  receiverDetails?: Record<string, any> | null;
  couponCode?: string | null;
}

export interface DusmintCoupon {
  id: string;
  code: string;
  coupon_type?: 'featured' | 'simple';
  icon_url?: string | null;
  terms_points?: string[];
  show_in_list?: boolean;
  discount_type: 'flat' | 'percent';
  discount_value: number;
  max_discount_rupees?: number | null;
  min_order_rupees: number;
  title?: string | null;
  description?: string | null;
  max_redemptions?: number | null;
  redemption_count?: number;
  expires_at?: string | null;
  is_active: boolean;
  is_deleted?: boolean;
}

export interface OrderSummary {
  id: string;
  orderCode: string;
  status: OrderStatus;
  slotName: string;
  itemCount: number;
  totalPaise: number;
  deliveryFeePaise: number;
  paymentMode: string;
  paymentStatus: string;
  deliveryOtp?: string; // 4-digit code presented to rider
  deliveryAddress?: string;
  destLat?: number;
  destLng?: number;
  distanceKm?: number;
  confirmedAt?: string;
  deliveredAt?: string;
  claimWindowExpiresAt?: string;
  rideId?: string;
  rider?: {
    rideId?: string;
    rideStatus?: string;
    name?: string;
    phone?: string;
    lat?: number;
    lng?: number;
    distanceKm?: number;
  };
  createdAt: string;
  items?: {
    id: string;
    name: string;
    price: number;
    quantity: number;
    quantityLabel?: string;
    status?: string;
    imageUrl?: string;
  }[];
  vendorParts: {
    id?: string;
    vendorId?: string;
    vendorName: string;
    shopCategory: string;
    vendorLat?: number;
    vendorLng?: number;
    status: string;
    subtotal?: number;
    acceptDeadline?: string;
    acceptedAt?: string;
    packedAt?: string;
    readyAt?: string;
    pickedUpAt?: string;
    packedWeightGrams?: number;
    proofPhotoUrl?: string;
    sealQrCode?: string;
  }[];
}

export type VoiceLogEventType =
  | 'search'
  | 'add_to_cart'
  | 'correction'
  | 'zero_result'
  | 'notify_request';

export interface VoiceQueryLogPayload {
  spokenText: string;
  normalizedText?: string;
  correctedText?: string | null;
  eventType?: VoiceLogEventType;
  matchedItemId?: string | null;
  wasAddedToCart: boolean;
  clusterId?: string | null;
  userId?: string | null;
}

export interface SearchItemsWithAlternativesResponse {
  items: CatalogueItem[];
  alternatives: CatalogueItem[];
}

export interface QualityClaimPayload {
  orderId: string;
  orderItemId?: string;
  claimType: 'underweight' | 'damaged_or_rotten' | 'missing_item' | 'incorrect_item';
  scannedSealQr?: string;
  claimedWeightGrams?: number;
  proofPhotoUrl?: string;
  customerRemarks?: string;
}
