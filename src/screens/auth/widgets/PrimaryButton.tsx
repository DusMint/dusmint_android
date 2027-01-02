import React from 'react';
import {
  TouchableOpacity,
  Text,
  ActivityIndicator,
  StyleSheet,
  type ViewStyle,
} from 'react-native';
import { Colors, Typography } from '@dusmint/ui';

interface PrimaryButtonProps {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
  height?: number;
  borderRadius?: number;
  fontSize?: number;
  letterSpacing?: number;
  fontFamily?: string;
  enabledColor?: string;
  disabledColor?: string;
}

export const PrimaryButton: React.FC<PrimaryButtonProps> = ({
  title,
  onPress,
  disabled = false,
  loading = false,
  style,
  height = 54,
  borderRadius = 16,
  fontSize = 17,
  letterSpacing = 1,
  fontFamily = Typography.fontFamily.bold,
  enabledColor = Colors.primaryGreen || '#22C55E',
  disabledColor = Colors.primaryGreenDisabled || 'rgba(34, 197, 94, 0.45)',
}) => {
  const isInteractive = !disabled && !loading;

  return (
    <TouchableOpacity
      style={[
        styles.button,
        {
          height,
          borderRadius,
          backgroundColor: disabled ? disabledColor : enabledColor,
        },
        style,
      ]}
      onPress={isInteractive ? onPress : undefined}
      activeOpacity={0.85}
      disabled={!isInteractive}
      accessible={true}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{
        disabled,
        busy: loading,
      }}
    >
      {loading ? (
        <ActivityIndicator size={22} color="#FFFFFF" />
      ) : (
        <Text
          style={[
            styles.text,
            {
              fontSize,
              letterSpacing,
              fontFamily,
            },
          ]}
        >
          {title}
        </Text>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    width: '100%',
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 0,
    shadowOpacity: 0,
  },
  text: {
    color: Colors.onPrimary || '#FFFFFF',
    textTransform: 'uppercase',
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
});
