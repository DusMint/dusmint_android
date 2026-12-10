import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

export interface SelectedPaymentOption {
  id: string;
  label: string;
  mode: 'upi' | 'upi_on_delivery';
}

interface Props {
  route?: {
    params?: {
      totalRupees?: string | number;
      selectedPaymentId?: string;
    };
  };
}

export const UPI_ICONS: Record<string, any> = {};

const PAYMENT_OPTIONS: Array<
  SelectedPaymentOption & {
    subtitle: string;
    icon: keyof typeof Ionicons.glyphMap;
  }
> = [
  {
    id: 'upi',
    label: 'Pay via UPI',
    mode: 'upi',
    subtitle: 'Google Pay, PhonePe, Paytm & all UPI apps',
    icon: 'flash-outline',
  },
  {
    id: 'cod',
    label: 'Cash on Delivery',
    mode: 'upi_on_delivery',
    subtitle: 'Pay with cash or UPI when order arrives',
    icon: 'cash-outline',
  },
];

export const PaymentMethodsScreen: React.FC<Props> = ({ route }) => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const statusBarHeight = Platform.OS === 'android' ? StatusBar.currentHeight || 24 : insets.top;
  const totalRupees = route?.params?.totalRupees || '0';
  const selectedPaymentId = route?.params?.selectedPaymentId;

  const selectOption = (opt: SelectedPaymentOption) => {
    navigation.navigate({
      name: 'Cart',
      params: { selectedPaymentMethod: opt },
      merge: true,
    });
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Header */}
      <View style={[styles.header, { paddingTop: statusBarHeight + 8 }]}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Bill total: ₹{totalRupees}</Text>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 20) + 20 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.sectionTitle}>Choose Payment Method</Text>
        <View style={styles.card}>
          {PAYMENT_OPTIONS.map((opt, idx) => {
            const isSelected = selectedPaymentId === opt.id;
            return (
              <TouchableOpacity
                key={opt.id}
                activeOpacity={0.75}
                onPress={() =>
                  selectOption({ id: opt.id, label: opt.label, mode: opt.mode })
                }
                style={[styles.row, idx !== PAYMENT_OPTIONS.length - 1 && styles.rowDivider]}
              >
                <View style={styles.rowLeft}>
                  <View style={[styles.iconBox, isSelected && styles.iconBoxSelected]}>
                    <Ionicons
                      name={opt.icon}
                      size={20}
                      color={isSelected ? '#FFFFFF' : '#047A36'}
                    />
                  </View>
                  <View style={styles.textCol}>
                    <Text style={styles.rowLabel}>{opt.label}</Text>
                    <Text style={styles.rowSub}>{opt.subtitle}</Text>
                  </View>
                </View>
                <Ionicons
                  name={isSelected ? 'checkmark-circle' : 'chevron-forward'}
                  size={20}
                  color={isSelected ? '#047A36' : '#64748B'}
                />
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F6F8',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 12,
  },
  backBtn: {
    padding: 4,
  },
  headerTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 17,
    color: '#0F172A',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 18,
  },
  sectionTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13.5,
    color: '#0F172A',
    marginBottom: 10,
    marginLeft: 2,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 15,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxSelected: {
    backgroundColor: '#047A36',
    borderColor: '#047A36',
  },
  textCol: {
    flex: 1,
  },
  rowLabel: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 14.5,
    color: '#0F172A',
  },
  rowSub: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
});
