import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/types';
import { Colors, Typography, Spacing, BorderRadius, RoundButton, RoundTextField } from '@dusmint/ui';
import { dusmintApi } from '@dusmint/api-client';

type Props = NativeStackScreenProps<RootStackParamList, 'ReportClaim'>;

type ClaimType = 'underweight' | 'damaged_or_rotten' | 'missing_item' | 'incorrect_item';

const claimOptions: { type: ClaimType; label: string; iconName: string; iconLibrary: 'material' | 'ionicons' }[] = [
  { type: 'underweight', label: 'Item is Underweight', iconName: 'scale-balance', iconLibrary: 'material' },
  { type: 'damaged_or_rotten', label: 'Spoiled or Bad Quality', iconName: 'alert-circle-outline', iconLibrary: 'ionicons' },
  { type: 'missing_item', label: 'Missing from Sealed Bag', iconName: 'help-circle-outline', iconLibrary: 'ionicons' },
  { type: 'incorrect_item', label: 'Wrong Item Delivered', iconName: 'swap-horizontal-outline', iconLibrary: 'ionicons' },
];

export const ReportClaimScreen: React.FC<Props> = ({ route, navigation }) => {
  const insets = useSafeAreaInsets();
  const { orderId, orderItemId: initialOrderItemId } = route.params;
  const [selectedType, setSelectedType] = useState<ClaimType>('underweight');
  const [selectedItemId, setSelectedItemId] = useState<string | undefined>(initialOrderItemId);
  const [orderItems, setOrderItems] = useState<Array<{ id: string; name: string; price?: number }>>([]);
  const [loadingOrder, setLoadingOrder] = useState(true);
  const [claimedWeight, setClaimedWeight] = useState('');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    dusmintApi
      .getOrderDetail(orderId)
      .then((detail) => {
        if (!active || !detail) return;
        const list = Array.isArray((detail as any).items) ? (detail as any).items : [];
        setOrderItems(list);
        if (!selectedItemId && list.length > 0) {
          setSelectedItemId(list[0].id);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingOrder(false);
      });
    return () => {
      active = false;
    };
  }, [orderId, selectedItemId]);

  const handleSubmitClaim = async () => {
    setSubmitting(true);
    try {
      const res = await dusmintApi.submitQualityClaim({
        orderId,
        orderItemId: selectedItemId,
        claimType: selectedType,
        claimedWeightGrams: claimedWeight ? parseInt(claimedWeight, 10) : undefined,
        customerRemarks: remarks.trim() || undefined,
      });

      setSubmitting(false);
      Alert.alert(
        'Claim Submitted',
        res?.message ||
          'Your quality claim has been recorded and sent to DusMint Support for review.',
        [{ text: 'OK', onPress: () => navigation.navigate('MainTabs', { screen: 'HomeTab' }) }]
      );
    } catch (err: any) {
      setSubmitting(false);
      const errMsg =
        err?.response?.data?.message ||
        'Unable to submit your claim right now. Please check your connection or contact Support.';
      Alert.alert('Could Not Submit Claim', errMsg);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top > 0 ? insets.top + 8 : 16 }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={Colors.textPrimary} />
        </TouchableOpacity>
        <View>
          <Text style={styles.headerTitle}>Report a Problem</Text>
          <Text style={styles.headerSub}>30-minute quality & weight guarantee</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: 92 + Math.max(insets.bottom, Spacing.base) },
        ]}
      >
        {/* Claim Window Info Banner */}
        <View style={styles.timerBanner}>
          <Ionicons name="time-outline" size={22} color="#D97706" style={{ marginRight: 10 }} />
          <View style={{ flex: 1 }}>
            <Text style={styles.timerTitle}>30-Minute Quality & Weight Protection</Text>
            <Text style={styles.timerSub}>
              Select the affected item and describe the issue. Eligible refunds are tracked under Profile → Refunds.
            </Text>
          </View>
        </View>

        {/* Item Selection from Real Order */}
        {loadingOrder ? (
          <View style={styles.card}>
            <ActivityIndicator size="small" color={Colors.primary} />
          </View>
        ) : orderItems.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Which item had an issue?</Text>
            {orderItems.map((it) => {
              const isPicked = selectedItemId === it.id;
              return (
                <TouchableOpacity
                  key={it.id}
                  activeOpacity={0.8}
                  onPress={() => setSelectedItemId(it.id)}
                  style={[styles.optionRow, isPicked ? styles.optionSelected : null]}
                >
                  <Text style={[styles.optionLabel, isPicked ? styles.optionTextActive : null]}>
                    {it.name}
                    {typeof it.price === 'number' ? ` (₹${it.price})` : ''}
                  </Text>
                  <Ionicons
                    name={isPicked ? 'radio-button-on' : 'radio-button-off'}
                    size={18}
                    color={isPicked ? Colors.primary : '#94A3B8'}
                  />
                </TouchableOpacity>
              );
            })}
          </View>
        ) : null}

        {/* Claim Type Selection */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>What is the issue with your item?</Text>

          {claimOptions.map((opt) => {
            const isChosen = selectedType === opt.type;
            return (
              <TouchableOpacity
                key={opt.type}
                activeOpacity={0.8}
                onPress={() => setSelectedType(opt.type)}
                style={[
                  styles.optionRow,
                  isChosen ? styles.optionSelected : null,
                ]}
              >
                <View style={styles.optionIconWrapper}>
                  {opt.iconLibrary === 'material' ? (
                    <MaterialCommunityIcons
                      name={opt.iconName as any}
                      size={20}
                      color={isChosen ? Colors.primary : Colors.secondary}
                    />
                  ) : (
                    <Ionicons
                      name={opt.iconName as any}
                      size={20}
                      color={isChosen ? Colors.primary : Colors.secondary}
                    />
                  )}
                </View>
                <Text
                  style={[
                    styles.optionLabel,
                    isChosen ? styles.optionTextActive : null,
                  ]}
                >
                  {opt.label}
                </Text>
                <Ionicons
                  name={isChosen ? 'radio-button-on' : 'radio-button-off'}
                  size={18}
                  color={isChosen ? Colors.primary : '#94A3B8'}
                />
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Weight input if underweight */}
        {selectedType === 'underweight' ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Actual Weight Measured</Text>
            <RoundTextField
              hintText="e.g. 850 (in grams)"
              keyboardType="number-pad"
              value={claimedWeight}
              onChangeText={setClaimedWeight}
              leftIcon={<MaterialCommunityIcons name="scale-balance" size={18} color="#6B7280" />}
            />
          </View>
        ) : null}

        {/* Remarks */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Additional Notes (Optional)</Text>
          <RoundTextField
            hintText="Explain issue briefly..."
            value={remarks}
            onChangeText={setRemarks}
          />
        </View>
      </ScrollView>

      {/* Submit Button */}
      <View
        style={[
          styles.bottomBar,
          { paddingBottom: Math.max(insets.bottom, Spacing.base) },
        ]}
      >
        <RoundButton
          title="Submit Quality Claim"
          onPress={handleSubmitClaim}
          loading={submitting}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.white,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  backBtn: {
    paddingRight: Spacing.md,
  },
  backIcon: {
    width: 20,
    height: 20,
  },
  headerTitle: {
    fontFamily: Typography.fontFamily.headingBold,
    fontSize: Typography.fontSize.md,
    color: Colors.textPrimary,
  },
  headerSub: {
    fontFamily: Typography.fontFamily.body,
    fontSize: Typography.fontSize.xs,
    color: Colors.secondary,
  },
  scroll: {
    padding: Spacing.base,
    paddingBottom: 90,
  },
  timerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.base,
  },
  timerIcon: {
    fontSize: 24,
    marginRight: 10,
  },
  timerTitle: {
    fontFamily: Typography.fontFamily.headingBold,
    fontSize: Typography.fontSize.xs,
    color: '#92400E',
  },
  timerSub: {
    fontFamily: Typography.fontFamily.body,
    fontSize: 11,
    color: '#B45309',
    marginTop: 2,
  },
  card: {
    backgroundColor: Colors.cardBackground,
    borderRadius: BorderRadius.lg,
    padding: Spacing.base,
    marginBottom: Spacing.base,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardTitle: {
    fontFamily: Typography.fontFamily.headingBold,
    fontSize: Typography.fontSize.sm,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    marginVertical: 4,
  },
  optionSelected: {
    borderColor: Colors.primary,
    backgroundColor: '#F0FDF4',
  },
  optionIconWrapper: {
    marginRight: 12,
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionIcon: {
    fontSize: 18,
    marginRight: 10,
  },
  optionLabel: {
    fontFamily: Typography.fontFamily.body,
    fontSize: Typography.fontSize.sm,
    color: Colors.textPrimary,
    flex: 1,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  optionTextActive: {
    fontFamily: Typography.fontFamily.heading,
    color: Colors.primary,
  },
  radio: {
    fontSize: 16,
  },
  photoDesc: {
    fontFamily: Typography.fontFamily.body,
    fontSize: 11,
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
  },
  uploadBox: {
    height: 100,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.placeholder,
    borderRadius: BorderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.surfaceLightGrey,
  },
  uploadBoxDone: {
    borderColor: Colors.primary,
    backgroundColor: '#F0FDF4',
    borderStyle: 'solid',
  },
  uploadIcon: {
    fontSize: 28,
    marginBottom: 4,
  },
  uploadText: {
    fontFamily: Typography.fontFamily.heading,
    fontSize: Typography.fontSize.xs,
    color: Colors.textPrimary,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.cardBackground,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
    padding: Spacing.base,
  },
});
