import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  ViewStyle,
} from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { componentSpecs, radius } from '../theme/tokens';

interface PrimaryButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'yellow' | 'dark' | 'outline' | 'danger' | 'success';
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  compact?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
}

export function PrimaryButton({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  style,
  compact = false,
  icon,
}: PrimaryButtonProps) {
  const { colors, isDark } = useTheme();
  const isDisabled = disabled || loading;

  const resolvedVariant = variant === 'yellow' ? 'primary' : variant;

  const bg =
    resolvedVariant === 'primary'
      ? colors.primary
      : resolvedVariant === 'dark'
        ? isDark
          ? colors.surfaceElevated
          : colors.secondary
        : resolvedVariant === 'danger'
          ? colors.danger
          : resolvedVariant === 'success'
            ? colors.success
            : colors.primarySoft;

  const textColor =
    resolvedVariant === 'outline' ? colors.primary : '#FFFFFF';

  const handlePress = () => {
    if (isDisabled) return;
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress();
  };

  return (
    <Pressable
      onPress={handlePress}
      disabled={isDisabled}
      android_ripple={{
        color: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.2)',
      }}
      style={({ pressed }) => [
        styles.btn,
        compact && styles.compact,
        {
          backgroundColor: bg,
          opacity: isDisabled ? 0.45 : pressed && Platform.OS === 'ios' ? 0.8 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={textColor} size="small" />
      ) : (
        <>
          {icon ? (
            <Ionicons
              name={icon}
              size={compact ? 15 : 18}
              color={textColor}
            />
          ) : null}
          <Text
            style={[
              styles.text,
              compact && styles.compactText,
              { color: textColor },
            ]}
          >
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    height: componentSpecs.buttonHeight.md,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    gap: 6,
    overflow: 'hidden',
  },
  compact: {
    height: componentSpecs.buttonHeight.sm,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
  },
  text: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  compactText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
