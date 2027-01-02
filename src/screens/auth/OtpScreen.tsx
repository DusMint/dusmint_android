import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  TouchableWithoutFeedback,
  Keyboard,
  Modal,
  ActivityIndicator,
  Animated,
  useWindowDimensions,
  Dimensions,
  LayoutChangeEvent,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/types';
import { AuthSplashTheme, Colors, Typography } from '@dusmint/ui';
import { dusmintApi } from '@dusmint/api-client';
import { useAuthStore, needsNameOnboarding } from '../../state/useAuthStore';
import { LoopingVideoBackground } from '../../components/LoopingVideoBackground';
import {
  SPLASH_POSTER_SOURCE,
  SPLASH_VIDEO_FALLBACK_SOURCE,
  SPLASH_VIDEO_SOURCE,
} from '../../config/splashVideo';
import { OtpInputBoxes } from './widgets/OtpInputBoxes';
import { PrimaryButton } from './widgets/PrimaryButton';
import { startGoogleSmsConsent, armGoogleSmsConsent } from '../../utils/GoogleSmsConsent';
import { getOtpCooldownRemaining, recordOtpSent } from './controllers/useLoginController';

type Props = NativeStackScreenProps<RootStackParamList, 'Otp'>;

export const OtpScreen: React.FC<Props> = ({ route, navigation }) => {
  const { phone } = route.params;
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [containerHeight, setContainerHeight] = useState(windowHeight);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const idleContainerHeightRef = useRef(windowHeight);
  const keyboardOffsetAnim = useRef(new Animated.Value(0)).current;

  // Lock background video dimensions so keyboard open/close never resizes, jumps, or restarts playback.
  const [lockedBgSize, setLockedBgSize] = useState(() => {
    const screen = Dimensions.get('screen');
    return {
      width: Math.max(windowWidth, screen.width),
      height: Math.max(windowHeight, screen.height),
    };
  });

  useEffect(() => {
    if (!isKeyboardVisible) {
      const screen = Dimensions.get('screen');
      setLockedBgSize({
        width: Math.max(windowWidth, screen.width),
        height: Math.max(windowHeight, screen.height),
      });
    }
  }, [windowWidth, windowHeight, isKeyboardVisible]);

  const fullPhoneKey = phone.startsWith('+91') ? phone : `+91${phone}`;
  const [otp, setOtp] = useState('');
  const [timer, setTimer] = useState(() => getOtpCooldownRemaining(fullPhoneKey) || 45);
  const [smsAttemptKey, setSmsAttemptKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [showResendModal, setShowResendModal] = useState(false);
  const [error, setError] = useState('');

  const setAuth = useAuthStore((s) => s.setAuth);
  const isVerifyingRef = useRef(false);
  const verifiedSuccessRef = useRef(false);
  const handleVerifyRef = useRef<(codeToVerify?: string) => void>(() => {});

  const handleVerify = useCallback(
    async (codeToVerify?: string) => {
      if (isVerifyingRef.current || verifiedSuccessRef.current) return;
      const code = (typeof codeToVerify === 'string' ? codeToVerify : otp).replace(/\D/g, '').slice(0, 6);
      if (code.length < 6) {
        setError('Please enter the complete 6-digit code');
        return;
      }
      Keyboard.dismiss();
      isVerifyingRef.current = true;
      setError('');
      setLoading(true);

      try {
        const fullPhone = phone.startsWith('+91') ? phone : `+91${phone}`;
        const res = await dusmintApi.verifyPhoneOtp(fullPhone, code);
        verifiedSuccessRef.current = true;
        setLoading(false);
        setAuth(res.token, res.user);

        if (needsNameOnboarding(res.user)) {
          navigation.reset({
            index: 0,
            routes: [{ name: 'UserOnboarding' }],
          });
        } else {
          navigation.reset({
            index: 0,
            routes: [{ name: 'MainTabs', params: { screen: 'HomeTab' } }],
          });
        }
      } catch (err: any) {
        setLoading(false);
        const serverMsg =
          err?.response?.data?.message ||
          (err?.code === 'ECONNREFUSED' ||
            err?.message?.includes('Network Error') ||
            err?.message?.includes('timeout')
            ? 'Unable to connect to server. Please check your internet connection or try again.'
            : err?.message || 'Invalid OTP code. Please check and try again.');

        setError(serverMsg);
      } finally {
        isVerifyingRef.current = false;
      }
    },
    [otp, phone, setAuth, navigation]
  );

  handleVerifyRef.current = handleVerify;

  // 1. Google Play Services SMS Consent (Physical SMS auto-capture on this device)
  useEffect(() => {
    const cleanup = startGoogleSmsConsent((extractedOtp) => {
      const clean = String(extractedOtp || '').replace(/\D/g, '').slice(0, 6);
      if (clean.length === 6 && !verifiedSuccessRef.current) {
        setOtp(clean);
        setError('');
        handleVerifyRef.current(clean);
      }
    });

    return () => cleanup();
  }, [smsAttemptKey]);

  const cleanPhone = phone.replace(/^\+91/, '').trim();

  // Timer countdown
  useEffect(() => {
    if (timer <= 0) return;
    const interval = setInterval(() => {
      setTimer((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [timer]);

  const onLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const h = e.nativeEvent.layout.height;
      setContainerHeight(h);
      if (
        !isKeyboardVisible &&
        h > 0 &&
        (idleContainerHeightRef.current === 0 || h >= idleContainerHeightRef.current - 60)
      ) {
        idleContainerHeightRef.current = h;
      }
    },
    [isKeyboardVisible]
  );

  // Keyboard avoidance — reactive to both keyboardHeight and OS window resize (3-button & gesture nav safe)
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      setIsKeyboardVisible(true);
      setKeyboardHeight(e.endCoordinates?.height || 0);
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      setIsKeyboardVisible(false);
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    const osShrunk =
      Platform.OS === 'android'
        ? Math.max(0, idleContainerHeightRef.current - containerHeight)
        : 0;
    const targetOffset = isKeyboardVisible
      ? Math.max(0, keyboardHeight - osShrunk) + (Platform.OS === 'android' && osShrunk < 40 ? 6 : 0)
      : 0;

    Animated.timing(keyboardOffsetAnim, {
      toValue: targetOffset,
      duration: isKeyboardVisible ? 200 : 160,
      useNativeDriver: true,
    }).start();
  }, [containerHeight, isKeyboardVisible, keyboardHeight, keyboardOffsetAnim]);

  const handleResend = async () => {
    if (timer > 0 || resending) return;
    setResending(true);
    setError('');

    try {
      const fullPhone = phone.startsWith('+91') ? phone : `+91${phone}`;
      armGoogleSmsConsent();
      await dusmintApi.sendPhoneOtp(fullPhone);
      recordOtpSent(fullPhone);
      setTimer(45);
      setSmsAttemptKey((prev) => prev + 1);
      setShowResendModal(true);
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Could not resend OTP right now. Please try again.';
      setError(msg);
    } finally {
      setResending(false);
    }
  };

  const focusDimOpacity = keyboardOffsetAnim.interpolate({
    inputRange: [0, 350],
    outputRange: [0, 0.28],
    extrapolate: 'clamp',
  });

  const bottomMargin = isKeyboardVisible ? 12 : Math.max(insets.bottom, 12);

  return (
    <View style={styles.container} onLayout={onLayout}>
      <StatusBar style="light" translucent />

      {/* 1. Fixed full-bleed looping website video + light readability scrim */}
      <View
        style={[
          styles.lockedBackground,
          {
            width: lockedBgSize.width,
            height: lockedBgSize.height,
          },
        ]}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        pointerEvents="none"
      >
        <LoopingVideoBackground
          videoSource={SPLASH_VIDEO_SOURCE}
          fallbackVideoSource={SPLASH_VIDEO_FALLBACK_SOURCE}
          posterSource={SPLASH_POSTER_SOURCE}
          style={StyleSheet.absoluteFill}
        />

        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          style={StyleSheet.absoluteFill}
        >
          <Defs>
            <LinearGradient id="otpHeroScrim" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#000000" stopOpacity="0.34" />
              <Stop offset="36%" stopColor="#000000" stopOpacity="0.06" />
              <Stop offset="62%" stopColor="#000000" stopOpacity="0" />
              <Stop offset="100%" stopColor="#000000" stopOpacity="0.30" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="100" fill="url(#otpHeroScrim)" />
        </Svg>

        <Animated.View
          style={[
            styles.focusDimOverlay,
            {
              opacity: focusDimOpacity,
            },
          ]}
        />
      </View>

      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <View style={styles.backdropDismissArea} />
      </TouchableWithoutFeedback>

      {/* 2. Floating bottom sheet pinned cleanly above keyboard */}
      <View style={styles.sheetWrapper} pointerEvents="box-none">
        <Animated.View
          style={[
            styles.animatedSheetContainer,
            {
              transform: [
                { translateY: Animated.multiply(keyboardOffsetAnim, -1) },
              ],
            },
          ]}
        >
          {/* Floating Back Button */}
          <View style={styles.floatingBackBtnContainer}>
            <TouchableOpacity
              style={styles.floatingBackBtn}
              onPress={() => navigation.goBack()}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="arrow-back" size={20} color="#0F172A" />
            </TouchableOpacity>
          </View>

          {/* White Floating OTP Card */}
          <View
            style={[
              styles.sheet,
              isKeyboardVisible && styles.sheetKeyboard,
              { marginBottom: bottomMargin },
            ]}
          >
            <Text style={styles.title}>Verify your number</Text>

            <View style={styles.subtitleRow}>
              <Text style={styles.subtitleText}>
                Code sent to <Text style={styles.phoneHighlight}>+91 {cleanPhone}</Text>
              </Text>
              <TouchableOpacity
                onPress={() => navigation.goBack()}
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.editNumberText}>Edit</Text>
              </TouchableOpacity>
            </View>

            {/* 6 Digit Input Boxes */}
            <View
              style={[
                styles.otpSection,
                isKeyboardVisible && styles.otpSectionKeyboard,
              ]}
            >
              <OtpInputBoxes
                length={6}
                value={otp}
                onChange={(val) => {
                  setOtp(val);
                  if (error) setError('');
                }}
                hasError={Boolean(error)}
                onComplete={(code) => handleVerify(code)}
                autoFocus={false}
              />

              {/* Inline Error */}
              {Boolean(error) && (
                <View style={styles.errorBox}>
                  <Ionicons
                    name="alert-circle"
                    size={14}
                    color="#EF4444"
                    style={{ marginRight: 6 }}
                  />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              )}
            </View>

            {/* Primary Proceed Button */}
            <View
              style={[
                styles.ctaSection,
                isKeyboardVisible && styles.ctaSectionKeyboard,
              ]}
            >
              <PrimaryButton
                title="Continue"
                onPress={() => handleVerify()}
                loading={loading}
                disabled={otp.length < 6}
                enabledColor="#047A36"
              />
            </View>

            {/* Resend Code Section */}
            <View style={styles.resendSection}>
              <Text style={styles.resendQuestion}>Didn't get the code?</Text>
              {timer > 0 ? (
                <Text style={styles.resendTimerText}>
                  Resend code in <Text style={styles.timerBold}>{timer}s</Text>
                </Text>
              ) : (
                <TouchableOpacity
                  onPress={handleResend}
                  activeOpacity={0.7}
                  disabled={resending}
                  style={styles.resendActionBtn}
                >
                  {resending ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <ActivityIndicator
                        size="small"
                        color="#047A36"
                        style={{ marginRight: 6 }}
                      />
                      <Text style={styles.resendActionText}>Sending OTP...</Text>
                    </View>
                  ) : (
                    <Text style={styles.resendActionText}>Resend OTP</Text>
                  )}
                </TouchableOpacity>
              )}
            </View>
          </View>
        </Animated.View>
      </View>

      {/* Confirmation Modal on Resend */}
      <Modal
        visible={showResendModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowResendModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalIconCircle}>
              <Ionicons name="chatbubble-ellipses" size={28} color="#047A36" />
            </View>

            <Text style={styles.modalTitle}>OTP Sent Again!</Text>
            <Text style={styles.modalBody}>
              A new 6-digit verification code has been dispatched to{' '}
              <Text style={styles.modalPhoneHighlight}>+91 {cleanPhone}</Text>.
            </Text>

            <TouchableOpacity
              style={styles.modalPrimaryBtn}
              onPress={() => setShowResendModal(false)}
              activeOpacity={0.85}
            >
              <Text style={styles.modalPrimaryBtnText}>ENTER CODE</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: AuthSplashTheme.posterMintStart,
    overflow: 'hidden',
  },
  lockedBackground: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  focusDimOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#0F172A',
  },
  backdropDismissArea: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '55%',
    zIndex: 1,
  },
  sheetWrapper: {
    flex: 1,
    justifyContent: 'flex-end',
    width: '100%',
    zIndex: 4,
  },
  animatedSheetContainer: {
    width: '100%',
  },
  floatingBackBtnContainer: {
    paddingHorizontal: 20,
    marginBottom: 14,
  },
  floatingBackBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.16,
        shadowRadius: 8,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  sheet: {
    marginHorizontal: 12,
    backgroundColor: Colors.sheetBg || '#FFFFFF',
    borderRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 20,
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: -8 },
        shadowOpacity: 0.25,
        shadowRadius: 30,
      },
      android: {
        elevation: 16,
      },
    }),
  },
  sheetKeyboard: {
    paddingTop: 18,
    paddingBottom: 14,
  },
  title: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: 20,
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  subtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 14,
    gap: 8,
  },
  subtitleText: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: 13,
    color: '#64748B',
  },
  phoneHighlight: {
    fontFamily: Typography.fontFamily.bold,
    color: '#1E293B',
  },
  editNumberText: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: 13,
    color: '#047A36',
  },
  otpSection: {
    marginTop: 4,
    marginBottom: 6,
  },
  otpSectionKeyboard: {
    marginTop: 4,
    marginBottom: 2,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 4,
  },
  errorText: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: 11,
    color: '#EF4444',
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  ctaSection: {
    marginTop: 14,
    marginBottom: 12,
  },
  ctaSectionKeyboard: {
    marginTop: 10,
    marginBottom: 10,
  },
  resendSection: {
    alignItems: 'flex-start',
    marginTop: 2,
  },
  resendQuestion: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: 12,
    color: '#64748B',
  },
  resendTimerText: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: 13,
    color: '#94A3B8',
    marginTop: 3,
  },
  timerBold: {
    fontFamily: Typography.fontFamily.bold,
    color: '#475569',
  },
  resendActionBtn: {
    marginTop: 3,
  },
  resendActionText: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: 13,
    color: '#047A36',
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 12,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  modalIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#E8F5E9',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontFamily: Typography.fontFamily.bold,
    fontSize: 18,
    color: '#0F172A',
    marginBottom: 8,
  },
  modalBody: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  modalPhoneHighlight: {
    fontFamily: Typography.fontFamily.bold,
    color: '#0F172A',
  },
  modalPrimaryBtn: {
    width: '100%',
    height: 48,
    backgroundColor: '#047A36',
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalPrimaryBtnText: {
    fontFamily: Typography.fontFamily.bold,
    color: '#FFFFFF',
    fontSize: 14,
    letterSpacing: 0.5,
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
});
