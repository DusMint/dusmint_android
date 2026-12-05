import React, { useCallback } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  Platform,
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

interface LoginSheetProps {
  phone: string;
  onPhoneChange: (phone: string) => void;
  error: string;
  onBlur: () => void;
  loading: boolean;
  isValid: boolean;
  onContinue: () => void;
  isKeyboardVisible?: boolean;
}

export const LoginSheet: React.FC<LoginSheetProps> = ({
  phone,
  onPhoneChange,
  error,
  onBlur,
  loading,
  onContinue,
  isKeyboardVisible = false,
}) => {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const isCompactWidth = windowWidth <= 340;

  const isTenDigitsReady = phone.replace(/[^0-9]/g, '').length === 10;
  const bottomMargin = isKeyboardVisible ? 12 : Math.max(insets.bottom, 12);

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
      {/* Official DusMint Wordmark Logo Asset inside card */}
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

      {/* Card heading */}
      <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit>
        {translateWithFallback(
          'auth.login_subtitle',
          'Enter your mobile number to get started'
        )}
      </Text>

      {/* Label "PHONE NUMBER" (14px below heading) */}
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

      {/* Inline validation/server error */}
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
    paddingTop: 20,
    paddingBottom: 16,
    ...Platform.select({
      ios: {
        shadowColor: AuthSplashTheme.cardShadowColor,
        shadowOffset: { width: 0, height: -8 },
        shadowOpacity: 0.25,
        shadowRadius: 30,
      },
      android: {
        elevation: 16,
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
  title: {
    fontSize: 15,
    fontFamily: Typography.fontFamily.bold,
    color: AuthSplashTheme.textInk,
    lineHeight: 20,
  },
  caption: {
    fontSize: 11,
    fontFamily: Typography.fontFamily.bold,
    letterSpacing: 0.88,
    color: AuthSplashTheme.labelInk,
    marginTop: 14,
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  captionKeyboard: {
    marginTop: 10,
    marginBottom: 6,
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
    fontSize: 11,
    fontFamily: Typography.fontFamily.regular,
    color: AuthSplashTheme.secondaryText,
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 16,
  },
  termsTextKeyboard: {
    marginTop: 10,
  },
  termsLink: {
    color: AuthSplashTheme.textInk,
    fontFamily: Typography.fontFamily.bold,
  },
});
