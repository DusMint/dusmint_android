import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TextInput,
  Platform,
  TouchableWithoutFeedback,
  TouchableOpacity,
  Keyboard,
  ScrollView,
  ActivityIndicator,
  Animated,
  BackHandler,
  Linking,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/types';
import { dusmintApi } from '@dusmint/api-client';
import { useAuthStore } from '../../state/useAuthStore';
import { LEGAL_LINKS, SPLASH_WORDMARK_LOGO } from '../../config/splashVideo';

type Props = NativeStackScreenProps<RootStackParamList, 'UserOnboarding'>;

export const UserOnboardingScreen: React.FC<Props> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const currentUser = useAuthStore((s) => s.user);
  const updateUser = useAuthStore((s) => s.updateUser);

  const [name, setName] = useState(
    currentUser?.fullName &&
      !currentUser.fullName.toLowerCase().includes('dusmint')
      ? currentUser.fullName
      : ''
  );
  const [email, setEmail] = useState(
    currentUser?.email && !currentUser.email.toLowerCase().includes('@dusmint.com')
      ? currentUser.email
      : ''
  );

  const [nameError, setNameError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [loading, setLoading] = useState(false);

  // Measure idle vs post-keyboard height so the CTA floats right above the keyboard
  // regardless of whether Android adjustResize shrinks the viewport or edge-to-edge overlaps.
  const [containerHeight, setContainerHeight] = useState(windowHeight);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [keyboardAnimDuration, setKeyboardAnimDuration] = useState(180);
  const idleContainerHeightRef = useRef(windowHeight);
  const keyboardOffsetAnim = useRef(new Animated.Value(0)).current;
  const scrollViewRef = useRef<ScrollView>(null);
  const emailInputRef = useRef<TextInput>(null);
  const focusedFieldRef = useRef<'name' | 'email' | null>(null);

  useEffect(() => {
    if (
      !isKeyboardVisible &&
      containerHeight > 0 &&
      containerHeight >= idleContainerHeightRef.current - 60
    ) {
      idleContainerHeightRef.current = containerHeight;
    }
  }, [containerHeight, isKeyboardVisible]);

  const handleContainerLayout = useCallback((e: LayoutChangeEvent) => {
    setContainerHeight(e.nativeEvent.layout.height);
  }, []);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      setIsKeyboardVisible(true);
      setKeyboardHeight(e.endCoordinates.height);
      setKeyboardAnimDuration(Platform.OS === 'ios' ? e.duration || 250 : 180);
    });

    const hideSub = Keyboard.addListener(hideEvent, (e) => {
      setIsKeyboardVisible(false);
      setKeyboardHeight(0);
      setKeyboardAnimDuration(Platform.OS === 'ios' ? e.duration || 200 : 160);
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
      duration: keyboardAnimDuration,
      useNativeDriver: false,
    }).start();

    if (isKeyboardVisible && focusedFieldRef.current === 'email') {
      const timer = setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [
    containerHeight,
    isKeyboardVisible,
    keyboardHeight,
    keyboardAnimDuration,
    keyboardOffsetAnim,
  ]);

  const handleContinue = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError('Please enter your name to continue');
      return;
    }

    const trimmedEmail = email.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setEmailError('Please enter a valid email address or leave it blank');
      return;
    }

    Keyboard.dismiss();
    setLoading(true);
    setNameError('');
    setEmailError('');

    try {
      // 1. Update user profile on backend
      await dusmintApi.updateProfile({
        fullName: trimmedName,
        email: trimmedEmail || undefined,
      });

      // 2. Update local Zustand state
      updateUser({
        fullName: trimmedName,
        email: trimmedEmail || undefined,
      });

      setLoading(false);
      // 3. Seamlessly transition to dashboard (purging auth stack)
      navigation.reset({
        index: 0,
        routes: [{ name: 'MainTabs', params: { screen: 'HomeTab' } }],
      });
    } catch (err: any) {
      setLoading(false);
      const serverMsg =
        err?.response?.data?.message ||
        err?.message ||
        'Could not save your profile right now. Please check your connection and try again.';
      setNameError(serverMsg);
    }
  };

  const handleExitToHome = () => {
    navigation.reset({
      index: 0,
      routes: [{ name: 'MainTabs', params: { screen: 'HomeTab' } }],
    });
  };

  // Prevent going back to Login while authenticated
  useEffect(() => {
    const onBackPress = () => {
      handleExitToHome();
      return true;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, []);

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={styles.safeArea}
      onLayout={handleContainerLayout}
    >
      <StatusBar style="dark" />
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <View style={styles.screenContainer}>
          <ScrollView
            ref={scrollViewRef}
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Top Navigation Row: Back arrow takes authenticated user into dashboard */}
            <View style={styles.headerRow}>
              <TouchableOpacity
                style={styles.backButton}
                onPress={handleExitToHome}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Skip to Dashboard"
              >
                <Ionicons name="arrow-back" size={24} color="#000000" />
              </TouchableOpacity>
            </View>

            {/* Title: Clean greeting paired with the DusMint worded logo */}
            <View style={styles.titleSection}>
              <Text style={styles.mainTitle}>Welcome to</Text>
              <Image
                source={SPLASH_WORDMARK_LOGO}
                style={styles.wordmarkLogo}
                resizeMode="contain"
                accessibilityLabel="DusMint"
              />
            </View>

              {/* Form Section */}
              <View style={styles.formContainer}>
                {/* Field 1: Name */}
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>What should we call you?</Text>

                  <View
                    style={[
                      styles.inputBox,
                      Boolean(nameError) && styles.inputBoxError,
                    ]}
                  >
                    <Ionicons
                      name="person-outline"
                      size={20}
                      color="#000000"
                      style={styles.inputIcon}
                    />
                    <TextInput
                      style={styles.textInput}
                      value={name}
                      onChangeText={(val) => {
                        setName(val);
                        if (nameError) setNameError('');
                      }}
                      onFocus={() => {
                        focusedFieldRef.current = 'name';
                        scrollViewRef.current?.scrollTo({ y: 0, animated: true });
                      }}
                      onSubmitEditing={() => emailInputRef.current?.focus()}
                      blurOnSubmit={false}
                      placeholder="Enter your name"
                      placeholderTextColor="#888888"
                      autoCapitalize="words"
                      autoCorrect={false}
                      returnKeyType="next"
                    />
                    {name.length > 0 && (
                      <TouchableOpacity
                        onPress={() => setName('')}
                        style={styles.clearBtn}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Ionicons name="close-circle" size={18} color="#000000" />
                      </TouchableOpacity>
                    )}
                  </View>
                  {Boolean(nameError) && <Text style={styles.errorText}>{nameError}</Text>}
                </View>

                {/* Field 2: Email (Optional) */}
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Email (Optional)</Text>

                  <View
                    style={[
                      styles.inputBox,
                      Boolean(emailError) && styles.inputBoxError,
                    ]}
                  >
                    <Ionicons
                      name="mail-outline"
                      size={20}
                      color="#000000"
                      style={styles.inputIcon}
                    />
                    <TextInput
                      ref={emailInputRef}
                      style={styles.textInput}
                      value={email}
                      onChangeText={(val) => {
                        setEmail(val);
                        if (emailError) setEmailError('');
                      }}
                      onFocus={() => {
                        focusedFieldRef.current = 'email';
                        setTimeout(() => {
                          scrollViewRef.current?.scrollToEnd({ animated: true });
                        }, 120);
                      }}
                      placeholder="name@example.com (optional)"
                      placeholderTextColor="#888888"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      returnKeyType="done"
                      onSubmitEditing={handleContinue}
                    />
                    {email.length > 0 && (
                      <TouchableOpacity
                        onPress={() => setEmail('')}
                        style={styles.clearBtn}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Ionicons name="close-circle" size={18} color="#000000" />
                      </TouchableOpacity>
                    )}
                  </View>
                  {Boolean(emailError) && <Text style={styles.errorText}>{emailError}</Text>}
                </View>

                {/* Terms, Privacy Policy & WhatsApp Updates Line */}
                <Text style={styles.disclaimerText}>
                  By continuing, I agree to the{' '}
                  <Text
                    style={styles.linkText}
                    onPress={() => Linking.openURL(LEGAL_LINKS.termsOfService).catch(() => {})}
                  >
                    Terms &amp; Conditions
                  </Text>
                  ,{' '}
                  <Text
                    style={styles.linkText}
                    onPress={() => Linking.openURL(LEGAL_LINKS.privacyPolicy).catch(() => {})}
                  >
                    Privacy Policy
                  </Text>
                  , and receiving updates &amp; recommendations.
                </Text>
              </View>
            </ScrollView>

            {/* Bottom Pinned CTA Button - Always floats safely above keyboard */}
            <Animated.View
              style={[
                styles.bottomBar,
                {
                  paddingBottom: isKeyboardVisible
                    ? 12
                    : Math.max(insets.bottom, Platform.OS === 'android' ? 16 : 20),
                  marginBottom: keyboardOffsetAnim,
                },
              ]}
            >
              <TouchableOpacity
                style={[
                  styles.continueButton,
                  (!name.trim() || loading) && styles.continueButtonDisabled,
                ]}
                onPress={handleContinue}
                disabled={!name.trim() || loading}
                activeOpacity={0.85}
              >
                {loading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.continueButtonText}>Continue to Dashboard</Text>
                )}
              </TouchableOpacity>
            </Animated.View>
          </View>
        </TouchableWithoutFeedback>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  screenContainer: {
    flex: 1,
    justifyContent: 'space-between',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 24,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleSection: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    flexWrap: 'wrap',
    columnGap: 5,
    rowGap: 4,
    marginBottom: 24,
  },
  mainTitle: {
    fontSize: 25,
    lineHeight: 30,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#000000',
    letterSpacing: -0.5,
  },
  wordmarkLogo: {
    width: 112,
    height: 38,
    marginBottom: 2,
  },
  formContainer: {
    gap: 20,
  },
  inputGroup: {
    width: '100%',
  },
  inputLabel: {
    fontSize: 15,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#000000',
    marginBottom: 8,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#000000',
    borderRadius: 12,
    height: 52,
    paddingHorizontal: 14,
  },
  inputBoxError: {
    borderColor: '#DC2626',
  },
  inputIcon: {
    marginRight: 10,
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    color: '#000000',
    fontFamily: 'PlusJakartaSans-Medium',
    paddingVertical: 0,
  },
  clearBtn: {
    padding: 4,
  },
  errorText: {
    fontSize: 12,
    color: '#DC2626',
    marginTop: 6,
    marginLeft: 2,
    fontFamily: 'PlusJakartaSans-Medium',
  },
  disclaimerText: {
    fontSize: 12.5,
    color: '#4B5563',
    lineHeight: 18,
    marginTop: 4,
  },
  linkText: {
    color: '#000000',
    fontFamily: 'PlusJakartaSans-Medium',
    textDecorationLine: 'underline',
  },
  bottomBar: {
    paddingHorizontal: 22,
    paddingTop: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  continueButton: {
    height: 52,
    borderRadius: 12,
    backgroundColor: '#047A36',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#22C55E',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  continueButtonDisabled: {
    backgroundColor: 'rgba(34, 197, 94, 0.45)',
    shadowOpacity: 0,
    elevation: 0,
  },
  continueButtonText: {
    fontSize: 15,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#FFFFFF',
    letterSpacing: 0.3,
  },
});
