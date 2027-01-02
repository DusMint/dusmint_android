import axios, { AxiosInstance } from 'axios';
import {
  UserProfile,
  Address,
  ClusterInfo,
  DeliverySlot,
  VendorShop,
  CatalogueCategory,
  CatalogueItem,
  CreateOrderPayload,
  DusmintCoupon,
  OrderSummary,
  QualityClaimPayload,
  SearchItemsWithAlternativesResponse,
  VoiceQueryLogPayload,
} from './types';

const SUPABASE_BASE_URL =
  process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://llvulxhjpyztuoorcacz.supabase.co';
const SUPABASE_REST_URL = `${SUPABASE_BASE_URL.replace(/\/+$/, '')}/rest/v1`;
const SUPABASE_ANON_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxsdnVseGhqcHl6dHVvb3JjYWN6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMwNzExNjAsImV4cCI6MjA5ODY0NzE2MH0.yVEm7ra2IjJ6xZWIIQj9KBJbCdsE6KItkLOjHM64zcU';

let onNetworkStatusCallback: ((isOffline: boolean) => void) | null = null;

export const registerNetworkStatusCallback = (cb: (isOffline: boolean) => void) => {
  onNetworkStatusCallback = cb;
};

export class DusmintApiClient {
  private client: AxiosInstance;
  private supabase: AxiosInstance;
  private authToken: string | null = null;
  private currentUserId: string = '';

  constructor(baseURL: string = process.env.EXPO_PUBLIC_API_URL || 'https://api.riksho.com/api/v1') {
    this.client = axios.create({
      baseURL,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.supabase = axios.create({
      baseURL: SUPABASE_REST_URL,
      timeout: 30000,
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
    });

    this.client.interceptors.request.use((config) => {
      if (this.authToken) {
        config.headers.Authorization = `Bearer ${this.authToken}`;
      }
      return config;
    });

    this.client.interceptors.response.use(
      (response) => {
        onNetworkStatusCallback?.(false);
        return response;
      },
      (error) => {
        if (
          !error.response ||
          error.code === 'ECONNREFUSED' ||
          error.code === 'ENOTFOUND' ||
          error.message?.includes('Network Error') ||
          error.message?.includes('timeout')
        ) {
          onNetworkStatusCallback?.(true);
        }
        return Promise.reject(error);
      }
    );
  }

  public setAuthToken(token: string | null, userId?: string) {
    this.authToken = token;
    if (userId !== undefined) {
      this.currentUserId = userId;
    }
  }

  public setUserId(userId: string) {
    this.currentUserId = userId;
  }

  // --- Auth & Profile ---
  async sendPhoneOtp(phone: string): Promise<{ success: boolean; message: string; devOtp?: string }> {
    const res = await this.client.post('/auth/otp/send', { phone });
    return res.data;
  }

  async verifyPhoneOtp(phone: string, otp: string): Promise<{ token: string; user: UserProfile }> {
    const res = await this.client.post('/auth/otp/verify', { phone, otp });
    return res.data;
  }

  async registerPushToken(
    token: string,
    platform: 'android' | 'ios' = 'android',
    app: 'dusmint_customer' | 'dusmint_vendor' = 'dusmint_customer'
  ): Promise<{ success: boolean }> {
    const rootUrl = (this.client.defaults.baseURL || 'https://api.riksho.com/api/v1').replace(/\/api\/v1\/?$/, '');
    const res = await this.client.post(
      '/push/fcm-register',
      { token, platform, app },
      { baseURL: rootUrl }
    );
    return res.data;
  }

  async unregisterPushToken(
    token?: string,
    app: 'dusmint_customer' | 'dusmint_vendor' = 'dusmint_customer'
  ): Promise<void> {
    if (!this.authToken) return;
    try {
      const rootUrl = (this.client.defaults.baseURL || 'https://api.riksho.com/api/v1').replace(/\/api\/v1\/?$/, '');
      await this.client.post(
        '/push/fcm-unregister',
        { token, app },
        { baseURL: rootUrl }
      );
    } catch {
      // Best-effort cleanup on sign-out
    }
  }

  async getProfile(): Promise<UserProfile> {
    const res = await this.client.get('/user/profile');
    return res.data;
  }

  async updateProfile(updates: Partial<UserProfile>): Promise<UserProfile> {
    if (this.authToken) {
      const res = await this.client.patch('/user/profile', updates);
      return res.data;
    }
    if (this.currentUserId) {
      const payload: any = {};
      if (updates.fullName !== undefined) payload.name = updates.fullName;
      if (updates.email !== undefined) payload.email = updates.email;
      if (updates.preferredLanguage !== undefined) payload.language = updates.preferredLanguage;
      if (updates.isVegOnly !== undefined) payload.veg_only = updates.isVegOnly;
      if (updates.avatarUrl !== undefined) payload.avatar_url = updates.avatarUrl;

      const res = await this.supabase.patch(`/profiles?id=eq.${this.currentUserId}`, payload);
      if (res.data && res.data.length > 0) {
        const p = res.data[0];
        const rawEmail = p.email || updates.email;
        const cleanEmail = rawEmail && !rawEmail.toLowerCase().includes('@dusmint.com') ? rawEmail : undefined;
        return {
          id: p.id,
          phone: p.phone,
          fullName: p.name,
          email: cleanEmail,
          isEmailVerified: cleanEmail ? (updates.isEmailVerified ?? true) : false,
          preferredLanguage: p.language || 'en',
          trustTier: p.trust_tier || 1,
          isVegOnly: p.veg_only || false,
          avatarUrl: p.avatar_url,
          createdAt: p.created_at,
        };
      }
    }
    const res = await this.client.patch('/user/profile', updates);
    return res.data;
  }

  async deleteAccount(): Promise<{ success: boolean; mode?: string }> {
    const res = await this.client.delete('/user/account');
    return res.data;
  }

  async getUserRefunds(): Promise<{ totalProcessedRupees: number; refunds: any[] }> {
    const res = await this.client.get('/user/refunds');
    return res.data;
  }

  async submitServiceAreaRequest(payload: {
    userId?: string;
    category: string;
    latitude: number;
    longitude: number;
    address: string;
    pincode: string;
    areaName: string;
  }): Promise<{ success: boolean }> {
    const res = await this.client.post('/service-area-requests', payload);
    return res.data;
  }

  // --- Wishlist Management ---
  async getWishlist(): Promise<CatalogueItem[]> {
    try {
      const res = await this.client.get('/user/wishlist');
      if (Array.isArray(res.data)) {
        return res.data;
      }
    } catch {
      // fallback
    }
    return [];
  }

  async addToWishlist(itemId: string): Promise<boolean> {
    try {
      await this.client.post('/user/wishlist', { itemId });
      return true;
    } catch {
      return false;
    }
  }

  async removeFromWishlist(itemId: string): Promise<boolean> {
    try {
      await this.client.delete(`/user/wishlist/${itemId}`);
      return true;
    } catch {
      return false;
    }
  }

  async clearWishlist(): Promise<boolean> {
    try {
      await this.client.delete('/user/wishlist');
      return true;
    } catch {
      return false;
    }
  }

  // --- Cluster & Addresses ---
  async checkServiceability(lat: number, lng: number): Promise<ClusterInfo> {
    try {
      // Direct Supabase RPC check if available
      const rpcRes = await this.supabase.post('/rpc/check_cluster_serviceability', {
        p_lat: lat,
        p_lng: lng,
      });
      if (rpcRes.data && rpcRes.data.length > 0) {
        const c = rpcRes.data[0];
        return {
          clusterId: c.cluster_id,
          clusterName: c.cluster_name,
          city: c.city,
          isServiceable: c.is_serviceable,
          distanceMeters: c.distance_meters,
        };
      }
    } catch {
      // fallback to fastify
    }
    const res = await this.client.get('/clusters/check-serviceability', {
      params: { lat, lng },
    });
    return res.data;
  }

  async getSavedAddresses(): Promise<Address[]> {
    const filterCustomerAddresses = (rows: Address[]) =>
      rows.filter((a) => {
        const lbl = String(a.label || '').toLowerCase();
        if (lbl === 'shop' || lbl === 'receiver') return false;
        const combined = `${a.houseNo || ''} ${a.streetArea || ''} ${a.landmark || ''}`.toLowerCase();
        if (combined.includes('shanti heights') && combined.includes('vijay nagar')) return false;
        return true;
      });

    if (this.currentUserId) {
      try {
        // 1. Try Supabase RPC get_user_addresses
        const rpcRes = await this.supabase.post('/rpc/get_user_addresses', {
          p_user_id: this.currentUserId,
        });
        if (Array.isArray(rpcRes.data) && rpcRes.data.length > 0) {
          return filterCustomerAddresses(rpcRes.data);
        }

        // 2. Try direct Supabase table query
        const res = await this.supabase.get(
          `/addresses?user_id=eq.${this.currentUserId}&order=is_default.desc,created_at.desc`
        );
        if (res.data && res.data.length > 0) {
          return filterCustomerAddresses(
            res.data.map((a: any) => ({
              id: a.id,
              userId: a.user_id,
              clusterId: a.cluster_id,
              label: (a.label || 'home').toLowerCase() as any,
              houseNo: a.house || '',
              buildingName: a.landmark || '',
              streetArea: a.street_area || a.landmark || '',
              landmark: a.landmark || '',
              pincode: a.pincode || '',
              latitude: a.lat || 0,
              longitude: a.lng || 0,
              isDefault: a.is_default || false,
            }))
          );
        }
      } catch {
        // fallback to fastify
      }
    }
    try {
      const res = await this.client.get('/user/addresses');
      return Array.isArray(res.data) ? filterCustomerAddresses(res.data) : [];
    } catch {
      return [];
    }
  }

  async saveAddress(address: Partial<Address>): Promise<Address> {
    if (this.currentUserId && typeof address.latitude === 'number' && typeof address.longitude === 'number') {
      try {
        // 1. Try Supabase RPC save_user_address
        const rpcRes = await this.supabase.post('/rpc/save_user_address', {
          p_user_id: this.currentUserId,
          p_label: address.label || 'Home',
          p_house: address.houseNo || '',
          p_landmark: address.landmark || address.buildingName || '',
          p_street_area: address.streetArea || '',
          p_pincode: address.pincode || '',
          p_lat: address.latitude,
          p_lng: address.longitude,
          p_is_default: address.isDefault ?? true,
          p_cluster_id: address.clusterId || null,
        });
        if (rpcRes.data && rpcRes.data.id) {
          return rpcRes.data;
        }
      } catch {
        // fallback to fastify
      }
    }
    const res = await this.client.post('/user/addresses', address);
    return res.data;
  }

  async updateAddress(addressId: string, address: Partial<Address>): Promise<Address> {
    if (this.currentUserId && typeof address.latitude === 'number' && typeof address.longitude === 'number') {
      try {
        const rpcRes = await this.supabase.post('/rpc/update_user_address', {
          p_address_id: addressId,
          p_user_id: this.currentUserId,
          p_label: address.label || 'Home',
          p_house: address.houseNo || '',
          p_landmark: address.landmark || address.buildingName || '',
          p_street_area: address.streetArea || '',
          p_pincode: address.pincode || '',
          p_lat: address.latitude,
          p_lng: address.longitude,
          p_is_default: address.isDefault ?? true,
        });
        if (rpcRes.data && rpcRes.data.id) {
          return rpcRes.data;
        }
      } catch {
        // fallback to fastify
      }
    }
    const res = await this.client.put(`/user/addresses/${addressId}`, address);
    return res.data;
  }

  async saveReceiver(receiver: {
    name: string;
    phone: string;
    houseNo?: string;
    floorNo?: string;
    buildingStreet?: string;
    areaLocality?: string;
    latitude?: number;
    longitude?: number;
  }): Promise<boolean> {
    if (this.authToken) {
      try {
        await this.client.post('/user/receivers', receiver);
        return true;
      } catch (err: any) {
        if (err?.response?.status === 400) {
          throw err;
        }
      }
    }
    if (!this.currentUserId) return false;
    try {
      await this.supabase.post('/rpc/save_user_receiver', {
        p_user_id: this.currentUserId,
        p_name: receiver.name,
        p_phone: receiver.phone,
        p_house_no: receiver.houseNo || '',
        p_floor_no: receiver.floorNo || '',
        p_building_street: receiver.buildingStreet || '',
        p_area_locality: receiver.areaLocality || '',
        p_lat: receiver.latitude ?? null,
        p_lng: receiver.longitude ?? null,
      });
      return true;
    } catch {
      return false;
    }
  }

  async getSavedReceivers(): Promise<any[]> {
    if (this.authToken) {
      try {
        const res = await this.client.get('/user/receivers');
        if (Array.isArray(res.data)) {
          return res.data;
        }
      } catch {
        // Fallback below
      }
    }
    if (!this.currentUserId) return [];
    try {
      const rpcRes = await this.supabase.post('/rpc/get_user_receivers', {
        p_user_id: this.currentUserId,
      });
      return Array.isArray(rpcRes.data) ? rpcRes.data : [];
    } catch {
      return [];
    }
  }

  async deleteAddress(addressId: string): Promise<boolean> {
    if (this.currentUserId) {
      try {
        await this.supabase.post('/rpc/delete_user_address', {
          p_address_id: addressId,
          p_user_id: this.currentUserId,
        });
        return true;
      } catch {
        // fallback
      }
      try {
        await this.supabase.delete(`/addresses?id=eq.${addressId}&user_id=eq.${this.currentUserId}`);
        return true;
      } catch {
        // fallback
      }
    }
    try {
      await this.client.delete(`/user/addresses/${addressId}`);
      return true;
    } catch {
      return false;
    }
  }

  // --- Catalogue & Discovery ---
  async getCategories(clusterId?: string): Promise<CatalogueCategory[]> {
    try {
      const res = await this.supabase.get('/categories?is_active=eq.true&order=sort_order.asc');
      if (res.data && res.data.length > 0) {
        return res.data.map((c: any) => ({
          id: c.id,
          slug: c.slug,
          nameEn: c.name_en || c.name || 'Category',
          nameHi: c.name_hi,
          iconUrl: c.image_url || c.icon_url,
          displayOrder: c.sort_order || 0,
        }));
      }
    } catch {
      // fallback to fastify
    }
    if (!clusterId) return [];
    const res = await this.client.get(`/clusters/${clusterId}/categories`);
    return res.data;
  }

  async getAllVendors(): Promise<VendorShop[]> {
    const res = await this.client.get('/vendors');
    const list: VendorShop[] = Array.isArray(res.data) ? res.data : [];
    return list.filter((v) => typeof v.listedItemsCount !== 'number' || v.listedItemsCount > 0);
  }

  async getVendors(clusterId: string, categoryId?: string): Promise<VendorShop[]> {
    const res = await this.client.get(`/clusters/${clusterId}/vendors`, {
      params: { categoryId },
    });
    const list: VendorShop[] = Array.isArray(res.data) ? res.data : [];
    return list.filter((v) => typeof v.listedItemsCount !== 'number' || v.listedItemsCount > 0);
  }

  async getCatalogueItems(vendorId: string): Promise<CatalogueItem[]> {
    const res = await this.client.get(`/vendors/${vendorId}/items`);
    return res.data;
  }

  async getAllItems(categoryId?: string): Promise<CatalogueItem[]> {
    try {
      let query = '/items?in_stock=eq.true&select=*,vendors(name,category)';
      if (categoryId) query += `&category_id=eq.${categoryId}`;
      const res = await this.supabase.get(query);
      if (res.data && res.data.length > 0) {
        return res.data.map((i: any) => ({
          id: i.id,
          vendorId: i.vendor_id || 'vendor-default',
          vendorName: i.vendors?.name || 'Local Dukandar',
          categoryId: i.category_id || 'cat-general',
          nameEn: i.name_en || i.name || 'Fresh Item',
          nameHi: i.name_hi || i.name_en || i.name,
          unit: i.unit || '1 pc',
          stepQuantity: 1,
          pricePaise: Math.round(Number(i.price || 0) * 100),
          mrpPaise: i.mrp ? Math.round(Number(i.mrp) * 100) : undefined,
          photoUrl: i.photo_url || i.image_url,
          isInStock: i.in_stock !== false,
        }));
      }
    } catch {
      // fallback to fastify
    }
    const res = await this.client.get('/items', {
      params: categoryId ? { categoryId } : undefined,
    });
    return res.data;
  }

  async searchItems(clusterId: string, query: string): Promise<CatalogueItem[]> {
    const trimmed = (query || '').trim();
    if (!clusterId || !trimmed) return [];
    const res = await this.client.get(`/clusters/${encodeURIComponent(clusterId)}/search`, {
      params: { q: trimmed },
      headers: this.currentUserId ? { 'X-Dusmint-User-Id': this.currentUserId } : undefined,
    });
    return Array.isArray(res.data) ? res.data : [];
  }

  async searchItemsWithMeta(
    clusterId: string,
    query: string,
    options?: { signal?: AbortSignal; includeAlternatives?: boolean }
  ): Promise<SearchItemsWithAlternativesResponse> {
    const trimmed = (query || '').trim();
    if (!clusterId || !trimmed) return { items: [], alternatives: [] };
    const res = await this.client.get(`/clusters/${encodeURIComponent(clusterId)}/search`, {
      params: {
        q: trimmed,
        includeAlternatives: options?.includeAlternatives ? 'true' : undefined,
      },
      signal: options?.signal,
      headers: this.currentUserId ? { 'X-Dusmint-User-Id': this.currentUserId } : undefined,
    });
    if (Array.isArray(res.data)) {
      return { items: res.data, alternatives: [] };
    }
    const payload = res.data as Partial<SearchItemsWithAlternativesResponse> | null;
    return {
      items: Array.isArray(payload?.items) ? payload.items : [],
      alternatives: Array.isArray(payload?.alternatives) ? payload.alternatives : [],
    };
  }

  // --- Slots & Ordering ---
  async getDeliverySlots(clusterId: string): Promise<DeliverySlot[]> {
    const res = await this.client.get(`/clusters/${clusterId}/slots`);
    return res.data;
  }

  async createOrder(
    payload: CreateOrderPayload
  ): Promise<{
    orderId: string;
    orderCode: string;
    razorpayOrderId?: string | null;
    amountPaise?: number;
    keyId?: string;
    paymentSessionId?: string;
    upiIntentUrl?: string;
  }> {
    try {
      // Primary: Fastify backend creates the DM-MMDD-XXXX order, notifies vendors via WebSocket + FCM, and returns payment session
      const res = await this.client.post('/orders', payload);
      if (res.data && res.data.orderId) {
        return res.data;
      }
    } catch (err: any) {
      if (err?.response) {
        throw err;
      }
      // Never silently create an unpaid RPC order for prepaid Razorpay flows or coupon orders
      const mode = String(payload.paymentMode || '').toLowerCase();
      if (mode !== 'upi_on_delivery' || payload.couponCode) {
        throw err;
      }
    }

    // Offline/unreachable fallback (Cash / UPI on Delivery without coupon only): Direct Supabase Serverless Atomic RPC
    const rpcRes = await this.supabase.post('/rpc/place_order_atomic', {
      p_user_id: this.currentUserId,
      p_cluster_id: payload.clusterId,
      p_slot_id: payload.deliverySlotId,
      p_address_id: payload.addressId,
      p_payment_mode: payload.paymentMode,
      p_substitution_pref: payload.substitutionPreference || 'remove',
      p_items: payload.items,
      p_customer_notes: payload.customerNotes || null,
    });

    if (rpcRes.data && rpcRes.data.orderId) {
      return {
        orderId: rpcRes.data.orderId,
        orderCode: rpcRes.data.orderCode,
        paymentSessionId: `session_${rpcRes.data.orderId.slice(0, 8)}`,
      };
    }

    throw new Error('Could not create order');
  }

  async checkOrderPaymentStatus(
    orderId: string
  ): Promise<{ paid: boolean; orderId: string; status: string; acceptDeadline?: string }> {
    const res = await this.client.post(`/orders/${orderId}/check-payment-status`);
    return res.data;
  }

  async verifyOrderPayment(
    orderId: string,
    payload: {
      razorpay_order_id: string;
      razorpay_payment_id: string;
      razorpay_signature: string;
    }
  ): Promise<{ verified: boolean; orderId: string; status: string; acceptDeadline?: string }> {
    const res = await this.client.post(`/orders/${orderId}/verify-payment`, payload);
    return res.data;
  }

  async getAvailableCoupons(): Promise<DusmintCoupon[]> {
    const res = await this.client.get('/coupons');
    return Array.isArray(res.data?.coupons) ? res.data.coupons : [];
  }

  async validateCoupon(
    code: string,
    itemTotalPaise: number
  ): Promise<{ valid: boolean; discountPaise?: number; coupon?: DusmintCoupon; message?: string }> {
    const res = await this.client.post('/coupons/validate', { code, itemTotalPaise });
    return res.data;
  }

  async getOrders(): Promise<OrderSummary[]> {
    try {
      const res = await this.client.get('/orders');
      if (Array.isArray(res.data)) {
        return res.data;
      }
    } catch {
      // Fallback seamlessly to Supabase RPC
    }

    if (!this.currentUserId) return [];
    const rpcRes = await this.supabase.post('/rpc/get_customer_orders_json', {
      p_user_id: this.currentUserId,
      p_limit: 20,
      p_offset: 0,
    });
    return Array.isArray(rpcRes.data) ? rpcRes.data : [];
  }

  async getOrderDetail(orderId: string): Promise<OrderSummary> {
    try {
      const res = await this.client.get(`/orders/${orderId}`);
      if (res.data && res.data.id) {
        return res.data;
      }
    } catch {
      // Fallback seamlessly to Supabase RPC if userId is known
    }

    if (!this.currentUserId) {
      throw new Error('Unable to load order details');
    }
    const rpcRes = await this.supabase.post('/rpc/get_order_details_json', {
      p_order_id: orderId,
      p_user_id: this.currentUserId,
    });
    return rpcRes.data;
  }

  async cancelOrder(orderId: string, reason?: string): Promise<{ success: boolean; status: string; refundInitiated?: boolean }> {
    const res = await this.client.post(`/orders/${orderId}/cancel`, { reason });
    return res.data;
  }

  // --- Claims & Trust ---
  async scanSealAndOpenBag(orderId: string, sealQr: string): Promise<{ claimWindowExpiresAt: string }> {
    if (this.currentUserId) {
      try {
        const rpcRes = await this.supabase.post('/rpc/verify_order_seal', {
          p_order_id: orderId,
          p_seal_qr: sealQr,
          p_user_id: this.currentUserId,
        });
        if (rpcRes.data && rpcRes.data.claimWindowExpiresAt) {
          return { claimWindowExpiresAt: rpcRes.data.claimWindowExpiresAt };
        }
      } catch {
        // Fallback seamlessly to Fastify Node.js server
      }
    }

    const res = await this.client.post(`/orders/${orderId}/scan-seal`, { sealQr });
    return res.data;
  }

  async submitQualityClaim(
    payload: QualityClaimPayload
  ): Promise<{ claimId: string; status: string; decision: string; refundAmount?: number; message?: string }> {
    const res = await this.client.post('/claims', payload);
    return res.data;
  }

  async logVoiceQuery(payload: VoiceQueryLogPayload): Promise<void> {
    try {
      await this.client.post('/voice/logs', payload);
    } catch {
      // Non-blocking learning analytics
    }
  }
}

export const dusmintApi = new DusmintApiClient();
