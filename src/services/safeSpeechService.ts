import { useEffect } from 'react';
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

// Safely load the native module without throwing if not yet compiled in the APK
export const NativeSpeechModule = requireOptionalNativeModule('ExpoSpeechRecognition') as any;

/**
 * Returns true if the native speech recognition module is compiled and available in the running binary.
 */
export const isSpeechRecognitionSupported = (): boolean => {
  return NativeSpeechModule != null && typeof NativeSpeechModule.start === 'function';
};

/**
 * Returns true if the OS reports an available speech recognition service on this device.
 */
export const isRecognitionAvailable = (): boolean => {
  if (!NativeSpeechModule) return false;
  if (typeof NativeSpeechModule.isRecognitionAvailable === 'function') {
    try {
      return !!NativeSpeechModule.isRecognitionAvailable();
    } catch {
      return false;
    }
  }
  return true;
};

/**
 * Request audio recording & speech recognition permissions safely
 */
export async function requestSpeechPermissions(): Promise<boolean> {
  if (!NativeSpeechModule || typeof NativeSpeechModule.requestPermissionsAsync !== 'function') {
    return false;
  }
  try {
    const res = await NativeSpeechModule.requestPermissionsAsync();
    return !!res?.granted;
  } catch (e) {
    console.warn('SafeSpeech: Permission request failed:', e);
    return false;
  }
}

export interface StartSpeechOptions {
  lang?: string;
  interimResults?: boolean;
  continuous?: boolean;
  contextualStrings?: string[];
  volumeChangeEventOptions?: {
    enabled?: boolean;
    intervalMillis?: number;
  };
}

const MAX_CONTEXTUAL_STRINGS = 40;

/**
 * Filters and caps contextualStrings, safely omitting them on Android < API 33 (Android 13)
 * where EXTRA_BIASING_STRINGS is not supported.
 */
export function sanitizeContextualStrings(strings?: string[]): string[] | undefined {
  if (!Array.isArray(strings) || strings.length === 0) {
    return undefined;
  }
  if (Platform.OS === 'android' && Number(Platform.Version) < 33) {
    return undefined;
  }

  const seen = new Set<string>();
  const clean: string[] = [];

  for (const item of strings) {
    const trimmed = typeof item === 'string' ? item.trim() : '';
    if (trimmed.length < 2) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(trimmed);
    if (clean.length >= MAX_CONTEXTUAL_STRINGS) break;
  }

  return clean.length > 0 ? clean : undefined;
}

/**
 * Start listening via native Android/iOS speech engine
 */
export function startSpeechRecognition(options?: StartSpeechOptions) {
  if (!NativeSpeechModule || typeof NativeSpeechModule.start !== 'function') {
    return false;
  }
  try {
    const contextualStrings = sanitizeContextualStrings(options?.contextualStrings);
    NativeSpeechModule.start({
      lang: options?.lang || 'hi-IN',
      interimResults: options?.interimResults ?? true,
      continuous: options?.continuous ?? false,
      ...(contextualStrings ? { contextualStrings } : {}),
      volumeChangeEventOptions: options?.volumeChangeEventOptions ?? {
        enabled: true,
        intervalMillis: 80,
      },
    });
    return true;
  } catch (e) {
    console.warn('SafeSpeech: Start failed:', e);
    return false;
  }
}

/**
 * Stop listening gracefully
 */
export function stopSpeechRecognition() {
  if (!NativeSpeechModule || typeof NativeSpeechModule.stop !== 'function') {
    return;
  }
  try {
    NativeSpeechModule.stop();
  } catch (e) {
    console.warn('SafeSpeech: Stop failed:', e);
  }
}

/**
 * Abort active recognition
 */
export function abortSpeechRecognition() {
  if (!NativeSpeechModule || typeof NativeSpeechModule.abort !== 'function') {
    return;
  }
  try {
    NativeSpeechModule.abort();
  } catch (e) {
    console.warn('SafeSpeech: Abort failed:', e);
  }
}

/**
 * Safe hook to subscribe to speech events without crashing if module is missing
 */
export function useSafeSpeechEvent(
  eventName: 'start' | 'end' | 'result' | 'error' | 'nomatch' | 'volumechange',
  callback: (event: any) => void
) {
  useEffect(() => {
    if (!NativeSpeechModule || typeof NativeSpeechModule.addListener !== 'function') {
      return;
    }

    try {
      const subscription = NativeSpeechModule.addListener(eventName, callback);
      return () => {
        try {
          if (subscription && typeof subscription.remove === 'function') {
            subscription.remove();
          }
        } catch {
          // Ignore unmount cleanup errors
        }
      };
    } catch (e) {
      console.warn(`SafeSpeech: Failed to subscribe to ${eventName}:`, e);
    }
  }, [eventName, callback]);
}
