import React from 'react';
import { View, Text, StyleSheet, NativeModules } from 'react-native';
import appConfig from '../../../../app.json';

interface Props {
  version?: string;
  build?: string;
}

const NATIVE_CONSTANTS = NativeModules?.InAppUpdate?.getConstants?.();
const DEFAULT_VERSION =
  NATIVE_CONSTANTS?.versionName || appConfig?.expo?.version || '1.0.12';
const DEFAULT_BUILD = String(
  NATIVE_CONSTANTS?.versionCode || appConfig?.expo?.android?.versionCode || '13'
);

export const AppVersionFooter: React.FC<Props> = ({
  version = DEFAULT_VERSION,
  build = DEFAULT_BUILD,
}) => {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>
        DusMint App version {version} ({build})
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: 24,
    marginBottom: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 11,
    color: '#94A3B8',
  },
});
