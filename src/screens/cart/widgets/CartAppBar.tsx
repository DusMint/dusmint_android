import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

interface Props {
  onBackPress: () => void;
  onClearCart?: () => void;
  onSharePress?: () => void;
  showTrustBanner?: boolean;
  hasNotificationPermission?: boolean;
  onEnableNotificationsPress?: () => void;
}

export const CartAppBar: React.FC<Props> = ({
  onBackPress,
  onClearCart,
  onSharePress,
  showTrustBanner = false,
  hasNotificationPermission = true,
  onEnableNotificationsPress,
}) => {
  const insets = useSafeAreaInsets();
  const statusBarHeight = Platform.OS === 'android' ? StatusBar.currentHeight || 24 : insets.top;

  return (
    <View style={[styles.container, { paddingTop: statusBarHeight + 6 }]}>
      <View style={styles.bar}>
        {/* Left: Back Button + Left-aligned Title */}
        <View style={styles.leftGroup}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={onBackPress}
            activeOpacity={0.7}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="arrow-back" size={22} color="#0F172A" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Your Cart</Text>
        </View>

        {onSharePress ? (
          <TouchableOpacity
            onPress={onSharePress}
            activeOpacity={0.75}
            style={styles.shareBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="share-social-outline" size={15} color="#0F172A" />
            <Text style={styles.shareText}>Share Cart</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Attached Trust Banner: exact same #047A36 bar & typography, swaps copy to enable notifications when disabled */}
      {showTrustBanner && (
        hasNotificationPermission ? (
          <View style={styles.trustBanner}>
            <Text style={styles.trustBannerText}>
              No confusing fees. No hidden charges.
            </Text>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.trustBanner}
            onPress={onEnableNotificationsPress}
            activeOpacity={0.88}
            accessibilityRole="button"
            accessibilityLabel="Turn on notifications for order updates"
          >
            <Text style={styles.trustBannerText} numberOfLines={1}>
              Don&apos;t miss order updates. Tap to turn on notifications
            </Text>
          </TouchableOpacity>
        )
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    zIndex: 50,
  },
  bar: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  leftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  headerTitle: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 18,
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  shareText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 14,
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#0F172A',
  },
  clearBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trustBanner: {
    backgroundColor: '#047A36',
    width: '100%',
    paddingVertical: 9,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
  },
  trustBannerText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12.5,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#FFFFFF',
    letterSpacing: 0.1,
  },
});
