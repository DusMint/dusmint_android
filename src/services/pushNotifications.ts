import { NativeModules, PermissionsAndroid, Platform } from 'react-native';
import { dusmintApi } from '../api-client/client';

const GENERAL_CHANNEL_ID = 'riksho_general';

function getFirebaseMessagingModule(): {
  mod: any;
  instance: any;
} | null {
  try {
    if (!NativeModules?.RNFBAppModule || !NativeModules?.RNFBMessagingModule) {
      return null;
    }
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require('@react-native-firebase/messaging');
    if (typeof mod?.getMessaging === 'function') {
      const instance = mod.getMessaging();
      return { mod, instance };
    }
    const legacyFn = mod?.default || mod;
    if (typeof legacyFn === 'function') {
      return { mod: null, instance: legacyFn() };
    }
    return null;
  } catch {
    return null;
  }
}

function getExpoNotifications(): any | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('expo-notifications');
  } catch {
    return null;
  }
}

let handlerConfigured = false;
export function configureCustomerNotificationBehavior() {
  if (handlerConfigured) return;
  handlerConfigured = true;
  const Notifications = getExpoNotifications();
  if (!Notifications?.setNotificationHandler) return;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  } catch {}
}

export async function ensureCustomerNotificationChannels() {
  if (Platform.OS !== 'android') return;
  const Notifications = getExpoNotifications();
  if (!Notifications?.setNotificationChannelAsync) return;
  try {
    await Notifications.setNotificationChannelAsync(GENERAL_CHANNEL_ID, {
      name: 'Dusmint Order & Promo Updates',
      importance: Notifications.AndroidImportance?.HIGH ?? 4,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#047A36',
      sound: 'default',
    });
  } catch {}
}

let backgroundRegistered = false;
export function registerCustomerBackgroundMessageHandler() {
  if (backgroundRegistered) return;
  backgroundRegistered = true;
  const fb = getFirebaseMessagingModule();
  if (!fb) return;
  try {
    const handler = async (_remoteMessage: any) => {
      // System notification block renders in tray automatically using riksho_general
    };
    if (fb.mod?.setBackgroundMessageHandler) {
      fb.mod.setBackgroundMessageHandler(fb.instance, handler);
    } else {
      fb.instance.setBackgroundMessageHandler(handler);
    }
  } catch {}
}

export async function registerCustomerPushToken(authToken?: string | null): Promise<void> {
  const fb = getFirebaseMessagingModule();
  const Notifications = getExpoNotifications();

  try {
    configureCustomerNotificationBehavior();
    await ensureCustomerNotificationChannels();

    if (Platform.OS === 'android' && Platform.Version >= 33) {
      await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS).catch(() => {});
    }

    if (Notifications?.requestPermissionsAsync) {
      await Notifications.requestPermissionsAsync().catch(() => {});
    }

    if (!fb) return;

    await (
      fb.mod?.requestPermission
        ? fb.mod.requestPermission(fb.instance)
        : fb.instance.requestPermission()
    ).catch(() => {});

    const subscribe = (topic: string) =>
      (fb.mod?.subscribeToTopic
        ? fb.mod.subscribeToTopic(fb.instance, topic)
        : fb.instance.subscribeToTopic(topic)
      ).catch(() => {});

    await subscribe('all_users');
    await subscribe('dusmint_customers');

    const fcmToken: string | null = await (
      fb.mod?.getToken ? fb.mod.getToken(fb.instance) : fb.instance.getToken()
    ).catch(() => null);

    if (!fcmToken || !authToken) return;

    await dusmintApi.registerPushToken(
      fcmToken,
      Platform.OS === 'ios' ? 'ios' : 'android',
      'dusmint_customer'
    );
  } catch (err) {
    console.warn('[CustomerPush] Registration failed:', err);
  }
}

export function attachCustomerPushListeners(
  getAuthToken: () => string | null,
  onOpenOrder?: (orderId: string) => void
): () => void {
  const fb = getFirebaseMessagingModule();
  const Notifications = getExpoNotifications();
  const cleanups: Array<() => void> = [];

  if (fb) {
    try {
      const handleMsg = async (remoteMessage: any) => {
        if (!remoteMessage?.notification) return;
        const title = remoteMessage.notification.title || 'Dusmint';
        const body = remoteMessage.notification.body || '';
        const data = (remoteMessage.data || {}) as Record<string, string>;

        if (Notifications?.scheduleNotificationAsync) {
          await Notifications.scheduleNotificationAsync({
            content: {
              title,
              body,
              data,
              sound: 'default',
            },
            trigger: null,
          }).catch(() => {});
        }
      };

      const unsubOnMessage = fb.mod?.onMessage
        ? fb.mod.onMessage(fb.instance, handleMsg)
        : fb.instance.onMessage(handleMsg);
      if (typeof unsubOnMessage === 'function') cleanups.push(unsubOnMessage);

      const handleRefresh = async (newToken: string) => {
        if (!getAuthToken()) return;
        try {
          await dusmintApi.registerPushToken(
            newToken,
            Platform.OS === 'ios' ? 'ios' : 'android',
            'dusmint_customer'
          );
        } catch {}
      };

      const unsubRefresh = fb.mod?.onTokenRefresh
        ? fb.mod.onTokenRefresh(fb.instance, handleRefresh)
        : fb.instance.onTokenRefresh(handleRefresh);
      if (typeof unsubRefresh === 'function') cleanups.push(unsubRefresh);

      const handleOpened = (remoteMessage: any) => {
        const oid = remoteMessage?.data?.order_id || remoteMessage?.data?.orderId;
        if (oid) onOpenOrder?.(String(oid));
      };
      const unsubOpened = fb.mod?.onNotificationOpenedApp
        ? fb.mod.onNotificationOpenedApp(fb.instance, handleOpened)
        : fb.instance.onNotificationOpenedApp?.(handleOpened);
      if (typeof unsubOpened === 'function') cleanups.push(unsubOpened);

      const initialPromise = fb.mod?.getInitialNotification
        ? fb.mod.getInitialNotification(fb.instance)
        : fb.instance.getInitialNotification?.();
      initialPromise?.then?.((rm: any) => {
        const oid = rm?.data?.order_id || rm?.data?.orderId;
        if (oid) onOpenOrder?.(String(oid));
      }).catch?.(() => {});
    } catch {}
  }

  if (Notifications?.addNotificationResponseReceivedListener) {
    try {
      const sub = Notifications.addNotificationResponseReceivedListener((response: any) => {
        const data = response?.notification?.request?.content?.data || {};
        const oid = data.order_id || data.orderId;
        if (oid) onOpenOrder?.(String(oid));
      });
      cleanups.push(() => sub?.remove?.());
    } catch {}
  }

  return () => {
    cleanups.forEach((fn) => {
      try {
        fn();
      } catch {}
    });
  };
}
