import { StatusBar } from 'expo-status-bar';
import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import { Edge, SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';

interface ScreenWrapperProps {
  children: React.ReactNode;
  edges?: Edge[];
  style?: ViewStyle;
  withKeyboard?: boolean;
  backgroundColor?: string;
}

export function ScreenWrapper({
  children,
  edges = ['top', 'left', 'right'],
  style,
  withKeyboard = false,
  backgroundColor,
}: ScreenWrapperProps) {
  const { colors, isDark } = useTheme();
  const bg = backgroundColor ?? colors.background;

  const content = (
    <SafeAreaView edges={edges} style={[styles.container, { backgroundColor: bg }, style]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {children}
    </SafeAreaView>
  );

  if (!withKeyboard) return content;

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {content}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1 },
});
