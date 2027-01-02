import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { RootStackParamList } from '../../navigation/types';
import { useAuthStore } from '../../state/useAuthStore';
import { useCartStore } from '../../state/useCartStore';
import { useLocationStore } from '../../state/useLocationStore';
import {
  registerVoiceCartNavigator,
  useVoiceAssistantStore,
  type VoiceTurn,
} from '../../state/useVoiceAssistantStore';
import { AppTextColors, AppTypography } from '../../ui/theme/appTypography';
import { subscribeVendorInventory } from '../../services/realtimeInventory';
import { loadContextualVocabulary } from '../../services/voiceCatalogMatcher';
import {
  isRecognitionAvailable,
  isSpeechRecognitionSupported,
  requestSpeechPermissions,
  startSpeechRecognition,
  stopSpeechRecognition,
  useSafeSpeechEvent,
} from '../../services/safeSpeechService';
import { AudioWaveformVisualizer } from './widgets/AudioWaveformVisualizer';
import { DisambiguationStrip } from './widgets/DisambiguationStrip';
import { FeedDealsCarousel } from './widgets/FeedDealsCarousel';
import { FeedFloatingInputBar } from './widgets/FeedFloatingInputBar';
import { NoResultCard } from './widgets/NoResultCard';
import { ShopBasketCard } from './widgets/ShopBasketCard';
import { SingleItemResultCard } from './widgets/SingleItemResultCard';
import { VoiceUserBubble } from './widgets/VoiceUserBubble';

type Props = NativeStackScreenProps<RootStackParamList, 'SmartFeed'>;

const SUGGESTED_CHIPS = [
  'Tamatar 1 kg',
  'Amul Taaza Doodh',
  'Aashirvaad Atta 5kg',
  'Fortune Oil 1L',
  'Aalu 2 kg',
  'Maggi Noodles',
];

export const SmartFeedScreen: React.FC<Props> = ({ navigation, route }) => {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const activeClusterId = useLocationStore((s) => s.currentCluster?.clusterId);
  const userName = user?.fullName ? user.fullName.split(' ')[0] : 'Shopper';

  // Cart state
  const cartItems = useCartStore((s) => s.items);
  const cartVendorId = useCartStore((s) => s.currentVendorId);
  const cartVendorName = useCartStore((s) => s.currentVendorName);
  const cartTotalPaise = useCartStore((s) => s.getTotalPaise());
  const cartInventoryAlerts = useCartStore((s) => s.cartInventoryAlerts);
  const dismissInventoryAlert = useCartStore((s) => s.dismissInventoryAlert);

  // Voice copilot store (non-persisted)
  const assistantStatus = useVoiceAssistantStore((s) => s.status);
  const timeline = useVoiceAssistantStore((s) => s.timeline);
  const partialTranscript = useVoiceAssistantStore((s) => s.partialTranscript);
  const undoToast = useVoiceAssistantStore((s) => s.undoToast);
  const startListeningState = useVoiceAssistantStore((s) => s.startListening);
  const cancelListeningState = useVoiceAssistantStore((s) => s.cancelListening);
  const setPartialTranscript = useVoiceAssistantStore((s) => s.setPartialTranscript);
  const submitTranscript = useVoiceAssistantStore((s) => s.submitTranscript);
  const replaceToken = useVoiceAssistantStore((s) => s.replaceToken);
  const retryTurn = useVoiceAssistantStore((s) => s.retryTurn);
  const selectDisambiguationOption = useVoiceAssistantStore(
    (s) => s.selectDisambiguationOption
  );
  const addResultToCart = useVoiceAssistantStore((s) => s.addResultToCart);
  const addBasketShopToCart = useVoiceAssistantStore((s) => s.addBasketShopToCart);
  const notifyMissingItem = useVoiceAssistantStore((s) => s.notifyMissingItem);
  const undoLast = useVoiceAssistantStore((s) => s.undoLast);
  const resetConversation = useVoiceAssistantStore((s) => s.resetConversation);
  const applyInventoryEvent = useVoiceAssistantStore((s) => s.applyInventoryEvent);

  // Screen phase: 'greeting' -> 'feed'
  const [phase, setPhase] = useState<'greeting' | 'feed'>('greeting');
  const greetingFadeAnim = useRef(new Animated.Value(1)).current;
  const feedFadeAnim = useRef(new Animated.Value(0)).current;

  const [inputText, setInputText] = useState('');
  const [micVolume, setMicVolume] = useState<number | null>(null);
  const isListening = assistantStatus === 'listening';

  const scrollRef = useRef<ScrollView>(null);
  const inputRef = useRef<TextInput | null>(null);
  const hasAutoStartedRef = useRef(false);
  const retriedLocaleRef = useRef(false);
  const handledFinalRef = useRef(false);
  const contextualStringsRef = useRef<string[]>([]);

  useEffect(() => {
    registerVoiceCartNavigator(() => navigation.navigate('Cart'));
    return () => registerVoiceCartNavigator(null);
  }, [navigation]);

  useEffect(() => {
    let active = true;
    loadContextualVocabulary(activeClusterId)
      .then((vocab) => {
        if (active) {
          contextualStringsRef.current = vocab;
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeClusterId]);

  const focusTextFallback = useCallback(() => {
    setTimeout(() => {
      inputRef.current?.focus();
    }, 180);
  }, []);

  const transitionToFeed = useCallback(() => {
    if (phase === 'feed') return;
    Animated.timing(greetingFadeAnim, {
      toValue: 0,
      duration: 320,
      useNativeDriver: true,
    }).start(() => {
      setPhase('feed');
      Animated.timing(feedFadeAnim, {
        toValue: 1,
        duration: 320,
        useNativeDriver: true,
      }).start();
    });
  }, [phase, greetingFadeAnim, feedFadeAnim]);

  // Initial greeting transition
  useEffect(() => {
    const timer = setTimeout(() => {
      transitionToFeed();
      if (route?.params?.autoStartVoice && !hasAutoStartedRef.current) {
        hasAutoStartedRef.current = true;
        void startVoiceRecognition();
      }
    }, 1400);
    return () => clearTimeout(timer);
  }, []);

  // Auto-scroll timeline to newest turn or status update
  const lastTurnStatus = timeline[timeline.length - 1]?.status;
  useEffect(() => {
    if (timeline.length > 0 || isListening) {
      const t = setTimeout(() => {
        scrollRef.current?.scrollToEnd({ animated: true });
      }, 150);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [timeline.length, lastTurnStatus, isListening]);

  // Realtime inventory subscriptions for active cart vendor + visible turn vendors
  const watchedVendorIdsKey = useMemo(() => {
    const ids = new Set<string>();
    if (cartVendorId) ids.add(cartVendorId);
    for (const turn of timeline) {
      const comp = turn.results.singleComparison;
      if (comp) {
        if (comp.winner.item.vendorId) ids.add(comp.winner.item.vendorId);
        for (const c of comp.competitors) {
          if (c.item.vendorId) ids.add(c.item.vendorId);
        }
      }
      if (turn.results.multiBaskets) {
        for (const b of turn.results.multiBaskets) {
          if (b.vendorId) ids.add(b.vendorId);
        }
      }
      if (turn.results.disambiguationOptions) {
        for (const d of turn.results.disambiguationOptions) {
          if (d.item.vendorId) ids.add(d.item.vendorId);
        }
      }
    }
    return Array.from(ids).sort().join(',');
  }, [cartVendorId, timeline]);

  useEffect(() => {
    if (!watchedVendorIdsKey) return undefined;
    const vendorIds = watchedVendorIdsKey.split(',').filter(Boolean);
    const unsubscribers = vendorIds.map((vid) =>
      subscribeVendorInventory(vid, (evt) => {
        applyInventoryEvent(evt.vendorId, evt.action, evt.item as Record<string, unknown>);
      })
    );
    return () => {
      for (const unsub of unsubscribers) {
        unsub();
      }
    };
  }, [watchedVendorIdsKey, applyInventoryEvent]);

  const handleSubmitQuery = useCallback(
    async (
      rawQuery: string,
      source: 'voice' | 'text' | 'chip' = 'text',
      confidence: number = -1
    ) => {
      const trimmed = rawQuery.trim();
      if (!trimmed && source !== 'voice') return;
      Keyboard.dismiss();
      transitionToFeed();
      setInputText('');
      await submitTranscript({ transcript: trimmed || rawQuery, confidence, source });
    },
    [transitionToFeed, submitTranscript]
  );

  // Speech Recognition Event Listeners
  useSafeSpeechEvent('start', () => {
    handledFinalRef.current = false;
    startListeningState();
    setMicVolume(null);
    setPartialTranscript('');
  });

  useSafeSpeechEvent('end', () => {
    cancelListeningState();
    setMicVolume(null);
  });

  useSafeSpeechEvent('volumechange', (event) => {
    if (typeof event?.value === 'number') {
      setMicVolume(event.value);
    }
  });

  useSafeSpeechEvent('result', (event) => {
    const firstResult = event?.results?.[0];
    const transcript = firstResult?.transcript || '';
    const confidence =
      typeof firstResult?.confidence === 'number' ? firstResult.confidence : -1;

    setPartialTranscript(transcript);

    if (event?.isFinal && !handledFinalRef.current) {
      handledFinalRef.current = true;
      stopSpeechRecognition();
      void handleSubmitQuery(transcript, 'voice', confidence);
    }
  });

  useSafeSpeechEvent('nomatch', () => {
    cancelListeningState();
    setMicVolume(null);
    void submitTranscript({ transcript: '', confidence: 0, source: 'voice' });
  });

  useSafeSpeechEvent('error', (event) => {
    const code = event?.error;

    if (code === 'language-not-supported' && !retriedLocaleRef.current) {
      retriedLocaleRef.current = true;
      startSpeechRecognition({
        lang: 'hi-IN',
        interimResults: true,
        continuous: false,
        contextualStrings: contextualStringsRef.current,
      });
      return;
    }

    cancelListeningState();
    setMicVolume(null);

    if (code === 'aborted') return;

    if (code === 'service-not-allowed') {
      Alert.alert(
        'Voice Service Unavailable',
        'Speech recognition service is not enabled on this device. You can type your grocery list below.',
        [{ text: 'Type to Search', onPress: focusTextFallback }]
      );
    } else if (code === 'not-allowed') {
      Alert.alert(
        'Microphone Permission Denied',
        'Please allow microphone permission in Settings to use voice shopping, or type below.',
        [{ text: 'Type to Search', onPress: focusTextFallback }]
      );
    } else if (code === 'network') {
      Alert.alert(
        'Network Error',
        'Please check your internet connection to use voice search, or type below.',
        [{ text: 'Type to Search', onPress: focusTextFallback }]
      );
    }
  });

  const startVoiceRecognition = async () => {
    transitionToFeed();

    if (!isSpeechRecognitionSupported()) {
      Alert.alert(
        'Voice Recognition Unavailable',
        'Live microphone voice search requires an updated build. You can type a product name or tap suggestions below.',
        [{ text: 'Type Instead', onPress: focusTextFallback }]
      );
      return;
    }

    if (!isRecognitionAvailable()) {
      Alert.alert(
        'Voice Service Unavailable',
        'Speech recognition service is not enabled on this device. Please type your items below.',
        [{ text: 'Type Instead', onPress: focusTextFallback }]
      );
      return;
    }

    try {
      const granted = await requestSpeechPermissions();
      if (!granted) {
        Alert.alert(
          'Microphone Permission',
          'Microphone access is needed for voice shopping. Meanwhile you can type below.',
          [{ text: 'Type to Search', onPress: focusTextFallback }]
        );
        cancelListeningState();
        return;
      }

      retriedLocaleRef.current = false;
      handledFinalRef.current = false;
      startListeningState();
      setMicVolume(null);
      setPartialTranscript('');
      const started = startSpeechRecognition({
        lang: 'en-IN',
        interimResults: true,
        continuous: false,
        contextualStrings: contextualStringsRef.current,
      });
      if (!started) {
        cancelListeningState();
      }
    } catch {
      cancelListeningState();
      setMicVolume(null);
    }
  };

  const stopVoiceRecognition = () => {
    stopSpeechRecognition();
    cancelListeningState();
    setMicVolume(null);
  };

  const toggleMic = () => {
    if (isListening) {
      stopVoiceRecognition();
    } else {
      void startVoiceRecognition();
    }
  };

  const handleResetFeed = () => {
    const hasUnsentWork =
      inputText.trim().length > 0 ||
      assistantStatus === 'listening' ||
      assistantStatus === 'processing';

    const performReset = () => {
      setInputText('');
      setMicVolume(null);
      resetConversation();
    };

    if (hasUnsentWork) {
      Alert.alert(
        'Reset Voice Conversation?',
        'Your unsent message or active voice query will be cleared. Your cart items will stay saved.',
        [
          { text: 'Keep Working', style: 'cancel' },
          { text: 'Reset', style: 'destructive', onPress: performReset },
        ]
      );
      return;
    }

    performReset();
  };

  const activeCartAlerts = Object.values(cartInventoryAlerts);
  const displayShopName = cartVendorName || cartItems[0]?.item.vendorName || 'Selected Store';
  const showInitialFeedCards = timeline.length === 0 && !isListening;

  const renderTurn = (turn: VoiceTurn) => {
    return (
      <View key={turn.id}>
        {turn.tokens.length > 0 && (
          <VoiceUserBubble
            turnId={turn.id}
            tokens={turn.tokens}
            highlightWords={turn.status === 'low_confidence'}
            onReplaceToken={(tid, idx, nextWord) => {
              void replaceToken(tid, idx, nextWord);
            }}
          />
        )}

        {turn.status === 'processing' && (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="small" color="#8B5CF6" />
            <Text style={styles.loadingText}>Checking prices across nearby open stores...</Text>
          </View>
        )}

        {turn.status === 'slow_internet' && (
          <View style={styles.statusNoticeCard}>
            <Ionicons name="cloud-offline-outline" size={22} color="#B45309" />
            <Text style={styles.statusNoticeTitle}>Internet Looks Slow</Text>
            <Text style={styles.statusNoticeSubtitle}>
              {turn.errorMessage || 'Could not reach stores within 4 seconds. Your spoken words are saved.'}
            </Text>
            <TouchableOpacity
              style={styles.retryActionBtn}
              onPress={() => void retryTurn(turn.id)}
              activeOpacity={0.8}
            >
              <Ionicons name="refresh" size={14} color="#FFFFFF" />
              <Text style={styles.retryActionText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {(turn.status === 'noise_rejected' || turn.status === 'low_confidence') && (
          <View style={styles.statusNoticeCard}>
            <Ionicons name="mic-outline" size={22} color="#6D28D9" />
            <Text style={styles.statusNoticeTitle}>
              {turn.status === 'low_confidence'
                ? 'Please Confirm Words'
                : "Didn't Catch That"}
            </Text>
            <Text style={styles.statusNoticeSubtitle}>
              {turn.errorMessage || 'Could not catch that clearly. Please tap the mic and speak again.'}
            </Text>
            <TouchableOpacity
              style={styles.retryVoiceBtn}
              onPress={() => void startVoiceRecognition()}
              activeOpacity={0.8}
            >
              <Ionicons name="mic" size={14} color="#6D28D9" />
              <Text style={styles.retryVoiceText}>Speak Again</Text>
            </TouchableOpacity>
          </View>
        )}

        {turn.status === 'command_applied' && turn.results.commandSummary && (
          <View style={styles.commandSummaryPill}>
            <Ionicons name="checkmark-circle-outline" size={16} color="#059669" />
            <Text style={styles.commandSummaryText}>{turn.results.commandSummary}</Text>
          </View>
        )}

        {turn.status === 'disambiguation' && turn.results.disambiguationOptions && (
          <DisambiguationStrip
            title={turn.results.disambiguationTitle}
            options={turn.results.disambiguationOptions}
            realtimeFlags={turn.results.realtimeFlags}
            onSelect={(opt) => selectDisambiguationOption(turn.id, opt)}
          />
        )}

        {turn.status === 'no_result' && (
          <NoResultCard
            turnId={turn.id}
            unmatchedQueries={turn.results.unmatchedQueries || [turn.transcript]}
            alternatives={turn.results.noResultAlternatives}
            notifySent={turn.results.notifySent}
            onSelectAlternative={(alt) =>
              addResultToCart(
                { item: alt, storeName: alt.vendorName || 'Local Store' },
                1
              )
            }
            onNotifyMissing={notifyMissingItem}
          />
        )}

        {turn.status === 'results' && (
          <>
            {turn.results.multiBaskets && turn.results.multiBaskets.length > 0 && (
              <ShopBasketCard
                baskets={turn.results.multiBaskets}
                realtimeFlags={turn.results.realtimeFlags}
                onAddAllShop={(basket) => addBasketShopToCart(basket)}
                onAddLine={(opt, qty, changed) =>
                  addResultToCart(opt, qty, { priceChangedSinceShown: changed })
                }
              />
            )}

            {turn.results.singleComparison && (
              <SingleItemResultCard
                result={turn.results.singleComparison}
                requestedQuantity={turn.results.singleRequestedQuantity || 1}
                realtimeFlags={turn.results.realtimeFlags}
                onItemPress={(item) =>
                  navigation.navigate('ProductDetail', { productId: item.id })
                }
                onAddOption={(opt, qty, changed) =>
                  addResultToCart(opt, qty, { priceChangedSinceShown: changed })
                }
              />
            )}

            {turn.results.unmatchedQueries && turn.results.unmatchedQueries.length > 0 && (
              <NoResultCard
                turnId={turn.id}
                unmatchedQueries={turn.results.unmatchedQueries}
                alternatives={turn.results.noResultAlternatives}
                notifySent={turn.results.notifySent}
                onSelectAlternative={(alt) =>
                  addResultToCart(
                    { item: alt, storeName: alt.vendorName || 'Local Store' },
                    1
                  )
                }
                onNotifyMissing={notifyMissingItem}
              />
            )}
          </>
        )}
      </View>
    );
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Greeting View */}
      {phase === 'greeting' && (
        <Animated.View
          style={[
            styles.greetingContainer,
            {
              paddingTop: Math.max(insets.top, 24) + 120,
              opacity: greetingFadeAnim,
            },
          ]}
        >
          <TouchableOpacity
            style={styles.greetingTouchArea}
            activeOpacity={1}
            onPress={transitionToFeed}
          >
            <Text style={styles.greetingTitle}>Hi {userName}!</Text>
            <Text style={styles.greetingSubtitle}>What are you looking for today?</Text>
            <View style={styles.greetingHintRow}>
              <Ionicons name="sparkles" size={15} color="#8B5CF6" />
              <Text style={styles.greetingHintText}>
                DusMint AI finds the lowest price across local stores
              </Text>
            </View>
          </TouchableOpacity>
        </Animated.View>
      )}

      {/* Your Feed Copilot View */}
      {phase === 'feed' && (
        <Animated.View style={[styles.feedContainer, { opacity: feedFadeAnim }]}>
          <View
            style={[
              styles.topBar,
              { paddingTop: Math.max(insets.top, 14) + 6 },
            ]}
          >
            <TouchableOpacity
              style={styles.topBarCircleBtn}
              onPress={() => navigation.goBack()}
              activeOpacity={0.7}
            >
              <Ionicons name="home-outline" size={20} color="#1F2937" />
            </TouchableOpacity>

            <Text style={styles.topBarTitle}>Your Feed</Text>

            <TouchableOpacity
              style={styles.topBarCircleBtn}
              onPress={handleResetFeed}
              activeOpacity={0.7}
            >
              <Ionicons name="refresh-outline" size={20} color="#1F2937" />
            </TouchableOpacity>
          </View>

          {/* Persistent Active Cart Shop Strip */}
          {cartItems.length > 0 && (
            <View style={styles.cartShopBanner}>
              <View style={styles.cartShopLeft}>
                <Ionicons name="storefront-outline" size={14} color="#059669" />
                <Text style={styles.cartShopText} numberOfLines={1}>
                  Ordering from {displayShopName}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => navigation.navigate('Cart')}
                activeOpacity={0.8}
              >
                <Text style={styles.cartShopAction}>
                  Cart ({cartItems.reduce((s, c) => s + c.quantity, 0)}) • ₹{Math.round(cartTotalPaise / 100)}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Realtime Cart Item Stock / Price Alerts (Option A + B) */}
          {activeCartAlerts.length > 0 && (
            <View style={styles.cartLiveAlertBar}>
              <Ionicons name="alert-circle-outline" size={16} color="#B45309" />
              <Text style={styles.cartLiveAlertText} numberOfLines={2}>
                {activeCartAlerts[0].message}
              </Text>
              <TouchableOpacity onPress={() => dismissInventoryAlert(activeCartAlerts[0].itemId)}>
                <Ionicons name="close" size={16} color="#92400E" />
              </TouchableOpacity>
            </View>
          )}

          <ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Initial Fresh Feed State */}
            {showInitialFeedCards && (
              <>
                <FeedDealsCarousel
                  onExploreMore={() =>
                    navigation.navigate('MainTabs', { screen: 'CategoriesTab' })
                  }
                  onProductPress={(prod) =>
                    navigation.navigate('ProductDetail', { productId: prod.id })
                  }
                />

                <View style={styles.promptAnchorCard}>
                  <View style={styles.sparkleIconBox}>
                    <Ionicons name="sparkles" size={20} color="#8B5CF6" />
                  </View>
                  <View style={styles.promptTextContainer}>
                    <Text style={styles.promptHeading}>Too many options?</Text>
                    <Text style={styles.promptSubheading}>
                      Let DusMint find the lowest price
                    </Text>
                  </View>
                </View>

                <View style={styles.chipsSection}>
                  <Text style={styles.chipsSectionLabel}>TRY ASKING BY VOICE OR TAP</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipsRow}
                  >
                    {SUGGESTED_CHIPS.map((chip, index) => (
                      <TouchableOpacity
                        key={`chip-${index}`}
                        style={styles.suggestionChip}
                        onPress={() => void handleSubmitQuery(chip, 'chip')}
                        activeOpacity={0.75}
                      >
                        <Ionicons name="search" size={12} color="#8B5CF6" />
                        <Text style={styles.chipText}>{chip}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              </>
            )}

            {/* Multi-turn Conversation Timeline */}
            {timeline.map(renderTurn)}

            {/* Live Partial Transcript Pill & Volume-Driven Waveform */}
            {isListening && (
              <View style={styles.waveformCard}>
                <AudioWaveformVisualizer isListening={isListening} volumeLevel={micVolume} />
                <View style={styles.partialPill}>
                  <Text style={styles.liveTranscriptText}>
                    {partialTranscript
                      ? `"${partialTranscript}"`
                      : 'Listening... Try saying "1 kg Tomato"'}
                  </Text>
                </View>
              </View>
            )}

            {/* View Cart CTA in Timeline after adding items */}
            {timeline.length > 0 && cartItems.length > 0 && (() => {
              const totalCount = cartItems.reduce((sum, ci) => sum + ci.quantity, 0);
              return (
                <TouchableOpacity
                  style={styles.viewCartTimelineBtn}
                  onPress={() => navigation.navigate('Cart')}
                  activeOpacity={0.85}
                >
                  <View style={styles.viewCartLeft}>
                    <Ionicons name="cart" size={18} color="#FFFFFF" />
                    <Text style={styles.viewCartText}>
                      View Cart ({totalCount} {totalCount === 1 ? 'item' : 'items'}) • ₹
                      {Math.round(cartTotalPaise / 100)}
                    </Text>
                  </View>
                  <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                </TouchableOpacity>
              );
            })()}

            <View style={{ height: 110 }} />
          </ScrollView>

          {/* Non-blocking 5s Undo Toast */}
          {undoToast?.visible && (
            <View style={[styles.undoToast, { bottom: Math.max(insets.bottom, 12) + 96 }]}>
              <Text style={styles.undoToastText} numberOfLines={1}>
                {undoToast.message}
              </Text>
              {undoToast.canUndo && (
                <TouchableOpacity
                  onPress={() => undoLast()}
                  style={styles.undoToastBtn}
                  activeOpacity={0.8}
                >
                  <Text style={styles.undoToastAction}>UNDO</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Floating Input Bar */}
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <FeedFloatingInputBar
              inputRef={inputRef}
              value={inputText}
              onChangeText={setInputText}
              onSubmitText={() => void handleSubmitQuery(inputText, 'text')}
              onMicPress={toggleMic}
              isListening={isListening}
              onCartPress={() => navigation.navigate('Cart')}
              onNewPress={handleResetFeed}
            />
          </KeyboardAvoidingView>
        </Animated.View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  greetingContainer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'flex-start',
    zIndex: 10,
  },
  greetingTouchArea: {
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  greetingTitle: {
    ...AppTypography.screenTitle,
    fontSize: 26,
    color: AppTextColors.primary,
    textAlign: 'center',
  },
  greetingSubtitle: {
    ...AppTypography.bodyText,
    fontSize: 18,
    color: AppTextColors.secondary,
    textAlign: 'center',
    marginTop: 8,
  },
  greetingHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F3FF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    marginTop: 24,
    gap: 8,
    borderWidth: 1,
    borderColor: '#DDD6FE',
  },
  greetingHintText: {
    ...AppTypography.badgeText,
    fontSize: 11.5,
    color: '#6D28D9',
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  feedContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  topBarCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  topBarTitle: {
    ...AppTypography.screenTitle,
    fontSize: 17,
    color: AppTextColors.primary,
  },
  cartShopBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ECFDF5',
    borderBottomWidth: 1,
    borderBottomColor: '#A7F3D0',
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 10,
  },
  cartShopLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  cartShopText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: '#065F46',
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  cartShopAction: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 12,
    color: '#059669',
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  cartLiveAlertBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFBEB',
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
    paddingHorizontal: 16,
    paddingVertical: 7,
    gap: 8,
  },
  cartLiveAlertText: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#92400E',
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  scrollContent: {
    paddingBottom: 24,
  },
  promptAnchorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 18,
    marginBottom: 8,
    backgroundColor: '#FAF5FF',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E9D5FF',
    gap: 12,
  },
  sparkleIconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EDE9FE',
    justifyContent: 'center',
    alignItems: 'center',
  },
  promptTextContainer: {
    flex: 1,
  },
  promptHeading: {
    ...AppTypography.cardTitle,
    fontSize: 15,
    color: AppTextColors.primary,
  },
  promptSubheading: {
    ...AppTypography.cardMeta,
    fontSize: 12.5,
    color: '#7C3AED',
    marginTop: 2,
    fontFamily: 'PlusJakartaSans-Medium',
  },
  chipsSection: {
    marginTop: 12,
    paddingHorizontal: 16,
  },
  chipsSectionLabel: {
    ...AppTypography.sectionLabel,
    fontSize: 10,
    color: '#9CA3AF',
    marginBottom: 8,
  },
  chipsRow: {
    gap: 8,
    paddingRight: 16,
  },
  suggestionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    gap: 6,
  },
  chipText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#374151',
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  waveformCard: {
    marginHorizontal: 16,
    marginTop: 14,
    backgroundColor: '#F5F3FF',
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#C4B5FD',
  },
  partialPill: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#DDD6FE',
  },
  liveTranscriptText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: '#6D28D9',
    textAlign: 'center',
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  loadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 14,
    gap: 8,
  },
  loadingText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: '#6B7280',
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  statusNoticeCard: {
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 10,
    padding: 14,
    backgroundColor: '#F9FAFB',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  statusNoticeTitle: {
    ...AppTypography.cardTitle,
    fontSize: 14.5,
    color: AppTextColors.primary,
    marginTop: 6,
  },
  statusNoticeSubtitle: {
    ...AppTypography.cardMeta,
    fontSize: 12,
    color: AppTextColors.secondary,
    textAlign: 'center',
    marginTop: 3,
  },
  retryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    backgroundColor: '#7C3AED',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
  },
  retryActionText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: '#FFFFFF',
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  retryVoiceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    backgroundColor: '#FAF5FF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
  },
  retryVoiceText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: '#6D28D9',
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  commandSummaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginHorizontal: 16,
    marginTop: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 7,
  },
  commandSummaryText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: '#065F46',
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  viewCartTimelineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 16,
    marginTop: 16,
    backgroundColor: '#059669',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 13,
    elevation: 2,
  },
  viewCartLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  viewCartText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 14,
    color: '#FFFFFF',
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  undoToast: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 92,
    backgroundColor: '#111827',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 6,
  },
  undoToastText: {
    flex: 1,
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: '#FFFFFF',
    marginRight: 12,
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  undoToastBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  undoToastAction: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13,
    color: '#34D399',
    letterSpacing: 0.4,
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
});
