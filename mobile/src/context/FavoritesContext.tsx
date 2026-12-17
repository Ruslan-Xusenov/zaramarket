import * as SecureStore from 'expo-secure-store';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';

const FAVORITES_STORAGE_KEY = 'zaramarket_favorite_businesses_v1';

async function loadFavoriteIds(): Promise<string[]> {
  try {
    let raw: string | null = null;
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
      }
    } else {
      raw = await SecureStore.getItemAsync(FAVORITES_STORAGE_KEY);
    }
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string');
  } catch {
    return [];
  }
}

async function persistFavoriteIds(ids: string[]): Promise<void> {
  const serialized = JSON.stringify(ids.slice(0, 50));
  try {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(FAVORITES_STORAGE_KEY, serialized);
      }
      return;
    }
    await SecureStore.setItemAsync(FAVORITES_STORAGE_KEY, serialized, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    });
  } catch {
    // Best-effort local persistence
  }
}

interface FavoritesContextValue {
  favoriteIds: string[];
  isFavorite: (businessId: string) => boolean;
  toggleFavorite: (businessId: string) => void;
}

const FavoritesContext = createContext<FavoritesContextValue | undefined>(undefined);

export function FavoritesProvider({ children }: { children: React.ReactNode }) {
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);

  useEffect(() => {
    void loadFavoriteIds().then((loaded) => {
      setFavoriteIds(loaded);
    });
  }, []);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const isFavorite = useCallback(
    (businessId: string) => favoriteSet.has(businessId),
    [favoriteSet]
  );

  const toggleFavorite = useCallback((businessId: string) => {
    setFavoriteIds((prev) => {
      const exists = prev.includes(businessId);
      const next = exists
        ? prev.filter((id) => id !== businessId)
        : [businessId, ...prev];
      void persistFavoriteIds(next);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ favoriteIds, isFavorite, toggleFavorite }),
    [favoriteIds, isFavorite, toggleFavorite]
  );

  return (
    <FavoritesContext.Provider value={value}>
      {children}
    </FavoritesContext.Provider>
  );
}

export function useFavorites(): FavoritesContextValue {
  const ctx = useContext(FavoritesContext);
  if (!ctx) {
    throw new Error('useFavorites must be used inside FavoritesProvider');
  }
  return ctx;
}
