import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Image,
  Linking,
  Alert,
  Keyboard,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { translateWithFallback } from '../../../i18n';
import { AuthSplashTheme, Typography } from '@dusmint/ui';
import { LEGAL_LINKS, SPLASH_WORDMARK_LOGO } from '../../../config/splashVideo';
import { PhoneInputField } from './PhoneInputField';
import { PrimaryButton } from './PrimaryButton';
import { OtpInputBoxes } from './OtpInputBoxes';
import { startGoogleSmsConsent } from '../../../utils/GoogleSmsConsent';
import { dusmintApi } from '../../../api-client';

interface LoginSheetProps {
  phone: string;
  onPhoneChange: (phone: string) => void;
  error: string;
  onBlur: () => void;
  loading: boolean;
  isValid: boolean;
  onContinue: () => void;
  isKeyboardVisible?: boolean;
  otpPhone?: string | null;
  onChangeOtpPhone?: () => void;
  onVerifyOtpSuccess?: (sessionData: any) => void;
}

export const LoginSheet: React.FC<LoginSheetProps> = ({
  phone,
  onPhoneChange,
  error,
  onBlur,
  loading,
  onContinue,
  isKeyboardVisible = false,
  otpPhone,
  onChangeOtpPhone,
  onVerifyOtpSuccess,
}) => {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const isCompactWidth = windowWidth <= 340;
  const [otp, setOtp] = useState('');
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [timer, setTimer] = useState(25);
  const [resending, setResending] = useState(false);
  const hasVerified = useRef(false);

  const handleVerifyOtp = useCallback(
    async (codeToVerify?: string) => {
      const cleanOtp = (codeToVerify ?? otp).trim();
      if (cleanOtp.length < 6 || !otpPhone) {
        setOtpError('Please enter the complete 6-digit code');
        return;
      }
      Keyboard.dismiss();
      setOtpError(null);
      setVerifyingOtp(true);
      try {
        const fullPhone = otpPhone.startsWith('+91') ? otpPhone : `+91${otpPhone}`;
        const response = await dusmintApi.verifyPhoneOtp(fullPhone, cleanOtp);
        onVerifyOtpSuccess?.(response);
      } catch (err: any) {
        const serverMsg =
          err?.response?.data?.message ||
          (err?.code === 'ECONNREFUSED' ||
          err?.message?.includes('Network Error') ||
          err?.message?.includes('timeout')
            ? 'Unable to connect to server. Please check your internet connection or try again.'
            : err?.message || 'Invalid OTP code. Please check and try again.');
        setOtpError(serverMsg);
      } finally {
        setVerifyingOtp(false);
      }
    },
    [otp, otpPhone, onVerifyOtpSuccess]
  );

  // Reset timer when entering OTP step
  useEffect(() => {
    if (!otpPhone) return;
    setTimer(25);
    setOtp('');
    setOtpError(null);
    hasVerified.current = false;
  }, [otpPhone]);

  // Countdown timer
  useEffect(() => {
    if (!otpPhone || timer <= 0) return;
    const interval = setInterval(() => {
      setTimer((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [otpPhone, timer]);

  // Google Play Services SMS Consent auto-capture
  useEffect(() => {
    if (!otpPhone) return;
    const cleanup = startGoogleSmsConsent((extractedOtp) => {
      if (extractedOtp && extractedOtp.length === 6) {
        setOtp(extractedOtp);
        handleVerifyOtp(extractedOtp);
      }
    });
    return () => cleanup();
  }, [otpPhone, handleVerifyOtp]);

  // Auto-verify as soon as 6 digits are filled (manually or via autofill)
  useEffect(() => {
    if (!otpPhone) return;
    if (otp.length === 6 && !verifyingOtp && !hasVerified.current) {
      hasVerified.current = true;
      handleVerifyOtp(otp);
    } else if (otp.length < 6) {
      hasVerified.current = false;
    }
  }, [otpPhone, otp, verifyingOtp, handleVerifyOtp]);

  const handleResendOtp = async () => {
    if (!otpPhone || timer > 0 || resending) return;
    setResending(true);
    setOtpError(null);
    try {
      const fullPhone = otpPhone.startsWith('+91') ? otpPhone : `+91${otpPhone}`;
      await dusmintApi.sendPhoneOtp(fullPhone);
      setTimer(30);
    } catch {
      setTimer(30);
    } finally {
      setResending(false);
    }
  };

  const isTenDigitsReady = phone.replace(/[^0-9]/g, '').length === 10;
  const bottomMargin = isKeyboardVisible ? 10 : Math.max(insets.bottom, 12);

  const openLegalUrl = useCallback(async (url: string, title: string) => {
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
        return;
      }
      await Linking.openURL(url);
    } catch {
      Alert.alert(title, `Please visit ${url}`);
    }
  }, []);

  return (
    <View
      style={[
        styles.card,
        {
          marginBottom: bottomMargin,
          paddingHorizontal: isCompactWidth ? 16 : 20,
        },
        isKeyboardVisible && styles.cardKeyboard,
      ]}
    >
      {/* Official DusMint Wordmark Logo Asset */}
      <View style={[styles.wordLogoRow, { marginLeft: -10 }]}>
        <Image
          source={SPLASH_WORDMARK_LOGO}
          style={styles.wordmarkImage}
          resizeMode="contain"
          accessible
          accessibilityRole="image"
          accessibilityLabel="Dusmint"
        />
      </View>

      {otpPhone ? (
        <>
          <Text style={styles.subtitle} numberOfLines={1} adjustsFontSizeToFit>
            Enter the OTP sent to +91 {otpPhone}
          </Text>

          <View style={styles.otpHeaderRow}>
            <Text style={[styles.caption, isKeyboardVisible && styles.captionKeyboard]}>
              ENTER OTP
            </Text>
            {onChangeOtpPhone ? (
              <TouchableOpacity
                onPress={() => {
                  setOtp('');
                  setOtpError(null);
                  onChangeOtpPhone();
                }}
                activeOpacity={0.7}
              >
                <Text style={styles.changePhoneText}>Change number</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <OtpInputBoxes
            value={otp}
            onChange={(text) => {
              setOtp(text);
              if (otpError) setOtpError(null);
            }}
            hasError={Boolean(otpError)}
            autoFocus
          />

          {otpError ? (
            <View style={styles.errorContainer} accessible accessibilityLiveRegion="polite">
              <Text style={styles.errorText}>{otpError}</Text>
            </View>
          ) : null}

          <View style={[styles.buttonContainer, isKeyboardVisible && styles.buttonContainerKeyboard]}>
            <PrimaryButton
              title="VERIFY & CONTINUE"
              onPress={() => handleVerifyOtp()}
              loading={verifyingOtp}
              disabled={otp.trim().length < 6}
              height={56}
              borderRadius={16}
              fontSize={16}
              letterSpacing={0.96}
              fontFamily={Typography.fontFamily.extraBold}
              enabledColor={AuthSplashTheme.primaryButton}
              disabledColor={AuthSplashTheme.disabledButton}
            />
          </View>

          <View style={styles.resendSection}>
            <Text style={styles.resendQuestion}>Didn't get the code?</Text>
            {timer > 0 ? (
              <Text style={styles.resendTimerText}>
                Resend code in <Text style={styles.timerBold}>{timer}s</Text>
              </Text>
            ) : (
              <TouchableOpacity
                onPress={handleResendOtp}
                activeOpacity={0.7}
                disabled={resending}
                style={styles.resendActionBtn}
              >
                {resending ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <ActivityIndicator
                      size="small"
                      color={AuthSplashTheme.primaryButton}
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
        </>
      ) : (
        <>
          {/* Subtext */}
          <Text style={styles.subtitle} numberOfLines={1} adjustsFontSizeToFit>
            {translateWithFallback('auth.login_subtitle', 'Enter your mobile number to get started')}
          </Text>

          {/* Field Label (18px above the phone field) */}
          <Text style={[styles.caption, isKeyboardVisible && styles.captionKeyboard]}>
            {translateWithFallback('auth.phone_label', 'PHONE NUMBER')}
          </Text>

          {/* Phone Input Field */}
          <PhoneInputField
            value={phone}
            onChangeText={onPhoneChange}
            hasError={Boolean(error)}
            onBlur={onBlur}
            onSubmitEditing={onContinue}
          />

          {/* Inline error text */}
          {Boolean(error) ? (
            <View style={styles.errorContainer} accessible accessibilityLiveRegion="polite">
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {/* CONTINUE Button */}
          <View style={[styles.buttonContainer, isKeyboardVisible && styles.buttonContainerKeyboard]}>
            <PrimaryButton
              title={translateWithFallback('auth.continue_cta', 'CONTINUE')}
              onPress={onContinue}
              loading={loading}
              disabled={!isTenDigitsReady}
              height={56}
              borderRadius={16}
              fontSize={16}
              letterSpacing={0.96}
              fontFamily={Typography.fontFamily.extraBold}
              enabledColor={AuthSplashTheme.primaryButton}
              disabledColor={AuthSplashTheme.disabledButton}
            />
          </View>
        </>
      )}

      {/* Terms & Privacy Policy Links */}
      <Text style={[styles.termsText, isKeyboardVisible && styles.termsTextKeyboard]}>
        {translateWithFallback('auth.terms_prefix', 'By continuing, you agree to our ')}
        <Text
          style={styles.termsLink}
          accessibilityRole="link"
          onPress={() =>
            openLegalUrl(
              LEGAL_LINKS.termsOfService,
              translateWithFallback('auth.terms_link', 'Terms of Service')
            )
          }
        >
          {translateWithFallback('auth.terms_link', 'Terms of Service')}
        </Text>
        {translateWithFallback('auth.terms_and', ' & ')}
        <Text
          style={styles.termsLink}
          accessibilityRole="link"
          onPress={() =>
            openLegalUrl(
              LEGAL_LINKS.privacyPolicy,
              translateWithFallback('auth.privacy_link', 'Privacy Policy')
            )
          }
        >
          {translateWithFallback('auth.privacy_link', 'Privacy Policy')}
        </Text>
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    paddingTop: 22,
    paddingBottom: 18,
    ...Platform.select({
      ios: {
        shadowColor: AuthSplashTheme.cardShadowColor,
        shadowOffset: { width: 0, height: -8 },
        shadowOpacity: 0.12,
        shadowRadius: 30,
      },
      android: {
        elevation: 14,
      },
    }),
  },
  cardKeyboard: {
    paddingTop: 18,
    paddingBottom: 14,
  },
  wordLogoRow: {
    marginBottom: 4,
    alignItems: 'flex-start',
  },
  wordmarkImage: {
    width: 124,
    height: 36,
  },
  subtitle: {
    fontSize: 14,
    fontFamily: Typography.fontFamily.medium,
    color: AuthSplashTheme.secondaryText,
    marginTop: 2,
    lineHeight: 19,
  },
  caption: {
    fontSize: 11,
    fontFamily: Typography.fontFamily.bold,
    letterSpacing: 0.88,
    color: AuthSplashTheme.labelInk,
    marginTop: 16,
    marginBottom: 10,
    textTransform: 'uppercase',
  },
  captionKeyboard: {
    marginTop: 12,
    marginBottom: 8,
  },
  errorContainer: {
    marginTop: 6,
    paddingHorizontal: 4,
  },
  errorText: {
    fontSize: 12,
    fontFamily: Typography.fontFamily.medium,
    color: AuthSplashTheme.error,
  },
  buttonContainer: {
    marginTop: 14,
  },
  buttonContainerKeyboard: {
    marginTop: 12,
  },
  termsText: {
    fontSize: 11.5,
    fontFamily: Typography.fontFamily.regular,
    color: AuthSplashTheme.secondaryText,
    textAlign: 'center',
    marginTop: 14,
    lineHeight: 17,
  },
  termsTextKeyboard: {
    marginTop: 10,
  },
  termsLink: {
    color: AuthSplashTheme.textInk,
    fontFamily: Typography.fontFamily.bold,
  },
  otpHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  changePhoneText: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: 12,
    color: AuthSplashTheme.primaryButton,
    marginBottom: 8,
  },
  resendSection: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  resendQuestion: {
    fontSize: 12.5,
    fontFamily: Typography.fontFamily.regular,
    color: AuthSplashTheme.secondaryText,
  },
  resendTimerText: {
    fontSize: 12.5,
    fontFamily: Typography.fontFamily.medium,
    color: AuthSplashTheme.secondaryText,
  },
  timerBold: {
    fontFamily: Typography.fontFamily.bold,
    color: AuthSplashTheme.textInk,
  },
  resendActionBtn: {
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  resendActionText: {
    fontSize: 12.5,
    fontFamily: Typography.fontFamily.bold,
    color: AuthSplashTheme.primaryButton,
  },
});
