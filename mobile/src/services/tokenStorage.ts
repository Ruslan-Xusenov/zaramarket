import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const ACCESS_KEY = 'zaramarket_access_token';
const REFRESH_KEY = 'zaramarket_refresh_token';
const LANG_KEY = 'zaramarket_language';
const THEME_KEY = 'zaramarket_theme_mode';

const webMemoryStore = new Map<string, string>();

const secureOptions: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

async function setSecureItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    webMemoryStore.set(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value, secureOptions);
}

async function getSecureItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return webMemoryStore.get(key) ?? null;
  }
  return SecureStore.getItemAsync(key, secureOptions);
}

async function deleteSecureItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    webMemoryStore.delete(key);
    return;
  }
  await SecureStore.deleteItemAsync(key, secureOptions);
}

export const tokenStorage = {
  async saveTokens(accessToken: string, refreshToken: string): Promise<void> {
    await Promise.all([
      setSecureItem(ACCESS_KEY, accessToken),
      setSecureItem(REFRESH_KEY, refreshToken),
    ]);
  },

  async getAccessToken(): Promise<string | null> {
    return getSecureItem(ACCESS_KEY);
  },

  async getRefreshToken(): Promise<string | null> {
    return getSecureItem(REFRESH_KEY);
  },

  async clearTokens(): Promise<void> {
    await Promise.all([
      deleteSecureItem(ACCESS_KEY),
      deleteSecureItem(REFRESH_KEY),
    ]);
  },

  async saveLanguage(lang: string): Promise<void> {
    await setSecureItem(LANG_KEY, lang);
  },

  async getLanguage(): Promise<string | null> {
    return getSecureItem(LANG_KEY);
  },

  async saveThemeMode(mode: string): Promise<void> {
    await setSecureItem(THEME_KEY, mode);
  },

  async getThemeMode(): Promise<string | null> {
    return getSecureItem(THEME_KEY);
  },
};
