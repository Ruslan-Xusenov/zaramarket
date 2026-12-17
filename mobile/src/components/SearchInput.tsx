import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';

interface SearchInputProps {
  value: string;
  onDebouncedChange: (text: string) => void;
  placeholder: string;
}

export function SearchInput({
  value,
  onDebouncedChange,
  placeholder,
}: SearchInputProps) {
  const { colors } = useTheme();
  const [local, setLocal] = useState(value);

  useEffect(() => {
    setLocal(value);
  }, [value]);

  useEffect(() => {
    const timer = setTimeout(() => {
      onDebouncedChange(local);
    }, 300);
    return () => clearTimeout(timer);
  }, [local, onDebouncedChange]);

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.surfaceSubtle },
      ]}
    >
      <Ionicons name="search" size={17} color={colors.textSecondary} />
      <TextInput
        value={local}
        onChangeText={setLocal}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        style={[styles.input, { color: colors.textPrimary }]}
        returnKeyType="search"
        autoCorrect={false}
        clearButtonMode="never"
      />
      {local.length > 0 ? (
        <Pressable
          onPress={() => {
            setLocal('');
            onDebouncedChange('');
          }}
          hitSlop={10}
        >
          <Ionicons name="close-circle" size={17} color={colors.textTertiary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingHorizontal: 12,
    height: 40,
    gap: 8,
  },
  input: {
    flex: 1,
    fontSize: 16,
    letterSpacing: -0.2,
    paddingVertical: 0,
  },
});
