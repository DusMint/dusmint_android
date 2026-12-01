import React, { useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Vibration,
  Image,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useCartStore } from '../../state/useCartStore';

export const CustomVendorTabBar: React.FC<BottomTabBarProps> = ({
  navigation,
}) => {
  const insets = useSafeAreaInsets();
  const totalItemsCount = useCartStore((state) => state.getTotalItemsCount());

  const handleRikshoPress = useCallback(async () => {
    Vibration.vibrate(25);
    const deepLink = 'riksho://';
    const playStoreMarketUrl = 'market://details?id=com.riksho.customer';
    const playStoreWebUrl =
      'https://play.google.com/store/apps/details?id=com.riksho.customer';

    try {
      const canOpenApp = await Linking.canOpenURL(deepLink);
      if (canOpenApp) {
        await Linking.openURL(deepLink);
        return;
      }
      const canOpenMarket = await Linking.canOpenURL(playStoreMarketUrl);
      if (canOpenMarket) {
        await Linking.openURL(playStoreMarketUrl);
        return;
      }
      await Linking.openURL(playStoreWebUrl);
    } catch (err) {
      console.warn('Failed to open Riksho app/store link', err);
    }
  }, []);

  // If cart sticky bar is active, hide the floating bar to avoid overlap
  if (totalItemsCount > 0) {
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
            navigation.navigate('AccountTab' as any);
          }}
          accessibilityRole="button"
          accessibilityLabel="Profile"
          style={styles.profilePill}
        >
          <Ionicons name="person-outline" size={18} color="#1E293B" />
          <Text style={styles.profilePillText}>Profile</Text>
        </TouchableOpacity>
      </View>

      {/* Right Half-Cut Pill: Riksho */}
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
  },
  speakPillText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13.5,
    color: '#FFFFFF',
    letterSpacing: 0.1,
    includeFontPadding: false,
  },
  profilePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    borderRadius: 22,
    paddingHorizontal: 14,
    gap: 6,
  },
  profilePillText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 13.5,
    color: '#1E293B',
    includeFontPadding: false,
  },
  rikshoHalfPill: {
    backgroundColor: '#3532C8',
    height: 52,
    paddingLeft: 16,
    paddingRight: 14,
    borderTopLeftRadius: 26,
    borderBottomLeftRadius: 26,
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
    width: 64,
    height: 20,
  },
});
