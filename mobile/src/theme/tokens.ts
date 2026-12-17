import { Platform, ViewStyle } from 'react-native';

/**
 * ZaraMarket Design Tokens — Apple Human Interface Guidelines (iOS 18 / iOS 26)
 * System grouped backgrounds, borderless inset-grouped cards, Apple System Blue,
 * hairline separators, continuous squircle radii, and Liquid Glass surfaces.
 */

export const primitiveTokens = {
  // Apple System Light & Dark Surfaces
  groupedBgLight: '#F2F2F7',
  cardLight: '#FFFFFF',
  fillLight: 'rgba(118, 118, 128, 0.12)',

  groupedBgDark: '#000000',
  cardDark: '#1C1C1E',
  elevatedDark: '#2C2C2E',
  fillDark: 'rgba(118, 118, 128, 0.24)',

  // Apple System Tints
  blueLight: '#007AFF',
  blueDark: '#0A84FF',
  greenLight: '#34C759',
  greenDark: '#30D158',
  orangeLight: '#FF9500',
  orangeDark: '#FF9F0A',
  redLight: '#FF3B30',
  redDark: '#FF453A',
  indigoLight: '#5856D6',
  indigoDark: '#5E5CE6',

  // Apple Titanium Ledger (Wallet pass aesthetic)
  titaniumBg: '#1C1C1E',
  titaniumBorder: 'rgba(255, 255, 255, 0.10)',
  titaniumDivider: 'rgba(255, 255, 255, 0.12)',
} as const;

export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceSubtle: string;
  surfaceElevated: string;
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  primary: string;
  primaryHover: string;
  primaryForeground: string;
  primarySoft: string;
  secondary: string;
  secondaryForeground: string;
  accent: string;
  accentForeground: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  info: string;
  infoSoft: string;
  ledgerBg: string;
  ledgerBorder: string;
  ledgerDivider: string;
  ledgerText: string;
  ledgerMuted: string;
  ledgerAccent: string;
  activeChipBg: string;
  activeChipText: string;
  overlayBg: string;
  tileBg: string;
  promoStripBg: string;
  promoStripText: string;
  glassBg: string;
  glassSheetBg: string;
  glassBorder: string;
  glassHighlight: string;
  // Backwards-compatible aliases
  brandYellow: string;
  brandDark: string;
  brandDarkMuted: string;
  surfaceMuted: string;
}

export const lightColors: ThemeColors = {
  background: '#F2F2F7',
  surface: '#FFFFFF',
  surfaceSubtle: 'rgba(118, 118, 128, 0.12)',
  surfaceElevated: '#FFFFFF',
  border: 'rgba(60, 60, 67, 0.16)',
  borderStrong: 'rgba(60, 60, 67, 0.28)',
  textPrimary: '#000000',
  textSecondary: 'rgba(60, 60, 67, 0.62)',
  textTertiary: 'rgba(60, 60, 67, 0.38)',

  primary: '#007AFF',
  primaryHover: '#0062CC',
  primaryForeground: '#FFFFFF',
  primarySoft: 'rgba(0, 122, 255, 0.12)',

  secondary: '#1C1C1E',
  secondaryForeground: '#FFFFFF',
  accent: '#5856D6',
  accentForeground: '#FFFFFF',

  success: '#34C759',
  successSoft: 'rgba(52, 199, 89, 0.14)',
  warning: '#FF9500',
  warningSoft: 'rgba(255, 149, 0, 0.14)',
  danger: '#FF3B30',
  dangerSoft: 'rgba(255, 59, 48, 0.13)',
  info: '#5856D6',
  infoSoft: 'rgba(88, 86, 214, 0.12)',

  ledgerBg: '#1C1C1E',
  ledgerBorder: 'rgba(255, 255, 255, 0.10)',
  ledgerDivider: 'rgba(255, 255, 255, 0.12)',
  ledgerText: '#FFFFFF',
  ledgerMuted: 'rgba(235, 235, 245, 0.62)',
  ledgerAccent: '#0A84FF',

  activeChipBg: '#007AFF',
  activeChipText: '#FFFFFF',
  overlayBg: 'rgba(0, 0, 0, 0.42)',
  tileBg: '#FFFFFF',
  promoStripBg: 'rgba(88, 86, 214, 0.10)',
  promoStripText: '#5856D6',

  glassBg: 'rgba(249, 249, 249, 0.80)',
  glassSheetBg: 'rgba(242, 242, 247, 0.94)',
  glassBorder: 'rgba(60, 60, 67, 0.12)',
  glassHighlight: 'rgba(255, 255, 255, 0.90)',

  brandYellow: '#007AFF',
  brandDark: '#1C1C1E',
  brandDarkMuted: 'rgba(60, 60, 67, 0.62)',
  surfaceMuted: 'rgba(118, 118, 128, 0.12)',
};

export const darkColors: ThemeColors = {
  background: '#000000',
  surface: '#1C1C1E',
  surfaceSubtle: 'rgba(118, 118, 128, 0.24)',
  surfaceElevated: '#2C2C2E',
  border: 'rgba(84, 84, 88, 0.55)',
  borderStrong: 'rgba(84, 84, 88, 0.80)',
  textPrimary: '#FFFFFF',
  textSecondary: 'rgba(235, 235, 245, 0.62)',
  textTertiary: 'rgba(235, 235, 245, 0.36)',

  primary: '#0A84FF',
  primaryHover: '#409CFF',
  primaryForeground: '#FFFFFF',
  primarySoft: 'rgba(10, 132, 255, 0.18)',

  secondary: '#2C2C2E',
  secondaryForeground: '#FFFFFF',
  accent: '#5E5CE6',
  accentForeground: '#FFFFFF',

  success: '#30D158',
  successSoft: 'rgba(48, 209, 88, 0.18)',
  warning: '#FF9F0A',
  warningSoft: 'rgba(255, 159, 10, 0.18)',
  danger: '#FF453A',
  dangerSoft: 'rgba(255, 69, 58, 0.18)',
  info: '#5E5CE6',
  infoSoft: 'rgba(94, 92, 230, 0.18)',

  ledgerBg: '#1C1C1E',
  ledgerBorder: 'rgba(255, 255, 255, 0.12)',
  ledgerDivider: 'rgba(255, 255, 255, 0.12)',
  ledgerText: '#FFFFFF',
  ledgerMuted: 'rgba(235, 235, 245, 0.62)',
  ledgerAccent: '#0A84FF',

  activeChipBg: '#0A84FF',
  activeChipText: '#FFFFFF',
  overlayBg: 'rgba(0, 0, 0, 0.68)',
  tileBg: '#1C1C1E',
  promoStripBg: 'rgba(94, 92, 230, 0.18)',
  promoStripText: '#A5A3FF',

  glassBg: 'rgba(28, 28, 30, 0.80)',
  glassSheetBg: 'rgba(28, 28, 30, 0.94)',
  glassBorder: 'rgba(255, 255, 255, 0.15)',
  glassHighlight: 'rgba(255, 255, 255, 0.16)',

  brandYellow: '#0A84FF',
  brandDark: '#1C1C1E',
  brandDarkMuted: 'rgba(235, 235, 245, 0.62)',
  surfaceMuted: 'rgba(118, 118, 128, 0.24)',
};

export const colors = lightColors;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  xs: 8,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

export const typography = {
  h1: {
    fontSize: 32,
    fontWeight: '700' as const,
    letterSpacing: -0.7,
    lineHeight: 38,
  },
  h2: {
    fontSize: 22,
    fontWeight: '700' as const,
    letterSpacing: -0.45,
    lineHeight: 28,
  },
  h3: {
    fontSize: 17,
    fontWeight: '600' as const,
    letterSpacing: -0.25,
    lineHeight: 22,
  },
  body: {
    fontSize: 15,
    fontWeight: '400' as const,
    letterSpacing: -0.15,
    lineHeight: 21,
  },
  caption: {
    fontSize: 13,
    fontWeight: '500' as const,
    letterSpacing: -0.05,
    lineHeight: 18,
  },
  micro: {
    fontSize: 11,
    fontWeight: '600' as const,
    letterSpacing: 0.2,
    lineHeight: 15,
  },
  tabular: {
    fontVariant: ['tabular-nums'] as ['tabular-nums'],
  },
} as const;

export const componentSpecs = {
  inputHeight: 48,
  buttonHeight: {
    sm: 36,
    md: 50,
    lg: 54,
  },
  cardPadding: 16,
} as const;

export const platformShadow = (level: 1 | 2 | 3 = 1, isDark = false): ViewStyle => {
  if (isDark) {
    return Platform.select<ViewStyle>({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: level * 3 },
        shadowOpacity: level === 1 ? 0.28 : 0.44,
        shadowRadius: level * 6,
      },
      android: {
        elevation: level * 2,
      },
      web: {
        boxShadow: `0px ${level * 4}px ${level * 12}px rgba(0, 0, 0, 0.45)`,
      } as ViewStyle,
    }) ?? {};
  }

  return (
    Platform.select<ViewStyle>({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: level === 1 ? 2 : level * 4 },
        shadowOpacity: level === 1 ? 0.05 : level === 2 ? 0.08 : 0.12,
        shadowRadius: level === 1 ? 8 : level * 8,
      },
      android: {
        elevation: level === 1 ? 1 : level * 3,
      },
      web: {
        boxShadow:
          level === 1
            ? '0px 2px 10px rgba(0, 0, 0, 0.04)'
            : '0px 8px 24px rgba(0, 0, 0, 0.08)',
      } as ViewStyle,
    }) ?? {}
  );
};
