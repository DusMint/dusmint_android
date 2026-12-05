import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  TouchableWithoutFeedback,
  Keyboard,
  Platform,
  Animated,
  useWindowDimensions,
  Dimensions,
  type LayoutChangeEvent,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { translateWithFallback } from '../../i18n';
import { AuthSplashTheme, Typography } from '@dusmint/ui';
import { RootStackParamList } from '../../navigation/types';
import { LoopingVideoBackground } from '../../components/LoopingVideoBackground';
import { SPLASH_POSTER_SOURCE, SPLASH_VIDEO_SOURCE } from '../../config/splashVideo';
import { LoginSheet } from './widgets/LoginSheet';
import { useLoginController } from './controllers/useLoginController';
import { useAuthStore } from '../../state/useAuthStore';

type Props = NativeStackScreenProps<RootStackParamList, 'Login'>;

export const LoginScreen: React.FC<Props> = ({ navigation, route }) => {
  const insets = useSafeAreaInsets();
  const canGoBack = Boolean(route?.params?.canGoBack && navigation.canGoBack());
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [containerHeight, setContainerHeight] = useState(windowHeight);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const idleContainerHeightRef = useRef(windowHeight);
  const keyboardOffsetAnim = useRef(new Animated.Value(0)).current;

  // Lock background video viewport height so Android adjustResize never shrinks or jumps the video.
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
      if (containerHeight > 0) {
        idleContainerHeightRef.current = containerHeight;
      }
    }
  }, [windowWidth, windowHeight, containerHeight, isKeyboardVisible]);

  const [otpStepPhone, setOtpStepPhone] = useState<string | null>(null);

  const {
    phone,
    error,
    loading,
    isValid,
    handlePhoneChange,
    handleBlur,
    handleContinue,
  } = useLoginController((validPhone) => {
    setOtpStepPhone(validPhone);
  });

  const handleSkip = () => {
    useAuthStore.getState().setGuest(true);
    if (canGoBack) {
      navigation.goBack();
    } else {
      navigation.replace('MainTabs', { screen: 'HomeTab' });
    }
  };

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    setContainerHeight(h);
  }, []);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      setIsKeyboardVisible(true);
      setKeyboardHeight(e.endCoordinates.height);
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
    const osShrunkHeight = Math.max(0, idleContainerHeightRef.current - containerHeight);
    const neededShift = isKeyboardVisible
      ? Math.max(0, keyboardHeight - osShrunkHeight) + (Platform.OS === 'android' && osShrunkHeight < 40 ? 6 : 0)
      : 0;

    Animated.timing(keyboardOffsetAnim, {
      toValue: neededShift,
      duration: isKeyboardVisible ? 200 : 160,
      useNativeDriver: true,
    }).start();
  }, [containerHeight, isKeyboardVisible, keyboardHeight, keyboardOffsetAnim]);

  const topPadding = insets.top + (Platform.OS === 'android' ? 12 : 8);

  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
      <View style={styles.container} onLayout={onLayout}>
        <StatusBar style="dark" />

        {/* 1. Fixed full-screen muted looping video with instant poster (never resizes or jumps) */}
        <LoopingVideoBackground
          videoSource={SPLASH_VIDEO_SOURCE}
          posterSource={SPLASH_POSTER_SOURCE}
          style={[
            styles.lockedBackground,
            {
              width: lockedBgSize.width,
              height: lockedBgSize.height,
            },
          ]}
        />

        {/* 2. Top-left "Delivered in minutes" chip + Top-right "Skip" pill */}
        <View style={[styles.topBar, { paddingTop: topPadding }]} pointerEvents="box-none">
          <View style={styles.topLeftGroup} pointerEvents="box-none">
            {canGoBack ? (
              <TouchableOpacity
                style={styles.backButton}
                onPress={() => navigation.goBack()}
                activeOpacity={0.75}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                accessibilityRole="button"
                accessibilityLabel="Go back"
              >
                <Ionicons name="arrow-back" size={20} color={AuthSplashTheme.textInk} />
              </TouchableOpacity>
            ) : null}
          </View>

          <TouchableOpacity
            style={styles.skipTouchTarget}
            onPress={handleSkip}
            activeOpacity={0.8}
            hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={translateWithFallback('auth.skip_a11y', 'Skip login and browse')}
          >
            <View style={styles.skipPill}>
              <Text style={styles.skipText}>
                {translateWithFallback('auth.skip', 'Skip')}
              </Text>
              <Ionicons
                name="chevron-forward"
                size={14}
                color={AuthSplashTheme.textInk}
              />
            </View>
          </TouchableOpacity>
        </View>

        {/* 3. Fixed floating bottom login card (slides cleanly with keyboard) */}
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
            <LoginSheet
              phone={phone}
              onPhoneChange={handlePhoneChange}
              error={error}
              onBlur={handleBlur}
              loading={loading}
              isValid={isValid}
              onContinue={handleContinue}
              isKeyboardVisible={isKeyboardVisible}
              otpPhone={otpStepPhone}
              onChangeOtpPhone={() => setOtpStepPhone(null)}
              onVerifyOtpSuccess={(sessionData) => {
                if (sessionData?.token && sessionData?.user) {
                  useAuthStore.getState().setAuth(sessionData.token, sessionData.user);
                }
                useAuthStore.getState().setGuest(false);
                if (canGoBack) {
                  navigation.goBack();
                } else {
                  navigation.replace('MainTabs', { screen: 'HomeTab' });
                }
              }}
            />
          </Animated.View>
        </View>
      </View>
    </TouchableWithoutFeedback>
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
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 50,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  topLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: AuthSplashTheme.skipWhite92,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  deliveryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: AuthSplashTheme.badgeWhite88,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 17,
    gap: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  deliveryBadgeText: {
    fontSize: 13,
    fontFamily: Typography.fontFamily.bold,
    color: AuthSplashTheme.teal,
    includeFontPadding: false,
  },
  skipTouchTarget: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  skipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AuthSplashTheme.skipWhite92,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    gap: 3,
  },
  skipText: {
    fontSize: 13,
    fontFamily: Typography.fontFamily.bold,
    color: AuthSplashTheme.textInk,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  sheetWrapper: {
    flex: 1,
    justifyContent: 'flex-end',
    width: '100%',
  },
  animatedSheetContainer: {
    width: '100%',
  },
});
