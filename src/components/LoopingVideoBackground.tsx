import React, { Component, useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  AppState,
  type AppStateStatus,
  type ImageSourcePropType,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { requireOptionalNativeModule } from 'expo';
import { SplashPosterBackdrop } from './SplashPosterBackdrop';
import { AuthSplashTheme } from '../ui/theme/colors';

export interface LoopingVideoBackgroundProps {
  /** Local asset module id (`require(...)`) or stream URI, or `null` to show poster fallback only. */
  videoSource: number | string | null;
  /** Optional 720p fallback asset if primary 1080p decoding errors on low-end devices. */
  fallbackVideoSource?: number | string | null;
  /** First-frame poster image shown immediately while video buffers or on fallback. */
  posterSource?: ImageSourcePropType | null;
  /** Solid/gradient base color while poster decodes. */
  fallbackGradientColors?: readonly [string, string];
  style?: StyleProp<ViewStyle>;
}

type ExpoVideoModuleType = typeof import('expo-video');

function getSafeExpoVideo(): ExpoVideoModuleType | null {
  try {
    const nativeMod = requireOptionalNativeModule('ExpoVideo');
    if (!nativeMod) {
      return null;
    }
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('expo-video') as ExpoVideoModuleType;
  } catch {
    return null;
  }
}

interface ErrorBoundaryState {
  hasCrashed: boolean;
}

class VideoLayerErrorBoundary extends Component<
  { children: React.ReactNode; onError: () => void },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasCrashed: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasCrashed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    if (this.state.hasCrashed) {
      return null;
    }
    return this.props.children;
  }
}

interface InnerPlayerProps {
  expoVideo: ExpoVideoModuleType;
  videoSource: number | string;
  shouldPlay: boolean;
  onFirstFrame: () => void;
  onPlaybackError: () => void;
}

const ExpoVideoPlayerLayer: React.FC<InnerPlayerProps> = ({
  expoVideo,
  videoSource,
  shouldPlay,
  onFirstFrame,
  onPlaybackError,
}) => {
  const { useVideoPlayer, VideoView } = expoVideo;

  const shouldPlayRef = useRef(shouldPlay);
  shouldPlayRef.current = shouldPlay;

  const player = useVideoPlayer(videoSource, (p) => {
    p.loop = true;
    p.muted = true;
    p.volume = 0;
    p.audioMixingMode = 'mixWithOthers';
    p.staysActiveInBackground = false;
    p.keepScreenOnWhilePlaying = false;
    if (shouldPlay) {
      p.play();
    }
  });

  useEffect(() => {
    const sub = player.addListener('statusChange', ({ status, error }) => {
      if (status === 'error' || error) {
        onPlaybackError();
      } else if (status === 'readyToPlay' && shouldPlayRef.current) {
        try {
          player.loop = true;
          player.play();
        } catch {
          // ignore transient play errors
        }
      }
    });
    const endSub = player.addListener('playToEnd', () => {
      if (shouldPlayRef.current) {
        try {
          player.currentTime = 0;
          player.play();
        } catch {
          // ignore transient replay errors
        }
      }
    });
    return () => {
      sub.remove();
      endSub.remove();
    };
  }, [player, onPlaybackError]);

  useEffect(() => {
    try {
      if (shouldPlay) {
        player.play();
      } else {
        player.pause();
      }
    } catch {
      onPlaybackError();
    }
  }, [player, shouldPlay, onPlaybackError]);

  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      nativeControls={false}
      fullscreenOptions={{ enable: false }}
      allowsPictureInPicture={false}
      surfaceType="textureView"
      useExoShutter={false}
      onFirstFrameRender={onFirstFrame}
    />
  );
};

/**
 * Reusable full-bleed muted looping background video with instant poster,
 * optional 720p fallback, AppState + navigation lifecycle pause/resume,
 * reduce-motion support, and graceful error fallback.
 */
export const LoopingVideoBackground: React.FC<LoopingVideoBackgroundProps> = ({
  videoSource,
  fallbackVideoSource = null,
  posterSource = null,
  fallbackGradientColors = [
    AuthSplashTheme.posterMintStart,
    AuthSplashTheme.posterMintEnd,
  ],
  style,
}) => {
  const isFocused = useIsFocused();
  const [appState, setAppState] = useState<AppStateStatus>(AppState.currentState);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [usingFallbackVideo, setUsingFallbackVideo] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [firstFrameReady, setFirstFrameReady] = useState(false);
  const mountedRef = useRef(true);
  const warnedMissingNativeRef = useRef(false);

  const expoVideoModule = React.useMemo(() => getSafeExpoVideo(), []);

  useEffect(() => {
    if (!expoVideoModule && !warnedMissingNativeRef.current && __DEV__) {
      warnedMissingNativeRef.current = true;
      console.warn(
        '[LoopingVideoBackground] ExpoVideo native module not linked; displaying poster fallback.'
      );
    }
  }, [expoVideoModule]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Respect system Reduce Motion / Battery Saver animations toggle
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mountedRef.current) {
          setReduceMotion(Boolean(enabled));
        }
      })
      .catch(() => {});

    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      if (mountedRef.current) {
        setReduceMotion(Boolean(enabled));
      }
    });
    return () => {
      sub.remove();
    };
  }, []);

  // Pause when backgrounded / inactive; resume when returning active
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (mountedRef.current) {
        setAppState(nextState);
      }
    });
    return () => {
      sub.remove();
    };
  }, []);

  useEffect(() => {
    setUsingFallbackVideo(false);
    setHasError(false);
    setFirstFrameReady(false);
  }, [videoSource]);

  const activeSource = usingFallbackVideo ? fallbackVideoSource : videoSource;

  const handleFirstFrame = useCallback(() => {
    if (mountedRef.current) {
      setFirstFrameReady(true);
    }
  }, []);

  const handlePlaybackError = useCallback(() => {
    if (!mountedRef.current) return;
    if (
      !usingFallbackVideo &&
      fallbackVideoSource &&
      fallbackVideoSource !== videoSource
    ) {
      setUsingFallbackVideo(true);
      setFirstFrameReady(false);
      return;
    }
    setHasError(true);
    setFirstFrameReady(false);
  }, [usingFallbackVideo, fallbackVideoSource, videoSource]);

  const canRenderVideo =
    Boolean(activeSource) && Boolean(expoVideoModule) && !reduceMotion && !hasError;
  const shouldPlay = canRenderVideo && isFocused && appState === 'active';

  return (
    <View
      style={[styles.container, style]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      pointerEvents="none"
    >
      {canRenderVideo && expoVideoModule && activeSource !== null ? (
        <VideoLayerErrorBoundary
          key={usingFallbackVideo ? 'fallback' : 'primary'}
          onError={handlePlaybackError}
        >
          <ExpoVideoPlayerLayer
            expoVideo={expoVideoModule}
            videoSource={activeSource}
            shouldPlay={shouldPlay}
            onFirstFrame={handleFirstFrame}
            onPlaybackError={handlePlaybackError}
          />
        </VideoLayerErrorBoundary>
      ) : null}

      {/* Instant poster remains visible until real first frame renders, and stays visible on fallback */}
      {!firstFrameReady || !canRenderVideo ? (
        <SplashPosterBackdrop
          posterSource={posterSource}
          gradientColors={fallbackGradientColors}
          style={StyleSheet.absoluteFill}
        />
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
});
