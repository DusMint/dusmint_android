import React, { useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Vibration,
  Image,
  Linking,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useCartStore } from '../../state/useCartStore';

export const CustomVendorTabBar: React.FC<BottomTabBarProps> = ({
  state,
  navigation,
}) => {
  const insets = useSafeAreaInsets();
  const totalItemsCount = useCartStore((state) => state.getTotalItemsCount());

  const currentTabRoute = state.routes[state.index];
  const currentTabName = currentTabRoute?.name || 'HomeTab';
  const nestedIndex = currentTabRoute?.state?.index ?? 0;
  const nestedRouteName =
    currentTabRoute?.state?.routes?.[nestedIndex]?.name || '';

  const isOnProfile = currentTabName === 'AccountTab';
  const isOnDashboard = !isOnProfile && nestedIndex === 0;

  // Hide on Search, Cart, Wishlist, SmartFeed, or any nested sub-page inside Profile/Tabs
  const hiddenRoutes = ['Search', 'Cart', 'Wishlist', 'SmartFeed'];
  const shouldHideBar =
    nestedIndex > 0 ||
    hiddenRoutes.includes(currentTabName) ||
    hiddenRoutes.includes(nestedRouteName);

  // Smooth animation: 0 = Dashboard (Riksho visible, label "Profile"), 1 = Profile (Riksho slid out right, label "Dashboard")
  const transitionAnim = useRef(new Animated.Value(isOnProfile ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(transitionAnim, {
      toValue: isOnProfile ? 1 : 0,
      duration: 320,
      useNativeDriver: true,
    }).start();
  }, [isOnProfile, transitionAnim]);

  const handleRikshoPress = useCallback(async () => {
    Vibration.vibrate(25);
    const deepLink = 'riksho://';
    const playStoreMarketUrl = 'market://details?id=com.riksho.customer';
    const playStoreWebUrl =
      'https://play.google.com/store/apps/details?id=com.riksho.customer';

    // Try opening Riksho app directly first (bypasses Android 11+ canOpenURL visibility restriction)
    try {
      await Linking.openURL(deepLink);
      return;
    } catch {
      // Riksho app not installed or scheme not handled; fall back to Play Store
    }

    try {
      await Linking.openURL(playStoreMarketUrl);
    } catch {
      try {
        await Linking.openURL(playStoreWebUrl);
      } catch (err) {
        console.warn('Failed to open Riksho app/store link', err);
      }
    }
  }, []);

  // If cart sticky bar is active or on sub-pages (Search, Cart, Wishlist, Profile sub-pages), hide the floating bar
  if (shouldHideBar) {
    return null;
  }

  const bottomOffset = Math.max(insets.bottom, Platform.OS === 'android' ? 14 : 12) + 8;

  return (
    <View
      style={[styles.floatingRow, { bottom: bottomOffset }]}
      pointerEvents="box-none"
    >
      {/* Left/Center 2-Pill Capsule: Speak Here + Profile */}
      <View style={styles.dualPillContainer}>
        <TouchableOpacity
          activeOpacity={0.88}
          onPress={() => {
            Vibration.vibrate(25);
            navigation.navigate('SmartFeed' as any);
          }}
          accessibilityRole="button"
          accessibilityLabel="Speak Here"
          style={styles.speakPillActive}
        >
          <Ionicons name="mic" size={17} color="#FFFFFF" />
          <Text style={styles.speakPillText}>Speak Here</Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => {
            Vibration.vibrate(15);
            if (isOnProfile) {
              navigation.navigate('HomeTab' as any);
            } else {
              navigation.navigate('AccountTab' as any);
            }
          }}
          accessibilityRole="button"
          accessibilityLabel={isOnProfile ? 'Dashboard' : 'Profile'}
          style={styles.profilePill}
        >
          <Ionicons
            name={isOnProfile ? 'home-outline' : 'person-outline'}
            size={18}
            color="#1E293B"
          />
          <Animated.Text
            style={[
              styles.profilePillText,
              {
                opacity: transitionAnim.interpolate({
                  inputRange: [0, 0.5, 1],
                  outputRange: [1, 0.4, 1],
                }),
                transform: [
                  {
                    translateY: transitionAnim.interpolate({
                      inputRange: [0, 0.5, 1],
                      outputRange: [0, -3, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            {isOnProfile ? 'Dashboard' : 'Profile'}
          </Animated.Text>
        </TouchableOpacity>
      </View>

      {/* Right Half-Cut Pill: Riksho (smoothly slides out to the right on non-dashboard pages) */}
      <Animated.View
        pointerEvents={isOnDashboard ? 'auto' : 'none'}
        style={{
          opacity: transitionAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [1, 0],
          }),
          transform: [
            {
              translateX: transitionAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0, 110],
              }),
            },
          ],
        }}
      >
        <TouchableOpacity
          activeOpacity={0.88}
          onPress={handleRikshoPress}
          accessibilityRole="button"
          accessibilityLabel="Open Riksho"
          style={styles.rikshoHalfPill}
        >
          <Image
            source={require('../../../assets/images/riksho_wordmark.png')}
            style={styles.rikshoImage}
            resizeMode="contain"
          />
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
};

// Export alias for MainTabNavigator
export const ZomatoBottomBar = CustomVendorTabBar;

const styles = StyleSheet.create({
  floatingRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 16,
    paddingRight: 0,
    zIndex: 999,
  },
  dualPillContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    height: 52,
    borderRadius: 26,
    padding: 4,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 10,
    elevation: 8,
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.06)',
  },
  speakPillActive: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#047A36',
    height: 44,
    borderRadius: 22,
    paddingHorizontal: 14,
    gap: 6,
    flexShrink: 0,
  },
  speakPillText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13.5,
    lineHeight: 17,
    color: '#FFFFFF',
    letterSpacing: 0.1,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  profilePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    borderRadius: 22,
    paddingHorizontal: 14,
    gap: 6,
    flexShrink: 0,
  },
  profilePillText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 13.5,
    lineHeight: 17,
    color: '#1E293B',
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  rikshoHalfPill: {
    backgroundColor: '#463DBE',
    height: 42,
    paddingLeft: 12,
    paddingRight: 8,
    borderTopLeftRadius: 21,
    borderBottomLeftRadius: 21,
    borderTopRightRadius: 0,
    borderBottomRightRadius: 0,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: -2, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 8,
    elevation: 8,
  },
  rikshoImage: {
    width: 68,
    height: 21,
  },
});
