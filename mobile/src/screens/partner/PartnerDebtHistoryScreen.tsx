import { useRoute } from '@react-navigation/native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { EmptyState } from '../../components/EmptyState';
import { ScreenWrapper } from '../../components/ScreenWrapper';
import { SystemDebtCard } from '../../components/SystemDebtCard';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { formatSom } from '../../i18n/translations';
import { api } from '../../services/api';
import { platformShadow, radius } from '../../theme/tokens';
import { DebtLedgerEntry, SystemDebtSummary } from '../../types/models';

export function PartnerDebtHistoryScreen() {
  const route = useRoute<any>();
  const { showToast } = useToast();
  const { colors, isDark } = useTheme();
  const businessId: string = route.params.businessId;

  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<SystemDebtSummary | null>(null);
  const [ledger, setLedger] = useState<DebtLedgerEntry[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const res = await api.getPartnerDebt(businessId);
        setSummary(res.summary);
        setLedger(res.ledger);
      } catch (err) {
        showToast((err as Error).message, 'error');
      } finally {
        setLoading(false);
      }
    })();
  }, [businessId, showToast]);

  if (loading) {
    return (
      <ScreenWrapper edges={['left', 'right', 'bottom']}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.textPrimary} />
        </View>
      </ScreenWrapper>
    );
  }

  return (
    <ScreenWrapper edges={['left', 'right', 'bottom']}>
      <FlatList
        data={ledger}
        keyExtractor={(e) => e.id}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          summary ? (
            <View style={{ marginBottom: 14, gap: 10 }}>
              <SystemDebtCard summary={summary} />
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                Batafsil operatsiyalar
              </Text>
            </View>
          ) : undefined
        }
        renderItem={({ item }) => {
          const isCharge = item.entryType === 'COMMISSION_CHARGE';
          return (
            <View
              style={[
                styles.rowCard,
                { backgroundColor: colors.surface },
                platformShadow(1, isDark),
              ]}
            >
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[styles.desc, { color: colors.textPrimary }]}>
                  {item.description}
                </Text>
                {item.orderSubtotal > 0 ? (
                  <Text style={[styles.sub, { color: colors.textSecondary }]}>
                    Savdo: {formatSom(item.orderSubtotal)} × {item.commissionRate}%
                  </Text>
                ) : null}
                <Text style={[styles.date, { color: colors.textTertiary }]}>
                  {new Date(item.createdAt).toLocaleString()}
                </Text>
              </View>
              <Text
                style={[
                  styles.amount,
                  { color: isCharge ? colors.danger : colors.success },
                ]}
              >
                {isCharge ? '+' : ''}
                {formatSom(item.amount)}
              </Text>
            </View>
          );
        }}
        ListEmptyComponent={
          <EmptyState
            icon="wallet-outline"
            title="Operatsiyalar topilmadi"
            subtitle="Yakunlangan buyurtmalardan so‘ng tizim ulushi shu yerda ko‘rinadi"
          />
        }
      />
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 16, gap: 10 },
  sectionTitle: { fontSize: 17, fontWeight: '700', letterSpacing: -0.3 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderCurve: 'continuous',
    padding: 14,
    gap: 10,
  },
  desc: { fontSize: 15, fontWeight: '600' },
  sub: { fontSize: 13 },
  date: { fontSize: 12 },
  amount: { fontSize: 15, fontWeight: '700' },
});
