import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import React from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewProps, ViewStyle } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { platformShadow } from '../theme/tokens';

export type GlassVariant = 'regular' | 'clear' | 'sheet';

interface GlassSurfaceProps extends ViewProps {
  children?: React.ReactNode;
  variant?: GlassVariant;
  intensity?: number;
  interactive?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Cross-platform elevated/glass container:
 * - iOS 26+: native Apple `GlassView` (refraction + specular edge)
 * - Older iOS: native CoreAnimation `BlurView`
 * - Android: clean, opaque/elevated Apple surface (avoids BlurView fallback-to-none warnings and unreadable text bleed)
 * - Web: CSS `backdrop-filter: blur(...)`
 */
export function GlassSurface({
  children,
  variant = 'regular',
  intensity,
  interactive = false,
  style,
  ...rest
}: GlassSurfaceProps) {
  const { colors, isDark } = useTheme();
  const baseBg = variant === 'sheet' ? colors.glassSheetBg : colors.glassBg;
  const resolvedIntensity = intensity ?? (variant === 'clear' ? 42 : 68);

  if (Platform.OS === 'ios' && isLiquidGlassAvailable()) {
    return (
      <GlassView
        glassEffectStyle={variant === 'clear' ? 'clear' : 'regular'}
        colorScheme={isDark ? 'dark' : 'light'}
        isInteractive={interactive}
        style={[
          styles.base,
          {
            borderColor: colors.glassBorder,
          },
          style,
        ]}
        {...rest}
      >
        {children}
      </GlassView>
    );
  }

  if (Platform.OS === 'web') {
    return (
      <View
        style={[
          styles.base,
          {
            backgroundColor: baseBg,
            borderColor: colors.glassBorder,
          },
          { backdropFilter: 'blur(22px) saturate(160%)' } as unknown as ViewStyle,
          style,
        ]}
        {...rest}
      >
        {children}
      </View>
    );
  }

  if (Platform.OS === 'android') {
    const androidBg =
      variant === 'sheet'
        ? colors.surface
        : isDark
          ? '#1C1C1E'
          : '#FFFFFF';
    return (
      <View
        style={[
          styles.androidBase,
          {
            backgroundColor: androidBg,
            borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(60,60,67,0.10)',
          },
          platformShadow(variant === 'clear' ? 1 : 2, isDark),
          style,
        ]}
        {...rest}
      >
        {children}
      </View>
    );
  }

  return (
    <View
      style={[
        styles.base,
        {
          borderColor: colors.glassBorder,
        },
        style,
      ]}
      {...rest}
    >
      <BlurView
        intensity={resolvedIntensity}
        tint={
          isDark
            ? 'systemChromeMaterialDark'
            : 'systemChromeMaterialLight'
        }
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: baseBg,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: colors.glassHighlight,
          },
        ]}
        pointerEvents="none"
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    overflow: 'hidden',
    borderWidth: 1,
  },
  androidBase: {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
