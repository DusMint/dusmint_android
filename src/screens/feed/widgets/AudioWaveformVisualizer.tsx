import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated } from 'react-native';

interface Props {
  isListening: boolean;
  barColor?: string;
  /** Real microphone volume from expo-speech-recognition (-2..10). Falls back when null/undefined. */
  volumeLevel?: number | null;
}

const BAR_WEIGHTS = [0.45, 0.72, 0.92, 1.0, 0.92, 0.72, 0.45];
const RESTING_HEIGHTS = [6, 10, 14, 18, 14, 10, 6];

export const AudioWaveformVisualizer: React.FC<Props> = ({
  isListening,
  barColor = '#8B5CF6',
  volumeLevel = null,
}) => {
  const barHeights = useRef([
    new Animated.Value(8),
    new Animated.Value(14),
    new Animated.Value(22),
    new Animated.Value(30),
    new Animated.Value(22),
    new Animated.Value(14),
    new Animated.Value(8),
  ]).current;

  const smoothedVolumeRef = useRef(0);

  // Fallback synthetic oscillation when OS volumechange events are unavailable
  useEffect(() => {
    if (!isListening) {
      smoothedVolumeRef.current = 0;
      barHeights.forEach((h, i) => {
        Animated.timing(h, {
          toValue: RESTING_HEIGHTS[i],
          duration: 240,
          useNativeDriver: false,
        }).start();
      });
      return;
    }

    if (volumeLevel !== null && volumeLevel !== undefined) {
      return;
    }

    const animations = barHeights.map((h, i) => {
      const minH = 6 + (i % 3) * 4;
      const maxH = 26 + (i % 4) * 6;
      return Animated.loop(
        Animated.sequence([
          Animated.timing(h, {
            toValue: maxH,
            duration: 180 + i * 40,
            useNativeDriver: false,
          }),
          Animated.timing(h, {
            toValue: minH,
            duration: 180 + i * 40,
            useNativeDriver: false,
          }),
        ])
      );
    });

    Animated.parallel(animations).start();

    return () => {
      animations.forEach((anim) => anim.stop());
    };
  }, [isListening, volumeLevel !== null && volumeLevel !== undefined, barHeights]);

  // Smooth EMA animation driven by live microphone decibels
  useEffect(() => {
    if (!isListening || volumeLevel === null || volumeLevel === undefined) {
      return;
    }

    // expo-speech-recognition reports volume between -2 (silent) and 10 (loud)
    const rawNorm = Math.max(0, Math.min(1, (volumeLevel + 1) / 11));
    const ema = smoothedVolumeRef.current * 0.55 + rawNorm * 0.45;
    smoothedVolumeRef.current = ema;

    const frameAnims = barHeights.map((h, i) => {
      const targetHeight = Math.round(6 + ema * 32 * BAR_WEIGHTS[i]);
      return Animated.timing(h, {
        toValue: targetHeight,
        duration: 85,
        useNativeDriver: false,
      });
    });

    Animated.parallel(frameAnims).start();
  }, [isListening, volumeLevel, barHeights]);

  return (
    <View style={styles.container}>
      {barHeights.map((h, index) => (
        <Animated.View
          key={index}
          style={[
            styles.bar,
            {
              height: h,
              backgroundColor: barColor,
            },
          ]}
        />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 48,
    gap: 5,
  },
  bar: {
    width: 4,
    borderRadius: 2,
  },
});
