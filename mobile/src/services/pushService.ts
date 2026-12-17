import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { api } from './api';

let activeRegisteredPushToken: string | null = null;
let handlerConfigured = false;

function isPushRuntimeSupported(): boolean {
  // Android & iOS remote push via expo-notifications requires a development or standalone build (not Expo Go)
  return Platform.OS !== 'web' && !isRunningInExpoGo();
}

async function loadNotificationsModule() {
  const Notifications = await import('expo-notifications');
  if (!handlerConfigured) {
    handlerConfigured = true;
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  }
  return Notifications;
}

/**
 * Configure Android channel, request permissions, fetch Expo Push Token, and register it with backend.
 * Skipped automatically inside Expo Go (SDK 53+ blocks remote push in Expo Go) and Web.
 */
export async function syncPushTokenWithBackend(): Promise<string | null> {
  if (!isPushRuntimeSupported()) return null;

  try {
    const Notifications = await loadNotificationsModule();

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('orders', {
        name: 'Buyurtma xabarnomalari',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#2563EB',
      });
    }

    if (!Device.isDevice) {
      return null;
    }

    const { status: existingStatus } =
      await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      return null;
    }

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      Constants.easConfig?.projectId;

    const tokenRes = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    const token = tokenRes.data;
    if (!token) return null;

    const platform = Platform.OS === 'ios' ? 'ios' : 'android';
    await api.registerPushToken({
      token,
      platform,
      deviceName: Device.modelName ?? Device.deviceName ?? '',
    });

    activeRegisteredPushToken = token;
    return token;
  } catch {
    return null;
  }
}

export async function unregisterActivePushToken(
  explicitAccessToken?: string | null
): Promise<void> {
  if (!activeRegisteredPushToken) return;
  const token = activeRegisteredPushToken;
  activeRegisteredPushToken = null;
  try {
    if (explicitAccessToken) {
      const { resolveApiBaseUrl } = await import('../config/apiConfig');
      await fetch(`${resolveApiBaseUrl()}/auth/me/push-token`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${explicitAccessToken}`,
        },
        body: JSON.stringify({ token }),
      });
      return;
    }
    await api.unregisterPushToken(token);
  } catch {
    // Ignore errors during logout cleanup
  }
}

/**
 * Subscribe to notification tap events in standalone/dev builds; no-op inside Expo Go & Web.
 */
export function subscribePushNotificationTaps(
  onData: (data: Record<string, string>) => void
): () => void {
  if (!isPushRuntimeSupported()) {
    return () => undefined;
  }

  let cancelled = false;
  let subscription: { remove: () => void } | null = null;

  void loadNotificationsModule()
    .then((Notifications) => {
      if (cancelled) return;
      subscription = Notifications.addNotificationResponseReceivedListener(
        (response) => {
          const data = response.notification.request.content.data as
            | Record<string, string>
            | undefined;
          if (data) {
            onData(data);
          }
        }
      );
    })
    .catch(() => {
      // Ignore on unsupported runtimes
    });

  return () => {
    cancelled = true;
    subscription?.remove();
  };
}
