import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { formatSom } from '../i18n/translations';
import { platformShadow, radius, typography } from '../theme/tokens';
import { SystemDebtSummary } from '../types/models';

export function SystemDebtCard({
  summary,
  compact = false,
}: {
  summary: SystemDebtSummary;
  compact?: boolean;
}) {
  const { colors } = useTheme();
  const hasDebt = summary.currentSystemDebt > 0;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.ledgerBg,
          borderColor: colors.ledgerBorder,
        },
        platformShadow(2),
      ]}
    >
      <View style={styles.headerRow}>
        <View style={styles.titleWrap}>
          <Ionicons
            name="shield-checkmark-outline"
            size={16}
            color={colors.ledgerAccent}
          />
          <Text style={styles.overline}>ZaraMarket Hisob-kitobi</Text>
        </View>
        <View
          style={[
            styles.ratePill,
            { backgroundColor: 'rgba(96, 165, 250, 0.16)' },
          ]}
        >
          <Text style={[styles.rateText, { color: colors.ledgerAccent }]}>
            Komissiya: {summary.commissionRate}%
          </Text>
        </View>
      </View>

      <Text style={[styles.businessName, { color: colors.ledgerMuted }]}>
        {summary.businessName} · Tizim oldidagi qarzdorlik
      </Text>

      <Text
        style={[
          styles.debtAmount,
          { color: hasDebt ? '#FFFFFF' : '#34D399' },
        ]}
      >
        {formatSom(summary.currentSystemDebt)}
      </Text>

      <View
        style={[
          styles.infoBox,
          {
            backgroundColor: 'rgba(255,255,255,0.05)',
            borderColor: colors.ledgerDivider,
          },
        ]}
      >
        <Ionicons
          name="information-circle-outline"
          size={16}
          color={colors.ledgerMuted}
        />
        <Text style={[styles.debtNote, { color: colors.ledgerMuted }]}>
          Ushbu summa shaxsiy qarz emas — har bir yakunlangan buyurtmadan{' '}
          <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>
            ZaraMarket tizimiga
          </Text>{' '}
          hisoblangan {summary.commissionRate}% platforma ulushi qarzdorligidir.
        </Text>
      </View>

      {!compact ? (
        <View
          style={[styles.statsGrid, { borderTopColor: colors.ledgerDivider }]}
        >
          <View style={styles.statBox}>
            <Text style={[styles.statLabel, { color: colors.ledgerMuted }]}>
              Jami savdo
            </Text>
            <Text style={styles.statVal}>
              {formatSom(summary.totalSalesAmount)}
            </Text>
          </View>
          <View style={styles.statBox}>
            <Text style={[styles.statLabel, { color: colors.ledgerMuted }]}>
              Hisoblangan
            </Text>
            <Text style={styles.statVal}>
              {formatSom(summary.totalSystemFeeAccrued)}
            </Text>
          </View>
          <View style={styles.statBox}>
            <Text style={[styles.statLabel, { color: colors.ledgerMuted }]}>
              To‘langan
            </Text>
            <Text style={[styles.statVal, { color: '#34D399' }]}>
              {formatSom(summary.totalSettledToSystem)}
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    padding: 18,
    gap: 10,
    borderWidth: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  overline: {
    fontSize: 12,
    fontWeight: '600',
    color: '#E2E8F0',
    letterSpacing: 0.2,
  },
  ratePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  rateText: {
    fontSize: 12,
    fontWeight: '600',
    ...typography.tabular,
  },
  businessName: {
    fontSize: 13,
    fontWeight: '500',
  },
  debtAmount: {
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.8,
    ...typography.tabular,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 11,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: 0,
  },
  debtNote: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
  },
  statsGrid: {
    flexDirection: 'row',
    marginTop: 4,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  statBox: { flex: 1, gap: 3 },
  statLabel: { fontSize: 11, fontWeight: '500' },
  statVal: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
    ...typography.tabular,
  },
});
