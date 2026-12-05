import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Image,
  Linking,
  Alert,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { translateWithFallback } from '../../../i18n';
import { AuthSplashTheme, Typography } from '@dusmint/ui';
import { LEGAL_LINKS, SPLASH_WORDMARK_LOGO } from '../../../config/splashVideo';
import { PhoneInputField } from './PhoneInputField';
import { PrimaryButton } from './PrimaryButton';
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

  const handleVerifyOtp = async () => {
    const cleanOtp = otp.trim();
    if (cleanOtp.length < 4 || !otpPhone) {
      setOtpError('Please enter a valid OTP');
      return;
    }
    setOtpError(null);
    setVerifyingOtp(true);
    try {
      const response = await dusmintApi.verifyPhoneOtp(otpPhone, cleanOtp);
      onVerifyOtpSuccess?.(response);
    } catch (err: any) {
      setOtpError(err?.response?.data?.message || err?.message || 'OTP verification failed');
    } finally {
      setVerifyingOtp(false);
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

          <TextInput
            value={otp}
            onChangeText={(text) => {
              setOtp(text.replace(/[^0-9]/g, '').slice(0, 6));
              if (otpError) setOtpError(null);
            }}
            keyboardType="number-pad"
            maxLength={6}
            placeholder="Enter 4-6 digit OTP"
            placeholderTextColor={AuthSplashTheme.secondaryText}
            style={styles.otpInput}
            autoFocus
            editable={!verifyingOtp}
            onSubmitEditing={handleVerifyOtp}
          />

          {otpError ? (
            <View style={styles.errorContainer} accessible accessibilityLiveRegion="polite">
              <Text style={styles.errorText}>{otpError}</Text>
            </View>
          ) : null}

          <View style={[styles.buttonContainer, isKeyboardVisible && styles.buttonContainerKeyboard]}>
            <PrimaryButton
              title="VERIFY & CONTINUE"
              onPress={handleVerifyOtp}
              loading={verifyingOtp}
              disabled={otp.trim().length < 4}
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
  otpInput: {
    height: 54,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D5E0DD',
    backgroundColor: '#F7FAF9',
    paddingHorizontal: 16,
    fontFamily: Typography.fontFamily.bold,
    fontSize: 18,
    letterSpacing: 6,
    color: AuthSplashTheme.textInk,
  },
});
