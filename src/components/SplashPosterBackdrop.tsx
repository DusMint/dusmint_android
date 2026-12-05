import React, { useState } from 'react';
import {
  View,
  Image,
  StyleSheet,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { AuthSplashTheme } from '../ui/theme/colors';

interface SplashPosterBackdropProps {
  posterSource?: ImageSourcePropType | null;
  gradientColors?: readonly [string, string];
  style?: StyleProp<ViewStyle>;
}

/**
 * Instant botanical backdrop + first-frame poster rendered underneath/before video.
 * Ensures the screen is never blank or flashing black during decoder warm-up, errors, or reduce-motion.
 */
export const SplashPosterBackdrop: React.FC<SplashPosterBackdropProps> = ({
  posterSource,
  gradientColors = [
    AuthSplashTheme.posterMintStart,
    AuthSplashTheme.posterMintEnd,
  ],
  style,
}) => {
  const [posterFailed, setPosterFailed] = useState(false);

  return (
    <View
      style={[styles.container, style]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      pointerEvents="none"
    >
      <View style={styles.gradientLayer} pointerEvents="none">
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <Defs>
            <LinearGradient id="splashPosterGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor={gradientColors[0]} stopOpacity="1" />
              <Stop offset="100%" stopColor={gradientColors[1]} stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="100" fill="url(#splashPosterGrad)" />
        </Svg>
      </View>

      {posterSource && !posterFailed ? (
        <View style={styles.posterLayer} pointerEvents="none">
          <Image
            source={posterSource}
            style={styles.posterImage}
            resizeMode="cover"
            fadeDuration={0}
            onError={() => setPosterFailed(true)}
          />
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: AuthSplashTheme.posterMintStart,
    overflow: 'hidden',
  },
  gradientLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 0,
  },
  posterLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1,
  },
  posterImage: {
    width: '100%',
    height: '100%',
  },
});
