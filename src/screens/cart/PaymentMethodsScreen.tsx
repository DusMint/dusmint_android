import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Platform,
  Linking,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isUpiAppInstalled } from '../../utils/UpiLauncher';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

export interface SelectedPaymentOption {
  id: string;
  label: string;
  mode: 'upi' | 'card' | 'wallet' | 'paylater' | 'netbanking' | 'upi_on_delivery';
  upiScheme?: string;
  packageName?: string;
}

interface Props {
  route?: {
    params?: {
      totalRupees?: string | number;
      selectedPaymentId?: string;
    };
  };
}

export const UPI_ICONS: Record<string, any> = {
  gpay: require('../../../assets/images/upi/gpay.jpg'),
  phonepe: require('../../../assets/images/upi/phonepe.webp'),
  paytm: require('../../../assets/images/upi/paytm.webp'),
  cred: require('../../../assets/images/upi/cred.png'),
  whatsapp: require('../../../assets/images/upi/whatsapp.png'),
  amazonpay: require('../../../assets/images/upi/amazonpay.png'),
  bhim: require('../../../assets/images/upi/bhim.png'),
  supermoney: require('../../../assets/images/upi/supermoney.png'),
};

const RECOMMENDED_UPI: SelectedPaymentOption[] = [
  { id: 'gpay', label: 'Google Pay UPI', mode: 'upi', upiScheme: 'tez://upi/pay', packageName: 'com.google.android.apps.nbu.paisa.user' },
  { id: 'phonepe', label: 'PhonePe UPI', mode: 'upi', upiScheme: 'phonepe://pay', packageName: 'com.phonepe.app' },
  { id: 'paytm', label: 'Paytm UPI', mode: 'upi', upiScheme: 'paytmmp://pay', packageName: 'net.one97.paytm' },
  { id: 'amazonpay', label: 'Amazon Pay UPI', mode: 'upi', upiScheme: 'amazonpay://pay', packageName: 'in.amazon.mShop.android.shopping' },
];

const OTHER_UPI_APPS: SelectedPaymentOption[] = [
  { id: 'cred', label: 'CRED Pay', mode: 'upi', upiScheme: 'credpay://upi/pay', packageName: 'com.dreamplug.androidapp' },
  { id: 'whatsapp', label: 'WhatsApp UPI', mode: 'upi', upiScheme: 'whatsapp://pay', packageName: 'com.whatsapp' },
  { id: 'bhim', label: 'BHIM UPI', mode: 'upi', upiScheme: 'bhim://upi/pay', packageName: 'in.org.npci.upiapp' },
  { id: 'supermoney', label: 'Super.money UPI', mode: 'upi', upiScheme: 'upi://pay', packageName: 'money.super.payments' },
];

const WALLETS: SelectedPaymentOption[] = [
  { id: 'dusmint_money', label: 'DusMint Money (₹0)', mode: 'wallet' },
  { id: 'amazon_balance', label: 'Amazon Pay Balance', mode: 'wallet' },
  { id: 'mobikwik', label: 'Mobikwik', mode: 'wallet' },
];

export const PaymentMethodsScreen: React.FC<Props> = ({ route }) => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const statusBarHeight = Platform.OS === 'android' ? StatusBar.currentHeight || 24 : insets.top;
  const totalRupees = route?.params?.totalRupees || '0';
  const [installedRecommended, setInstalledRecommended] = useState<SelectedPaymentOption[]>([]);
  const [installedOtherUpi, setInstalledOtherUpi] = useState<SelectedPaymentOption[]>([]);
  const [checkedUpi, setCheckedUpi] = useState(false);

  useEffect(() => {
    let active = true;
    const checkApps = async () => {
      const recResults = await Promise.all(
        RECOMMENDED_UPI.map(async (opt) => ({
          opt,
          ok: await isUpiAppInstalled(opt.packageName, opt.upiScheme),
        }))
      );
      const otherResults = await Promise.all(
        OTHER_UPI_APPS.map(async (opt) => ({
          opt,
          ok: await isUpiAppInstalled(opt.packageName, opt.upiScheme),
        }))
      );
      if (!active) return;
      setInstalledRecommended(recResults.filter((r) => r.ok).map((r) => r.opt));
      setInstalledOtherUpi(otherResults.filter((r) => r.ok).map((r) => r.opt));
      setCheckedUpi(true);
    };
    checkApps();
    return () => {
      active = false;
    };
  }, []);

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
        {/* 1. Installed UPI Apps */}
        <Text style={styles.sectionTitle}>UPI Apps on Your Phone</Text>
        <View style={styles.card}>
          {checkedUpi && installedRecommended.length === 0 && installedOtherUpi.length === 0 ? (
            <View style={styles.emptyUpiRow}>
              <Ionicons name="alert-circle-outline" size={18} color="#64748B" />
              <Text style={styles.emptyUpiText}>No UPI apps found on this device</Text>
            </View>
          ) : (
            [...installedRecommended, ...installedOtherUpi].map((opt, idx, arr) => (
              <TouchableOpacity
                key={opt.id}
                activeOpacity={0.75}
                onPress={() => selectOption(opt)}
                style={[styles.row, idx !== arr.length - 1 && styles.rowDivider]}
              >
                <View style={styles.rowLeft}>
                  <View style={styles.iconBox}>
                    {UPI_ICONS[opt.id] ? (
                      <Image source={UPI_ICONS[opt.id]} style={styles.upiIconImg} resizeMode="contain" />
                    ) : (
                      <Ionicons name="flash-outline" size={18} color="#047A36" />
                    )}
                  </View>
                  <Text style={styles.rowLabel}>{opt.label}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#64748B" />
              </TouchableOpacity>
            ))
          )}
        </View>

        {/* 2. Cards */}
        <Text style={styles.sectionTitle}>Cards</Text>
        <View style={styles.card}>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() =>
              selectOption({ id: 'card', label: 'Credit / Debit Card', mode: 'card' })
            }
            style={styles.row}
          >
            <View style={styles.rowLeft}>
              <View style={styles.iconBox}>
                <Ionicons name="card-outline" size={18} color="#0F172A" />
              </View>
              <Text style={styles.rowLabel}>Add credit or debit cards</Text>
            </View>
            <Text style={styles.addText}>ADD</Text>
          </TouchableOpacity>
        </View>

        {/* 3. Pay by any UPI app */}
        <Text style={styles.sectionTitle}>Pay by any UPI app</Text>
        <View style={styles.card}>
          {OTHER_UPI_APPS.map((opt, idx) => (
            <TouchableOpacity
              key={opt.id}
              activeOpacity={0.75}
              onPress={() => selectOption(opt)}
              style={[styles.row, idx !== OTHER_UPI_APPS.length - 1 && styles.rowDivider]}
            >
              <View style={styles.rowLeft}>
                <View style={styles.iconBox}>
                  {UPI_ICONS[opt.id] ? (
                    <Image source={UPI_ICONS[opt.id]} style={styles.upiIconImg} resizeMode="contain" />
                  ) : (
                    <Ionicons name="flash-outline" size={18} color="#047A36" />
                  )}
                </View>
                <Text style={styles.rowLabel}>{opt.label}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#64748B" />
            </TouchableOpacity>
          ))}
        </View>

        {/* 4. Wallets */}
        <Text style={styles.sectionTitle}>Wallets</Text>
        <View style={styles.card}>
          {WALLETS.map((opt, idx) => (
            <TouchableOpacity
              key={opt.id}
              activeOpacity={0.75}
              onPress={() => selectOption(opt)}
              style={[styles.row, idx !== WALLETS.length - 1 && styles.rowDivider]}
            >
              <View style={styles.rowLeft}>
                <View style={styles.iconBox}>
                  <Ionicons name="wallet-outline" size={18} color="#0F172A" />
                </View>
                <Text style={styles.rowLabel}>{opt.label}</Text>
              </View>
              <Text style={styles.addText}>ADD</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* 5. Pay Later */}
        <Text style={styles.sectionTitle}>Pay Later</Text>
        <View style={styles.card}>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() =>
              selectOption({ id: 'lazypay', label: 'LazyPay', mode: 'paylater' })
            }
            style={styles.row}
          >
            <View style={styles.rowLeft}>
              <View style={styles.iconBox}>
                <Ionicons name="time-outline" size={18} color="#0F172A" />
              </View>
              <Text style={styles.rowLabel}>LazyPay</Text>
            </View>
            <Text style={styles.addText}>ADD</Text>
          </TouchableOpacity>
        </View>

        {/* 6. Netbanking */}
        <Text style={styles.sectionTitle}>Netbanking</Text>
        <View style={styles.card}>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() =>
              selectOption({ id: 'netbanking', label: 'Netbanking', mode: 'netbanking' })
            }
            style={styles.row}
          >
            <View style={styles.rowLeft}>
              <View style={styles.iconBox}>
                <Ionicons name="business-outline" size={18} color="#0F172A" />
              </View>
              <Text style={styles.rowLabel}>Netbanking</Text>
            </View>
            <Text style={styles.addText}>ADD</Text>
          </TouchableOpacity>
        </View>

        {/* 7. Cash / Pay on Delivery */}
        <Text style={styles.sectionTitle}>Cash on Delivery</Text>
        <View style={styles.card}>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() =>
              selectOption({
                id: 'cod',
                label: 'Cash on Delivery',
                mode: 'upi_on_delivery',
              })
            }
            style={styles.row}
          >
            <View style={styles.rowLeft}>
              <View style={styles.iconBox}>
                <Ionicons name="cash-outline" size={18} color="#047A36" />
              </View>
              <View>
                <Text style={styles.rowLabel}>Cash on Delivery</Text>
                <Text style={{ fontFamily: 'PlusJakartaSans-Regular', fontSize: 12, color: '#64748B', marginTop: 1 }}>
                  Pay via cash or UPI at your doorstep
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#64748B" />
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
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
    padding: 2,
  },
  headerTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 17,
    color: '#0F172A',
  },
  scrollContent: {
    padding: 16,
  },
  sectionTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13.5,
    color: '#0F172A',
    marginTop: 14,
    marginBottom: 8,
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
    paddingVertical: 14,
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
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  upiIconImg: {
    width: 24,
    height: 24,
    borderRadius: 4,
  },
  rowLabel: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 14,
    color: '#0F172A',
  },
  addText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 12.5,
    color: '#047A36',
  },
  emptyUpiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 16,
  },
  emptyUpiText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13.5,
    color: '#64748B',
  },
});
