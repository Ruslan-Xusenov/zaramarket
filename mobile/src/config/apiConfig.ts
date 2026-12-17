import Constants from 'expo-constants';
import { Platform } from 'react-native';

export function resolveApiBaseUrl(): string {
  const explicit = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (explicit) {
    return explicit.replace(/\/+$/, '');
  }

  const hostUri =
    Constants.expoConfig?.hostUri ??
    (Constants as unknown as { manifest2?: { extra?: { expoGo?: { debuggerHost?: string } } } })
      .manifest2?.extra?.expoGo?.debuggerHost;

  if (hostUri) {
    const host = hostUri.split(':')[0];
    const isTunnelHost =
      Boolean(host) &&
      (host.endsWith('.exp.direct') ||
        host.endsWith('.ngrok.io') ||
        host.endsWith('.ngrok-free.app'));
    if (
      host &&
      host !== 'localhost' &&
      host !== '127.0.0.1' &&
      !isTunnelHost
    ) {
      return `http://${host}:4000/api/v1`;
    }
  }

  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:4000/api/v1';
  }

  return 'http://127.0.0.1:4000/api/v1';
}

export const API_TIMEOUT_MS = 12_000;

export function resolveServerOrigin(): string {
  return resolveApiBaseUrl().replace(/\/api\/v1\/?$/, '');
}

export function resolveMediaUrl(imageUrl?: string | null): string | null {
  const trimmed = imageUrl?.trim();
  if (!trimmed) {
    return null;
  }
  const localhostUploadMatch = trimmed.match(
    /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(\/uploads\/.+)$/i
  );
  if (localhostUploadMatch) {
    return `${resolveServerOrigin()}${localhostUploadMatch[1]}`;
  }
  if (/^(https?:\/\/|file:\/\/|content:\/\/|data:)/i.test(trimmed)) {
    return trimmed;
  }
  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${resolveServerOrigin()}${normalizedPath}`;
}