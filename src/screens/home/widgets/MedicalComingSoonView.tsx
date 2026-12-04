import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Vibration,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { AppFontFamily } from '../../../ui/theme/appTypography';

const NOTIFY_STORAGE_KEY = '@dusmint_medical_notify_me_v1';

interface Props {
  /** Highlighted category chip tapped by customer (e.g. "Pain", "Fever") while in Coming Soon mode. */
  previewTopic?: string | null;
  /** Switches Customer Home smoothly back to Groceries / Veg & Fruits so user continues shopping. */
  onExploreGroceries: () => void;
  /** Optional custom heading override (e.g. when opened inside a medical shop page). */
  shopName?: string;
}

const HOW_IT_WORKS_STEPS = [
  {
    step: '1',
    icon: 'camera-outline' as const,
    title: 'Snap Prescription',
    desc: 'Upload a clear photo of your doctor Rx or pick essentials in seconds.',
  },
  {
    step: '2',
    icon: 'chatbubbles-outline' as const,
    title: 'Chemist Quote on Chat',
    desc: 'Licensed local chemists confirm availability, salt options & exact MRP.',
  },
  {
    step: '3',
    icon: 'bicycle-outline' as const,
    title: 'Sealed Fast Delivery',
    desc: 'Tamper-evident pharmacy packs delivered swiftly to your doorstep.',
  },
];

const TRUST_BADGES = [
  {
    icon: 'shield-checkmark-outline' as const,
    title: '100% Genuine',
    sub: 'Sourced only from licensed pharmacies',
  },
  {
    icon: 'document-text-outline' as const,
    title: 'Drug License Checked',
    sub: 'Verified Form 20/21 partner stores',
  },
  {
    icon: 'lock-closed-outline' as const,
    title: 'Private & Secure Rx',
    sub: 'Confidential prescription handling',
  },
];

/**
 * Customer-facing Coming Soon showcase rendered inside the MEDICAL tab (and guarded store pages)
 * while partner pharmacies onboard ahead of Stage 2 live medicine & Rx ordering.
 */
export const MedicalComingSoonView: React.FC<Props> = ({
  previewTopic,
  onExploreGroceries,
  shopName,
}) => {
  const [notified, setNotified] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(NOTIFY_STORAGE_KEY)
      .then((val) => {
        if (active && val === '1') {
          setNotified(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleToggleNotify = async () => {
    Vibration.vibrate(25);
    const next = !notified;
    setNotified(next);
    try {
      if (next) {
        await AsyncStorage.setItem(NOTIFY_STORAGE_KEY, '1');
      } else {
        await AsyncStorage.removeItem(NOTIFY_STORAGE_KEY);
      }
    } catch {}
  };

  return (
    <View style={styles.container}>
      {previewTopic ? (
        <View style={styles.previewNoticePill}>
          <Ionicons name="sparkles-outline" size={15} color="#0F766E" />
          <Text style={styles.previewNoticeText}>
            {previewTopic} &amp; medicine orders are launching soon — tap Notify Me below!
          </Text>
        </View>
      ) : null}

      {/* Main Launching Soon Hero Card */}
      <View style={styles.heroCard}>
        <View style={styles.badgeRow}>
          <View style={styles.comingSoonPill}>
            <View style={styles.pulseDot} />
            <Text style={styles.comingSoonPillText}>LAUNCHING SOON IN YOUR CITY</Text>
          </View>
        </View>

        <View style={styles.heroIconWrap}>
          <View style={styles.heroIconInner}>
            <Ionicons name="medkit" size={32} color="#0F766E" />
          </View>
          <View style={styles.verifiedOverlayBadge}>
            <Ionicons name="shield-checkmark" size={14} color="#FFFFFF" />
          </View>
        </View>

        <Text style={styles.heroTitle}>
          {shopName ? `${shopName} — Coming Soon` : 'DusMint Pharmacy & Rx'}
        </Text>
        <Text style={styles.heroSubtitle}>
          Medicines &amp; Doctor Prescriptions, Delivered Safely in Minutes
        </Text>
        <Text style={styles.heroDescription}>
          We are onboarding licensed neighborhood chemists and verifying drug licenses so you get
          authentic medicines, transparent pricing, and fast doorstep delivery.
        </Text>

        {/* Primary & Secondary CTAs */}
        <TouchableOpacity
          style={[styles.notifyBtn, notified && styles.notifyBtnActive]}
          onPress={handleToggleNotify}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={notified ? 'Notification requested for medicine launch' : 'Notify me when medicines launch'}
        >
          <Ionicons
            name={notified ? 'checkmark-circle' : 'notifications-outline'}
            size={18}
            color="#FFFFFF"
          />
          <Text style={styles.notifyBtnText}>
            {notified ? 'We Will Notify You First' : 'Notify Me When Live'}
          </Text>
        </TouchableOpacity>

        {notified && (
          <Text style={styles.notifiedHint}>
            Saved! You will get an alert as soon as medicine ordering opens in your area.
          </Text>
        )}

        <TouchableOpacity
          style={styles.browseGroceryBtn}
          onPress={onExploreGroceries}
          activeOpacity={0.8}
          accessibilityRole="button"
        >
          <Text style={styles.browseGroceryText}>
            Shop Groceries, Dairy &amp; Fresh Mandi
          </Text>
          <Ionicons name="arrow-forward" size={16} color="#0F766E" />
        </TouchableOpacity>
      </View>

      {/* 3-Step Preview Card */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionKicker}>HOW IT WILL WORK</Text>
        <Text style={styles.sectionHeading}>Simple, Verified &amp; Paperless</Text>

        <View style={styles.stepsList}>
          {HOW_IT_WORKS_STEPS.map((item, idx) => (
            <View
              key={item.step}
              style={[
                styles.stepRow,
                idx < HOW_IT_WORKS_STEPS.length - 1 && styles.stepRowBorder,
              ]}
            >
              <View style={styles.stepIconBox}>
                <Ionicons name={item.icon} size={20} color="#0F766E" />
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.stepTitleRow}>
                  <Text style={styles.stepNumber}>STEP {item.step}</Text>
                  <Text style={styles.stepTitle}>{item.title}</Text>
                </View>
                <Text style={styles.stepDesc}>{item.desc}</Text>
              </View>
            </View>
          ))}
        </View>
      </View>

      {/* Trust & Safety Strip */}
      <View style={styles.trustGrid}>
        {TRUST_BADGES.map((item) => (
          <View key={item.title} style={styles.trustCard}>
            <View style={styles.trustIconCircle}>
              <Ionicons name={item.icon} size={18} color="#0F766E" />
            </View>
            <Text style={styles.trustTitle}>{item.title}</Text>
            <Text style={styles.trustSub}>{item.sub}</Text>
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24,
  },
  previewNoticePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#CCFBF1',
    borderWidth: 1,
    borderColor: '#5EEAD4',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  previewNoticeText: {
    flex: 1,
    fontFamily: AppFontFamily.medium,
    fontSize: 12.5,
    color: '#115E59',
    lineHeight: 17,
  },
  heroCard: {
    backgroundColor: '#F0FDFA',
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#99F6E4',
    padding: 20,
    alignItems: 'center',
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 3,
  },
  badgeRow: {
    marginBottom: 14,
  },
  comingSoonPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#CCFBF1',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#5EEAD4',
  },
  pulseDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#0F766E',
  },
  comingSoonPillText: {
    fontFamily: AppFontFamily.bold,
    fontSize: 11,
    letterSpacing: 0.8,
    color: '#0F766E',
  },
  heroIconWrap: {
    position: 'relative',
    marginBottom: 14,
  },
  heroIconInner: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#99F6E4',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 2,
  },
  verifiedOverlayBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#0F766E',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    fontFamily: AppFontFamily.bold,
    fontSize: 21,
    color: '#0F172A',
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  heroSubtitle: {
    fontFamily: AppFontFamily.semiBold,
    fontSize: 14,
    color: '#0F766E',
    textAlign: 'center',
    marginTop: 5,
    lineHeight: 20,
  },
  heroDescription: {
    fontFamily: AppFontFamily.regular,
    fontSize: 13,
    color: '#475569',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 19,
  },
  notifyBtn: {
    marginTop: 18,
    width: '100%',
    backgroundColor: '#0F766E',
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 3,
  },
  notifyBtnActive: {
    backgroundColor: '#047A36',
    shadowColor: '#047A36',
  },
  notifyBtnText: {
    fontFamily: AppFontFamily.semiBold,
    fontSize: 15,
    color: '#FFFFFF',
  },
  notifiedHint: {
    marginTop: 8,
    fontFamily: AppFontFamily.medium,
    fontSize: 12,
    color: '#047A36',
    textAlign: 'center',
    lineHeight: 17,
  },
  browseGroceryBtn: {
    marginTop: 10,
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#99F6E4',
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  browseGroceryText: {
    fontFamily: AppFontFamily.semiBold,
    fontSize: 13.5,
    color: '#0F766E',
  },
  sectionCard: {
    marginTop: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 18,
  },
  sectionKicker: {
    fontFamily: AppFontFamily.bold,
    fontSize: 11,
    letterSpacing: 1.1,
    color: '#0F766E',
  },
  sectionHeading: {
    fontFamily: AppFontFamily.semiBold,
    fontSize: 16.5,
    color: '#0F172A',
    marginTop: 3,
    marginBottom: 14,
  },
  stepsList: {
    gap: 12,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingBottom: 12,
  },
  stepRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  stepIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#CCFBF1',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  stepTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepNumber: {
    fontFamily: AppFontFamily.bold,
    fontSize: 10.5,
    color: '#0F766E',
    backgroundColor: '#CCFBF1',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  stepTitle: {
    fontFamily: AppFontFamily.semiBold,
    fontSize: 14,
    color: '#0F172A',
  },
  stepDesc: {
    fontFamily: AppFontFamily.regular,
    fontSize: 12.5,
    color: '#475569',
    marginTop: 4,
    lineHeight: 18,
  },
  trustGrid: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  trustCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    alignItems: 'center',
  },
  trustIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F0FDFA',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  trustTitle: {
    fontFamily: AppFontFamily.semiBold,
    fontSize: 12,
    color: '#0F172A',
    textAlign: 'center',
  },
  trustSub: {
    fontFamily: AppFontFamily.regular,
    fontSize: 10.5,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 3,
    lineHeight: 14,
  },
});
