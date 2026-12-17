import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import {
  GestureResponderEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { formatSom } from '../i18n/translations';
import { radius, typography } from '../theme/tokens';
import { CatalogItem } from '../types/models';
import { RemoteImage } from './RemoteImage';

interface CatalogItemCardProps {
  item: CatalogItem;
  quantity: number;
  disabled?: boolean;
  onPress?: (item: CatalogItem) => void;
  onAdd: (item: CatalogItem) => void;
  onRemove: (item: CatalogItem) => void;
}

export const CatalogItemCard = React.memo(function CatalogItemCard({
  item,
  quantity,
  disabled = false,
  onPress,
  onAdd,
  onRemove,
}: CatalogItemCardProps) {
  const { colors } = useTheme();
  const outOfStock = item.stockQty !== null && item.stockQty <= 0;
  const maxReached = item.stockQty !== null && quantity >= item.stockQty;

  const handleAdd = (e?: GestureResponderEvent) => {
    e?.stopPropagation?.();
    if (disabled || outOfStock || maxReached) return;
    if (Platform.OS !== 'web') {
      void Haptics.selectionAsync();
    }
    onAdd(item);
  };

  const handleRemove = (e?: GestureResponderEvent) => {
    e?.stopPropagation?.();
    if (quantity <= 0) return;
    if (Platform.OS !== 'web') {
      void Haptics.selectionAsync();
    }
    onRemove(item);
  };

  return (
    <Pressable
      onPress={onPress ? () => onPress(item) : undefined}
      disabled={!onPress}
      android_ripple={onPress ? { color: colors.surfaceSubtle } : undefined}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
        onPress && pressed && Platform.OS === 'ios' && { opacity: 0.84 },
      ]}
    >
      <View style={[styles.thumbBox, { backgroundColor: colors.tileBg }]}>
        <RemoteImage
          uri={item.imageUrl}
          style={styles.thumbImg}
          fallback={
            <Ionicons
              name="pricetag-outline"
              size={22}
              color={colors.textTertiary}
            />
          }
        />
      </View>
      <View style={styles.info}>
        <Text style={[styles.name, { color: colors.textPrimary }]}>
          {item.name}
        </Text>
        {item.description ? (
          <Text
            style={[styles.desc, { color: colors.textSecondary }]}
            numberOfLines={2}
          >
            {item.description}
          </Text>
        ) : null}

        <View style={styles.bottomRow}>
          <Text style={[styles.price, { color: colors.textPrimary }]}>
            {formatSom(item.price)}
            <Text style={[styles.unit, { color: colors.textTertiary }]}>
              {' '}
              / {item.unit}
            </Text>
          </Text>
          {item.stockQty !== null && item.stockQty <= 10 ? (
            <Text
              style={[
                styles.stock,
                { color: outOfStock ? colors.danger : colors.textTertiary },
              ]}
            >
              {outOfStock ? 'Tugagan' : `${item.stockQty} ta qoldi`}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={styles.actions}>
        {quantity > 0 ? (
          <View
            style={[
              styles.stepper,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.border,
              },
            ]}
          >
            <Pressable
              onPress={handleRemove}
              style={[styles.stepBtn, { backgroundColor: colors.surface }]}
              hitSlop={6}
            >
              <Ionicons name="remove" size={16} color={colors.textPrimary} />
            </Pressable>
            <Text style={[styles.qty, { color: colors.textPrimary }]}>
              {quantity}
            </Text>
            <Pressable
              onPress={handleAdd}
              disabled={maxReached || disabled}
              style={[
                styles.stepBtn,
                { backgroundColor: colors.primary },
                maxReached && { opacity: 0.4 },
              ]}
              hitSlop={6}
            >
              <Ionicons name="add" size={16} color="#FFFFFF" />
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={handleAdd}
            disabled={disabled || outOfStock}
            android_ripple={{ color: colors.primarySoft }}
            style={({ pressed }) => [
              styles.addBtn,
              {
                backgroundColor: colors.primarySoft,
              },
              (disabled || outOfStock) && { opacity: 0.45 },
              pressed && Platform.OS === 'ios' && { opacity: 0.8 },
            ]}
          >
            <Ionicons name="add" size={20} color={colors.primary} />
          </Pressable>
        )}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    borderRadius: 16,
    borderCurve: 'continuous',
    padding: 14,
    marginBottom: 10,
    borderWidth: 0,
    alignItems: 'center',
    gap: 12,
  },
  thumbBox: {
    width: 68,
    height: 68,
    borderRadius: 14,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImg: {
    width: 68,
    height: 68,
  },
  info: { flex: 1, gap: 4 },
  name: { fontSize: 16, fontWeight: '600', letterSpacing: -0.2 },
  desc: { fontSize: 13, lineHeight: 18 },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  price: { fontSize: 15, fontWeight: '700', ...typography.tabular },
  unit: { fontSize: 12, fontWeight: '400' },
  stock: { fontSize: 11, fontWeight: '500', ...typography.tabular },
  actions: { justifyContent: 'center', alignItems: 'flex-end' },
  addBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: 0,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 0,
    padding: 3,
    gap: 8,
  },
  stepBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  qty: {
    fontSize: 14,
    fontWeight: '700',
    minWidth: 18,
    textAlign: 'center',
    ...typography.tabular,
  },
});
