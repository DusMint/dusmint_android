import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  TouchableWithoutFeedback,
  Keyboard,
  Platform,
  Animated,
  ScrollView,
  useWindowDimensions,
  Dimensions,
  type LayoutChangeEvent,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { translateWithFallback } from '../../i18n';
import { AuthSplashTheme, Typography } from '@dusmint/ui';
import { RootStackParamList } from '../../navigation/types';
import { LoopingVideoBackground } from '../../components/LoopingVideoBackground';
import {
  SPLASH_POSTER_SOURCE,
  SPLASH_VIDEO_FALLBACK_SOURCE,
  SPLASH_VIDEO_SOURCE,
  SPLASH_WORDMARK_LOGO,
} from '../../config/splashVideo';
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

  // Lock background video dimensions so keyboard open/close never resizes, jumps, or restarts playback.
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

  const {
    phone,
    error,
    loading,
    isValid,
    handlePhoneChange,
    handleBlur,
    handleContinue,
  } = useLoginController((validPhone) => {
    navigation.navigate('Otp', { phone: validPhone });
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
    setContainerHeight(e.nativeEvent.layout.height);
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
      ? Math.max(0, keyboardHeight - osShrunkHeight) +
        (Platform.OS === 'android' && osShrunkHeight < 40 ? 6 : 0)
      : 0;

    Animated.timing(keyboardOffsetAnim, {
      toValue: neededShift,
      duration: isKeyboardVisible ? 200 : 160,
      useNativeDriver: true,
    }).start();
  }, [containerHeight, isKeyboardVisible, keyboardHeight, keyboardOffsetAnim]);

  const topPadding = insets.top + (Platform.OS === 'android' ? 12 : 8);

  const { headlineFontSize, headlineLineHeight, headlineTopSpacing } = useMemo(() => {
    const isNarrow = windowWidth <= 340;
    const isShort = windowHeight < 660;
    const baseSize = isNarrow ? 24 : windowWidth <= 370 ? 28 : 30;
    const finalSize = isShort ? Math.min(baseSize, 26) : baseSize;
    return {
      headlineFontSize: finalSize,
      headlineLineHeight: Math.round(finalSize * 1.16),
      headlineTopSpacing: isShort ? topPadding + 52 : Math.max(118, topPadding + 62),
    };
  }, [windowWidth, windowHeight, topPadding]);

  const heroFresh = translateWithFallback('auth.hero_line1_fresh', 'Fresh');
  const heroRest = translateWithFallback('auth.hero_line1_rest', ' has an address,');
  const heroPrefix = translateWithFallback('auth.hero_line2_prefix', "it's ");
  const heroYours = translateWithFallback('auth.hero_line2_yours', 'yours');
  const heroA11y = translateWithFallback(
    'auth.hero_headline_a11y',
    "Fresh has an address, it's yours"
  );
  const heroSubline = translateWithFallback(
    'auth.hero_subline',
    'Veggies, dairy, meat, medicines and more, from shops you know.'
  );

  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
      <View style={styles.container} onLayout={onLayout}>
        <StatusBar style="light" translucent />

        {/* 1. Fixed full-bleed looping website video + instant first-frame poster */}
        <View
          style={[
            styles.lockedBackground,
            {
              width: lockedBgSize.width,
              height: lockedBgSize.height,
            },
          ]}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          pointerEvents="none"
        >
          <LoopingVideoBackground
            videoSource={SPLASH_VIDEO_SOURCE}
            fallbackVideoSource={SPLASH_VIDEO_FALLBACK_SOURCE}
            posterSource={SPLASH_POSTER_SOURCE}
            style={StyleSheet.absoluteFill}
          />

          {/* 1b. Light readability scrim gradient (0.34 -> 0.06 @36% -> 0 @62% -> 0.30 @100%) */}
          <Svg
            width="100%"
            height="100%"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            style={StyleSheet.absoluteFill}
          >
            <Defs>
              <LinearGradient id="heroScrim" x1="0%" y1="0%" x2="0%" y2="100%">
                <Stop offset="0%" stopColor="#000000" stopOpacity="0.34" />
                <Stop offset="36%" stopColor="#000000" stopOpacity="0.06" />
                <Stop offset="62%" stopColor="#000000" stopOpacity="0" />
                <Stop offset="100%" stopColor="#000000" stopOpacity="0.30" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100" height="100" fill="url(#heroScrim)" />
          </Svg>
        </View>

        {/* 2. Top-left Logo Pill (#F2F2EF, 40px) + Top-right Skip Pill (44px hit target) */}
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

            <View
              style={styles.logoPill}
              accessible
              accessibilityRole="image"
              accessibilityLabel="Dusmint"
            >
              <Image
                source={SPLASH_WORDMARK_LOGO}
                style={styles.logoImage}
                resizeMode="contain"
              />
            </View>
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

        {/* 3. Foreground content: Scrollable Headline/Subline over Video + Floating Bottom Login Card */}
        <View style={styles.foregroundColumn} pointerEvents="box-none">
          <ScrollView
            style={styles.heroScroll}
            contentContainerStyle={[
              styles.heroContent,
              { paddingTop: isKeyboardVisible ? topPadding + 48 : headlineTopSpacing },
            ]}
            bounces={false}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View
              style={styles.headlineGroup}
              accessible
              accessibilityRole="header"
              accessibilityLabel={heroA11y}
            >
              <Text
                style={[
                  styles.headlineLine,
                  {
                    fontSize: headlineFontSize,
                    lineHeight: headlineLineHeight,
                  },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
                importantForAccessibility="no"
              >
                <Text style={styles.headlineFresh}>{heroFresh}</Text>
                {heroRest}
              </Text>

              <View style={styles.headlineLine2Row} importantForAccessibility="no-hide-descendants">
                <Text
                  style={[
                    styles.headlineLine,
                    {
                      fontSize: headlineFontSize,
                      lineHeight: headlineLineHeight,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {heroPrefix}
                </Text>
                <View style={styles.yoursWrapper}>
                  <Text
                    style={[
                      styles.headlineYoursItalic,
                      {
                        fontSize: headlineFontSize,
                        lineHeight: headlineLineHeight,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {heroYours}
                  </Text>
                  <View style={styles.yoursUnderline} />
                </View>
              </View>
            </View>

            <Text style={styles.subline}>{heroSubline}</Text>
          </ScrollView>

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
    backgroundColor: AuthSplashTheme.skipBg,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 6,
    elevation: 4,
  },
  logoPill: {
    height: 40,
    borderRadius: 20,
    backgroundColor: AuthSplashTheme.logoPillBg,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 6,
    elevation: 3,
  },
  logoImage: {
    width: 102,
    height: 26,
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
    backgroundColor: AuthSplashTheme.skipBg,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 6,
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
  foregroundColumn: {
    flex: 1,
    justifyContent: 'space-between',
  },
  heroScroll: {
    flex: 1,
  },
  heroContent: {
    paddingHorizontal: 20,
    paddingBottom: 16,
    alignItems: 'center',
  },
  headlineGroup: {
    width: '100%',
    alignItems: 'center',
  },
  headlineLine: {
    fontFamily: 'SplashPoppins_800ExtraBold',
    color: '#FFFFFF',
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.45)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 14,
    includeFontPadding: false,
  },
  headlineFresh: {
    color: AuthSplashTheme.headlineGreen,
  },
  headlineLine2Row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'center',
    marginTop: 2,
  },
  yoursWrapper: {
    alignItems: 'center',
  },
  headlineYoursItalic: {
    fontFamily: 'SplashPoppins_800ExtraBoldItalic',
    color: '#FFFFFF',
    textShadowColor: 'rgba(0, 0, 0, 0.45)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 14,
    includeFontPadding: false,
  },
  yoursUnderline: {
    width: '100%',
    height: 3,
    backgroundColor: AuthSplashTheme.headlineGreen,
    borderRadius: 2,
    marginTop: 1,
  },
  subline: {
    marginTop: 14,
    maxWidth: 300,
    fontSize: 15,
    lineHeight: 21,
    fontFamily: Typography.fontFamily.medium,
    color: 'rgba(255, 255, 255, 0.92)',
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 10,
  },
  animatedSheetContainer: {
    width: '100%',
  },
});
