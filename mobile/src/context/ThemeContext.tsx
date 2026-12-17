import { DarkTheme, DefaultTheme, Theme } from '@react-navigation/native';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useColorScheme } from 'react-native';
import { tokenStorage } from '../services/tokenStorage';
import {
  darkColors,
  lightColors,
  ResolvedTheme,
  ThemeColors,
  ThemeMode,
} from '../theme/tokens';

interface ThemeContextValue {
  themeMode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  isDark: boolean;
  colors: ThemeColors;
  navigationTheme: Theme;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [themeMode, setThemeModeState] = useState<ThemeMode>('system');

  useEffect(() => {
    void tokenStorage.getThemeMode().then((saved) => {
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        setThemeModeState(saved);
      }
    });
  }, []);

  const setThemeMode = useCallback(async (mode: ThemeMode) => {
    setThemeModeState(mode);
    await tokenStorage.saveThemeMode(mode);
  }, []);

  const resolvedTheme: ResolvedTheme =
    themeMode === 'system'
      ? systemScheme === 'dark'
        ? 'dark'
        : 'light'
      : themeMode;

  const isDark = resolvedTheme === 'dark';
  const activeColors = isDark ? darkColors : lightColors;

  const navigationTheme = useMemo<Theme>(() => {
    const base = isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: activeColors.primary,
        background: activeColors.background,
        card: activeColors.surface,
        text: activeColors.textPrimary,
        border: activeColors.border,
        notification: activeColors.primary,
      },
    };
  }, [isDark, activeColors]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      themeMode,
      resolvedTheme,
      isDark,
      colors: activeColors,
      navigationTheme,
      setThemeMode,
    }),
    [themeMode, resolvedTheme, isDark, activeColors, navigationTheme, setThemeMode]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}
