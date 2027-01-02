import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
} from 'react-native';
import { translateWithFallback } from '../../../i18n';
import { AuthSplashTheme, Typography } from '@dusmint/ui';
import { IndiaFlag } from './IndiaFlag';

interface PhoneInputFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  hasError?: boolean;
  onBlur?: () => void;
  onSubmitEditing?: () => void;
}

export const PhoneInputField: React.FC<PhoneInputFieldProps> = ({
  value,
  onChangeText,
  hasError = false,
  onBlur,
  onSubmitEditing,
}) => {
  const [isFocused, setIsFocused] = useState(false);

  const handleTextChange = (text: string) => {
    // Only accept numeric digits up to 10 characters
    const digitsOnly = text.replace(/[^0-9]/g, '').slice(0, 10);
    onChangeText(digitsOnly);
  };

  return (
    <View
      style={[
        styles.container,
        isFocused && styles.containerFocused,
        hasError && styles.containerError,
      ]}
    >
      {/* TODO: Add country code picker in future release */}
      <View
        style={styles.prefixContainer}
        accessible
        accessibilityLabel="Country code India plus 91"
      >
        <IndiaFlag width={24} height={17} />
        <Text style={styles.countryCode}>+91</Text>
      </View>

      <View style={styles.divider} importantForAccessibility="no" />

      <TextInput
        style={styles.input}
        value={value}
        onChangeText={handleTextChange}
        placeholder={translateWithFallback('auth.phone_placeholder', 'Enter mobile number')}
        placeholderTextColor={AuthSplashTheme.secondaryText}
        keyboardType="number-pad"
        maxLength={10}
        selectionColor={AuthSplashTheme.primaryButton}
        returnKeyType="done"
        autoFocus={false}
        autoCorrect={false}
        textContentType="telephoneNumber"
        autoComplete="tel-national"
        accessibilityLabel={translateWithFallback('auth.phone_a11y', 'Mobile number')}
        accessibilityHint={translateWithFallback('auth.phone_hint', 'Enter your 10 digit mobile number')}
        onFocus={() => setIsFocused(true)}
        onBlur={() => {
          setIsFocused(false);
          onBlur?.();
        }}
        onSubmitEditing={onSubmitEditing}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    height: 54,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: AuthSplashTheme.fieldBorder,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  containerFocused: {
    borderColor: AuthSplashTheme.primaryButton,
  },
  containerError: {
    borderColor: AuthSplashTheme.error,
  },
  prefixContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
  },
  countryCode: {
    fontSize: 16,
    fontFamily: Typography.fontFamily.bold,
    color: AuthSplashTheme.textInk,
    marginLeft: 8,
    includeFontPadding: false,
    lineHeight: 20,
    textAlignVertical: 'center',
  },
  divider: {
    width: 1,
    height: 24,
    backgroundColor: AuthSplashTheme.phoneDivider,
    marginHorizontal: 12,
  },
  input: {
    flex: 1,
    height: '100%',
    fontSize: 16,
    fontFamily: Typography.fontFamily.medium,
    color: AuthSplashTheme.textInk,
    padding: 0,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
});
