import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

interface CouponItem {
  code: string;
  title: string;
  description: string;
}

const AVAILABLE_COUPONS: CouponItem[] = [];

export const CouponsScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const [couponInput, setCouponInput] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const isCouponValidLength = couponInput.length >= 6 && couponInput.length <= 10;

  const handleCouponChange = (text: string) => {
    const cleaned = text.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 10);
    setCouponInput(cleaned);
    if (statusMessage) setStatusMessage(null);
  };

  const handleCheckCoupon = () => {
    if (!isCouponValidLength) return;
    const matched = AVAILABLE_COUPONS.find((c) => c.code === couponInput);
    if (matched) {
      setStatusMessage(`Coupon ${matched.code} is valid!`);
    } else {
      setStatusMessage(`"${couponInput}" is not valid or has expired.`);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Apply Coupon</Text>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 20) + 20 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {/* Enter Coupon Code Box */}
        <View style={styles.inputCard}>
          <TextInput
            value={couponInput}
            onChangeText={handleCouponChange}
            placeholder="Enter coupon code"
            placeholderTextColor="#94A3B8"
            autoCapitalize="characters"
            maxLength={10}
            style={styles.input}
          />
          <TouchableOpacity
            onPress={handleCheckCoupon}
            disabled={!isCouponValidLength}
            activeOpacity={0.75}
            style={styles.checkBtn}
          >
            <Text
              style={[
                styles.checkBtnText,
                !isCouponValidLength && styles.checkBtnTextDisabled,
              ]}
            >
              CHECK
            </Text>
          </TouchableOpacity>
        </View>

        {statusMessage && (
          <View style={styles.statusBanner}>
            <Ionicons name="information-circle-outline" size={16} color="#B45309" />
            <Text style={styles.statusText}>{statusMessage}</Text>
          </View>
        )}

        {/* Existing Coupons Section */}
        <Text style={styles.sectionTitle}>AVAILABLE COUPONS</Text>
        {AVAILABLE_COUPONS.length > 0 ? (
          AVAILABLE_COUPONS.map((coupon) => (
            <View key={coupon.code} style={styles.couponCard}>
              <Text style={styles.couponCode}>{coupon.code}</Text>
              <Text style={styles.couponTitle}>{coupon.title}</Text>
              <Text style={styles.couponDesc}>{coupon.description}</Text>
            </View>
          ))
        ) : (
          <View style={styles.emptyCard}>
            <Ionicons name="pricetag-outline" size={32} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No coupons available right now</Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
    gap: 12,
  },
  backBtn: {
    padding: 2,
  },
  headerTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 17,
    color: '#0F172A',
  },
  content: {
    padding: 16,
  },
  inputCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  input: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 10,
  },
  checkBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  checkBtnText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13,
    color: '#047A36',
    letterSpacing: 0.4,
  },
  checkBtnTextDisabled: {
    color: '#94A3B8',
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 10,
  },
  statusText: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: '#92400E',
  },
  sectionTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 11.5,
    color: '#64748B',
    letterSpacing: 0.8,
    marginTop: 22,
    marginBottom: 10,
  },
  couponCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  couponCode: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 14,
    color: '#047A36',
  },
  couponTitle: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 13,
    color: '#0F172A',
    marginTop: 4,
  },
  couponDesc: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 14.5,
    color: '#0F172A',
    marginTop: 10,
  },
  emptySub: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
});
