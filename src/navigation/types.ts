import { NavigatorScreenParams } from '@react-navigation/native';
import { BillSummary } from '../screens/cart/data/cartData';
import { VendorShop } from '../api-client/types';

export type MainTabParamList = {
  HomeTab: undefined;
  BrowseTab: { categoryId?: string } | undefined;
  OrdersTab: undefined;
  AccountTab: undefined;
  // Compatibility aliases
  MenuTab?: undefined;
  OfferTab?: undefined;
  ProfileTab?: undefined;
  MoreTab?: undefined;
  CategoriesTab?: undefined;
};

export type RootStackParamList = {
  Splash: undefined;
  OnBoarding: undefined;
  Welcome: undefined;
  Login: { canGoBack?: boolean; fromModal?: boolean } | undefined;
  SignUp: undefined;
  UserOnboarding: undefined;
  Otp: { phone: string };
  Profile: undefined;
  OrdersList: undefined;
  MainTabs: NavigatorScreenParams<MainTabParamList>;
  ItemList: { categoryId?: string; vendorId?: string; title: string };
  WhatsOnYourMind: undefined;
  CategoryShops: { categoryId?: string; query?: string; title?: string };
  ProductDetail: { productId: string; initialVariantId?: string; vendorId?: string };
  VendorShop: {
    vendorId: string;
    shop?: VendorShop;
    initialCategory?: string;
    initialSearchQuery?: string;
  };
  Search: undefined;
  Cart: { selectedReceiver?: any; selectedPaymentMethod?: any } | undefined;
  Coupons: undefined;
  ReceiverLocation: { initialReceiver?: any } | undefined;
  PaymentMethods: { totalRupees?: string | number; selectedPaymentId?: string } | undefined;
  Wishlist: undefined;
  SlotAndAddress?: {
    bill?: BillSummary;
    grandTotalPaise?: number;
  };
  SelectLocation?: { returnSelected?: boolean };
  ConfirmLocationMap?: { initialAddress?: string; initialLocality?: string };
  LocationDetails: {
    editAddressId?: string;
    initialTag?: 'House' | 'Office' | 'Other';
    initialCustomTag?: string;
    initialHouseNo?: string;
    initialFloorNo?: string;
    initialBuildingStreet?: string;
    locality: string;
    fullAddress: string;
    latitude: number;
    longitude: number;
    pincode?: string;
    city?: string;
  };
  Payment: { orderId?: string };
  OrderSuccess: { orderId: string; orderCode: string };
  OrderDetail: { orderId: string };
  OrderWaiting: { orderId: string; orderCode: string };
  OrderTracking: {
    orderId: string;
    orderCode?: string;
    status?: string;
    deliveredAt?: string;
    items?: {
      id: string;
      name: string;
      price: number;
      quantity: number;
      imageUrl?: string;
      quantityLabel?: string;
    }[];
    totalRupees?: number;
    deliveryAddress?: string;
    paymentModeTitle?: string;
    storeName?: string;
    vendorId?: string;
  };
  ReportClaim: { orderId: string; orderItemId?: string };
  SavedAddresses: undefined;
  PaymentModes: undefined;
  Refunds: undefined;
  DusMintMoney: undefined;
  HelpSupport: undefined;
  Settings: undefined;
  SmartFeed?: { autoStartVoice?: boolean };
};
