import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { radius, platformShadow, ThemeMode } from '../theme/tokens';

export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const { themeMode, setThemeMode, colors, isDark } = useTheme();
  const { t } = useLanguage();

  const options: Array<{
    mode: ThemeMode;
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
  }> = [
    { mode: 'light', label: t.theme.light, icon: 'sunny-outline' },
    { mode: 'dark', label: t.theme.dark, icon: 'moon-outline' },
    { mode: 'system', label: t.theme.system, icon: 'phone-portrait-outline' },
  ];

  const handleSelect = (mode: ThemeMode) => {
    if (Platform.OS !== 'web') {
      void Haptics.selectionAsync();
    }
    void setThemeMode(mode);
  };

  return (
    <View
      style={[
        styles.row,
        {
          backgroundColor: colors.surfaceSubtle,
        },
      ]}
    >
      {options.map((opt) => {
        const active = themeMode === opt.mode;
        return (
          <Pressable
            key={opt.mode}
            onPress={() => handleSelect(opt.mode)}
            style={[
              styles.chip,
              compact && styles.compactChip,
              active && [
                { backgroundColor: colors.surfaceElevated },
                platformShadow(1, isDark),
              ],
            ]}
          >
            <Ionicons
              name={opt.icon}
              size={compact ? 14 : 15}
              color={active ? colors.textPrimary : colors.textSecondary}
            />
            <Text
              style={[
                styles.label,
                compact && styles.compactLabel,
                {
                  color: active ? colors.textPrimary : colors.textSecondary,
                  fontWeight: active ? '600' : '500',
                },
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    borderRadius: 10,
    borderCurve: 'continuous',
    padding: 3,
    gap: 2,
  },
  chip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 8,
    borderCurve: 'continuous',
    gap: 5,
  },
  compactChip: {
    paddingVertical: 6,
    paddingHorizontal: 8,
    gap: 4,
  },
  label: {
    fontSize: 13,
  },
  compactLabel: {
    fontSize: 11,
  },
});
