import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  StatusBar,
  RefreshControl,
  Alert,
  Animated,
  Modal,
  TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuthStore } from '../../state/useAuthStore';
import { useCartStore } from '../../state/useCartStore';
import { useOrderStore, PlacedOrder } from '../../state/useOrderStore';
import { dusmintApi } from '@dusmint/api-client';
import { InstamartColors } from '../../ui/theme/instamartTheme';

// Data & Widgets
import {
  PROFILE_OPTIONS_DATA,
  ProfileUser,
  ProfileOption,
  PastOrder,
} from './data/profileData';
import { ProfileHeader } from './widgets/ProfileHeader';
import { DusMintOneBanner } from './widgets/DusMintOneBanner';
import { ProfileOptionsCard } from './widgets/ProfileOptionsCard';
import { PastOrdersSection } from './widgets/PastOrdersSection';
import { RateAppFeedbackCard } from './widgets/RateAppFeedbackCard';
import { AppVersionFooter } from './widgets/AppVersionFooter';
import { EditProfileModal } from './widgets/EditProfileModal';
import { LanguageSelectionSheet, TIER2_LANGUAGES } from './widgets/LanguageSelectionSheet';

interface Props {
  navigation: any;
}

export const ProfileScreen: React.FC<Props> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const route = useRoute();
  const isAccountTab = route.name === 'AccountTab';
  const authUser = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const addItem = useCartStore((s) => s.addItem);
  const storeOrders = useOrderStore((s) => s.orders);

  const [refreshing, setRefreshing] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isLanguageSheetOpen, setIsLanguageSheetOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastAnim = useRef(new Animated.Value(40)).current;
  const toastOpacity = useRef(new Animated.Value(0)).current;

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    Animated.parallel([
      Animated.spring(toastAnim, {
        toValue: 0,
        useNativeDriver: true,
        tension: 80,
        friction: 9,
      }),
      Animated.timing(toastOpacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();

    setTimeout(() => {
      Animated.parallel([
        Animated.timing(toastAnim, {
          toValue: 40,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(toastOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start(() => {
        setToastMessage(null);
      });
    }, 2400);
  }, [toastAnim, toastOpacity]);

  // Synchronize orders with backend/Supabase API
  const syncBackendOrders = useCallback(async () => {
    const { isAuthenticated: authed, token } = useAuthStore.getState();
    if (!authed || !token) {
      setRefreshing(false);
      return;
    }
    try {
      const backendOrders = await dusmintApi.getOrders();
      if (backendOrders && backendOrders.length > 0) {
        backendOrders.forEach((bo: any) => {
          const items: any[] = Array.isArray(bo.items) ? bo.items : [];

          const mapped: PlacedOrder = {
            id: bo.id,
            orderCode: bo.orderCode || 'DM-ORDER',
            status: bo.status || 'placed',
            slotName: bo.slotName || 'Instant 9 Mins',
            createdAt: bo.createdAt || new Date().toISOString(),
            items,
            itemCount: bo.itemCount || items.reduce((acc, i) => acc + (i.quantity || 1), 0),
            totalRupees: Math.round((bo.totalPaise || 0) / 100),
            deliveryFeeRupees: Math.round((bo.deliveryFeePaise || 0) / 100),
            deliveryOtp: bo.deliveryOtp || undefined,
            deliveryAddress: bo.deliveryAddress || 'Saved Delivery Address',
            paymentModeTitle: bo.paymentMode || 'Online UPI',
            storeName: bo.vendorParts?.[0]?.vendorName || 'Local Store',
            vendorId: bo.vendorParts?.[0]?.vendorId || '',
          };

          useOrderStore.getState().addOrder(mapped);
        });
      }
    } catch (e: any) {
      if (e?.response?.status !== 401) {
        console.warn('Profile orders sync error:', e);
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    syncBackendOrders();
  }, [syncBackendOrders]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    syncBackendOrders();
  }, [syncBackendOrders]);

  // Active User representation (Real authenticated user details)
  const phoneDigits = authUser?.phone ? authUser.phone.replace(/[^0-9]/g, '') : '';
  const cleanPhone10 = phoneDigits.slice(-10);

  const rawEmail = authUser?.email;
  const isDummyEmail = !rawEmail || rawEmail.toLowerCase().includes('@dusmint.com');
  const validEmail = isDummyEmail ? undefined : rawEmail;

  const currentUser: ProfileUser = {
    id: authUser?.id || '',
    fullName: authUser?.fullName || 'Guest User',
    phone: cleanPhone10 ? `+91 ${cleanPhone10}` : 'Not signed in',
    email: validEmail,
    isEmailVerified: authUser?.isEmailVerified ?? !!validEmail,
    tolaBalance: 0,
  };

  // Map real orders from Zustand / Supabase DB into PastOrder display cards
  const pastOrders: PastOrder[] = useMemo(() => {
    if (!storeOrders || storeOrders.length === 0) {
      return [];
    }

    return storeOrders.map((o) => {
      const itemsSummary = o.items.map((i) => `${i.name} x${i.quantity}`).join(', ');
      
      const orderDate = new Date(o.createdAt);
      const isToday = new Date().toDateString() === orderDate.toDateString();
      const dateText = isToday
        ? `Today, ${orderDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}`
        : orderDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

      let displayStatus: 'Delivered' | 'Cancelled' | 'Out for Delivery' | 'Packing' = 'Delivered';
      if (o.status === 'delivered') displayStatus = 'Delivered';
      else if (o.status === 'cancelled') displayStatus = 'Cancelled';
      else if (o.status === 'on_the_way') displayStatus = 'Out for Delivery';
      else displayStatus = 'Packing';

      return {
        id: o.id,
        orderNumber: o.orderCode,
        storeName: o.storeName || 'Local Store',
        address: o.deliveryAddress || 'Saved Delivery Address',
        dateTime: dateText,
        status: displayStatus,
        itemsSummary: itemsSummary || 'Fresh Mandi & Kirana Items',
        totalPaise: Math.round(o.totalRupees * 100),
        items: o.items.map((i) => ({
          id: i.id,
          name: i.name,
          qty: i.quantity,
          pricePaise: Math.round(i.price * 100),
        })),
      };
    });
  }, [storeOrders]);

  const handleBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('MainTabs', { screen: 'HomeTab' });
    }
  };

  const handleHelp = () => {
    navigation.navigate('HelpSupport');
  };

  const handleLogout = () => {
    setIsLogoutModalOpen(true);
  };

  const confirmLogout = () => { if (isLoggingOut) return; setIsLoggingOut(true); setTimeout(() => { setIsLogoutModalOpen(false); setIsLoggingOut(false); logout(); navigation.reset({ index: 0, routes: [{ name: 'Login' }] }); }, 150); };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete Account',
      'This will permanently remove your account details and saved addresses. Are you sure?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await dusmintApi.deleteAccount();
              logout();
              navigation.reset({
                index: 0,
                routes: [{ name: 'Login' }],
              });
            } catch (err: any) {
              Alert.alert(
                'Deletion Failed',
                err?.response?.data?.message ||
                  'Could not delete your account right now. Please try again or contact support.'
              );
            }
          },
        },
      ]
    );
  };

  const handleEditProfile = () => {
    setIsEditModalOpen(true);
  };

  const handleOptionPress = (option: ProfileOption) => {
    if (option.id === 'opt-language') {
      setIsLanguageSheetOpen(true);
    } else if (option.route) {
      navigation.navigate(option.route);
    }
  };

  const handleReorder = (order: PastOrder) => {
    const matched = storeOrders.find((o) => o.id === order.id);
    const vendorId = matched?.vendorId || '';
    if (!vendorId) {
      navigation.navigate('OrdersList');
      return;
    }
    order.items.forEach((item) => {
      const matchedItem = matched?.items.find((mi) => mi.id === item.id || mi.name === item.name);
      const catalogId = matchedItem?.itemId || item.id;
      const qty = Math.max(1, Number(item.qty || 1));
      addItem({
        id: catalogId,
        vendorId,
        vendorName: matched?.storeName || order.storeName,
        categoryId: 'cat-reorder',
        nameEn: item.name,
        unit: matchedItem?.quantityLabel || '1 pack',
        stepQuantity: 1,
        pricePaise: item.pricePaise,
        isInStock: true,
      });
      if (qty > 1) {
        useCartStore.getState().setItemQuantity(catalogId, qty, false);
      }
    });

    Alert.alert(
      'Items Added to Cart',
      `${order.items.length} items from order ${order.orderNumber} added to your cart.`,
      [
        { text: 'Continue Shopping', style: 'cancel' },
        {
          text: 'View Cart',
          onPress: () => navigation.navigate('Cart'),
        },
      ]
    );
  };

  const handleViewDetails = (order: PastOrder) => {
    const matched = storeOrders.find((o) => o.id === order.id);
    const orderStatus = matched?.status || (order.status.toLowerCase() === 'delivered' ? 'delivered' : 'packing');
    navigation.navigate('OrderTracking', {
      orderId: order.id,
      orderCode: order.orderNumber,
      status: orderStatus,
      deliveredAt: order.dateTime,
      items: matched?.items || order.items.map((i) => ({
        id: i.id,
        name: i.name,
        price: Math.round(i.pricePaise / 100),
        quantity: i.qty,
        quantityLabel: '1 pc',
      })),
      totalRupees: matched ? matched.totalRupees : Math.round(order.totalPaise / 100),
      deliveryAddress: matched?.deliveryAddress || order.address || 'Saved Delivery Address',
      paymentModeTitle: matched?.paymentModeTitle || 'Online UPI',
      storeName: matched?.storeName || order.storeName,
      vendorId: matched?.vendorId,
    });
  };

  const handleStartShopping = () => {
    navigation.navigate('MainTabs', { screen: 'HomeTab' });
  };

  const preferredLanguage = useAuthStore((s) => s.preferredLanguage);
  const optionsWithLang = useMemo(() => {
    const curLang = TIER2_LANGUAGES.find((l) => l.code === preferredLanguage);
    const label = curLang ? curLang.nameEn : 'English';
    return PROFILE_OPTIONS_DATA.map((opt) =>
      opt.id === 'opt-language' ? { ...opt, badgeText: label } : opt
    );
  }, [preferredLanguage]);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom: isAccountTab
              ? Math.max(insets.bottom, 14) + 120
              : Math.max(insets.bottom, 16) + 24,
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#22C55E']}
          />
        }
      >
        {/* 1. Header with Gradient, User info, Help pill & Menu */}
        <ProfileHeader
          user={currentUser}
          onBackPress={handleBack}
          onHelpPress={handleHelp}
          onLogoutPress={handleLogout}
          onDeleteAccountPress={handleDeleteAccount}
          onEditProfilePress={handleEditProfile}
          onLanguagePress={() => setIsLanguageSheetOpen(true)}
        />

        {/* 2. DusMint One Membership Banner */}
        <DusMintOneBanner />

        {/* 3. The Long Sector Options Card (Past Orders, Saved Address, Payment Modes, Refunds, Wallet, Wishlist, Rewards) */}
        <ProfileOptionsCard
          options={optionsWithLang}
          onOptionPress={handleOptionPress}
        />

        {/* 4. Play Store Rating & Feedback Card */}
        <RateAppFeedbackCard />

        {/* 4. App Version Footer */}
        <AppVersionFooter />
      </ScrollView>

      {/* Instamart-style Edit Profile Modal Sheet */}
      <EditProfileModal
        visible={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onProfileUpdated={() => {
          showToast('Profile updated successfully');
        }}
      />

      {/* Custom Branded Log Out Modal */}
      <Modal
        visible={isLogoutModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsLogoutModalOpen(false)}
      >
        <View style={styles.logoutBackdrop}>
          <View style={styles.logoutCard}>
            <View style={styles.logoutIconCircle}>
              <Ionicons name="log-out-outline" size={24} color="#DC2626" />
            </View>
            <Text style={styles.logoutTitle}>Log out?</Text>
            <Text style={styles.logoutSubtitle}>
              You can sign back in anytime with your mobile number.
            </Text>
            <View style={styles.logoutActionsRow}>
              <TouchableOpacity
                style={styles.logoutCancelBtn}
                onPress={() => setIsLogoutModalOpen(false)}
                disabled={isLoggingOut} activeOpacity={0.8}
              >
                <Text style={styles.logoutCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.logoutConfirmBtn}
                onPress={confirmLogout}
                disabled={isLoggingOut} activeOpacity={0.85}
              >
                {isLoggingOut ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.logoutConfirmText}>Log Out</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Sleek Modern Floating Toast Pill */}
      {toastMessage && (
        <Animated.View
          style={[
            styles.toastContainer,
            {
              bottom: isAccountTab
                ? Math.max(insets.bottom, 14) + 74
                : Math.max(insets.bottom, 16) + 12,
              transform: [{ translateY: toastAnim }],
              opacity: toastOpacity,
            },
          ]}
        >
          <Ionicons name="checkmark-circle" size={18} color="#10B981" style={{ marginRight: 8 }} />
          <Text style={styles.toastText}>{toastMessage}</Text>
        </Animated.View>
      )}
      {/* Tier-2 App Language Selection Bottom Sheet */}
      <LanguageSelectionSheet
        visible={isLanguageSheetOpen}
        onClose={() => setIsLanguageSheetOpen(false)}
        onSelectLanguage={(lang) => {
          showToast(`Language set to ${lang.nameEn} (${lang.nameNative})`);
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollContent: {
    paddingBottom: 20,
  },
  toastContainer: {
    position: 'absolute',
    bottom: 24,
    alignSelf: 'center',
    backgroundColor: '#1E293B',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
    zIndex: 9999,
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontFamily: 'PlusJakartaSans-Medium',
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  logoutBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  logoutCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  logoutIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FEF2F2',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  logoutTitle: {
    fontSize: 18,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#0F172A',
    marginBottom: 6,
    textAlign: 'center',
  },
  logoutSubtitle: {
    fontSize: 14,
    fontFamily: 'PlusJakartaSans-Regular',
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 22,
  },
  logoutActionsRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  logoutCancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoutCancelText: {
    fontSize: 15,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#0F172A',
    lineHeight: 19,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  logoutConfirmBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#DC2626',
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoutConfirmText: {
    fontSize: 15,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#FFFFFF',
    lineHeight: 19,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
});
