import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFavorites } from '../context/FavoritesContext';
import { useTheme } from '../context/ThemeContext';
import { formatSom } from '../i18n/translations';
import { radius, typography } from '../theme/tokens';
import { Business } from '../types/models';
import { getBusinessVisual } from '../utils/businessVisuals';
import { RemoteImage } from './RemoteImage';

interface BusinessCardProps {
  business: Business;
  onPress: (business: Business) => void;
  showCommission?: boolean;
  showDivider?: boolean;
}

export const BusinessCard = React.memo(function BusinessCard({
  business,
  onPress,
  showCommission = false,
  showDivider = true,
}: BusinessCardProps) {
  const { colors, isDark } = useTheme();
  const { isFavorite, toggleFavorite } = useFavorites();
  const fav = isFavorite(business.id);
  const visual = getBusinessVisual(business.type, colors);

  return (
    <Pressable
      onPress={() => onPress(business)}
      android_ripple={{
        color: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.04)',
      }}
      style={({ pressed }) => [
        styles.row,
        showDivider
          ? { borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth }
          : { borderBottomWidth: 0 },
        pressed && Platform.OS === 'ios' && { opacity: 0.78 },
      ]}
    >
      <View style={[styles.iconBox, { backgroundColor: visual.tintBg }]}>
        <RemoteImage
          uri={business.imageUrl}
          style={styles.iconImg}
          fallback={
            <Ionicons name={visual.icon} size={22} color={visual.tintFg} />
          }
        />
      </View>

      <View style={styles.body}>
        <Text
          style={[styles.name, { color: colors.textPrimary }]}
          numberOfLines={1}
        >
          {business.name}
        </Text>
        <Text
          style={[styles.metaLine, { color: colors.textSecondary }]}
          numberOfLines={1}
        >
          {business.serviceCategoryName
            ? `${business.serviceCategoryName} · `
            : `${visual.label} · `}
          {business.deliveryFee > 0 ? formatSom(business.deliveryFee) : 'Bepul'}
          {!business.isOpen ? ' · Yopiq' : ''}
        </Text>
        {showCommission && business.commissionRate !== undefined ? (
          <Text style={[styles.commText, { color: colors.primary }]}>
            Komissiya: {business.commissionRate}%
          </Text>
        ) : null}
      </View>

      <View style={styles.rightCol}>
        <View style={styles.rightTopRow}>
          <View style={[styles.etaBadge, { backgroundColor: colors.surfaceSubtle }]}>
            <Text style={[styles.etaText, { color: colors.textPrimary }]}>
              {business.estimatedMinutes} daq
            </Text>
          </View>
          <Pressable
            onPress={(e) => {
              e?.stopPropagation?.();
              toggleFavorite(business.id);
            }}
            hitSlop={10}
            style={styles.favBtn}
          >
            <Ionicons
              name={fav ? 'heart' : 'heart-outline'}
              size={16}
              color={fav ? colors.danger : colors.textTertiary}
            />
          </Pressable>
        </View>
        <View style={styles.ratingRow}>
          <Ionicons name="star" size={11} color={colors.warning} />
          <Text style={[styles.ratingText, { color: colors.textSecondary }]}>
            {business.rating.toFixed(1)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
    alignItems: 'center',
  },
  iconBox: {
    width: 52,
    height: 52,
    borderRadius: 13,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  iconImg: {
    width: 52,
    height: 52,
  },
  body: { flex: 1, gap: 3 },
  name: { fontSize: 16, fontWeight: '600', letterSpacing: -0.2 },
  metaLine: { fontSize: 13, ...typography.tabular },
  commText: { fontSize: 12, fontWeight: '600', marginTop: 1 },
  rightCol: { alignItems: 'flex-end', gap: 5 },
  rightTopRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  favBtn: { padding: 2 },
  etaBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  etaText: { fontSize: 12, fontWeight: '600', ...typography.tabular },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  ratingText: { fontSize: 12, fontWeight: '600', ...typography.tabular },
});
