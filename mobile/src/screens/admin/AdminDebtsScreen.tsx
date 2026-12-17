import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { EmptyState } from '../../components/EmptyState';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ScreenWrapper } from '../../components/ScreenWrapper';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { formatSom } from '../../i18n/translations';
import { api } from '../../services/api';
import { platformShadow, radius, typography } from '../../theme/tokens';
import { SystemDebtSummary } from '../../types/models';

export function AdminDebtsScreen() {
  const { showToast } = useToast();
  const { colors } = useTheme();
  const [debts, setDebts] = useState<SystemDebtSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [settleTarget, setSettleTarget] = useState<SystemDebtSummary | null>(
    null
  );
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('Tizim ulushi to‘lovi qabul qilindi');
  const [saving, setSaving] = useState(false);

  const loadDebts = useCallback(async () => {
    try {
      const res = await api.getAdminDebts();
      setDebts(res.debts);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [showToast]);

  useFocusEffect(
    useCallback(() => {
      void loadDebts();
    }, [loadDebts])
  );

  const handleSettle = async () => {
    if (!settleTarget) return;
    const numeric = Number.parseInt(amount.replace(/\D/g, ''), 10);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      showToast('To‘g‘ri summa kiriting', 'error');
      return;
    }

    setSaving(true);
    try {
      await api.settleAdminDebt(settleTarget.businessId, numeric, note.trim());
      showToast('Qarzdorlik to‘lovi qayd etildi', 'success');
      setSettleTarget(null);
      await loadDebts();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = [
    styles.input,
    {
      borderColor: colors.border,
      backgroundColor: colors.background,
      color: colors.textPrimary,
    },
  ];

  return (
    <ScreenWrapper>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>
          Bizneslar qarzdorligi
        </Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Har bir hamkorning ZaraMarket tizimi oldidagi ulush qarzdorligi
        </Text>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={debts}
          keyExtractor={(d) => d.businessId}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
                platformShadow(1),
              ]}
            >
              <View style={styles.topRow}>
                <Text style={[styles.bizName, { color: colors.textPrimary }]}>
                  {item.businessName}
                </Text>
                <View
                  style={[
                    styles.ratePill,
                    { backgroundColor: colors.primarySoft },
                  ]}
                >
                  <Text style={[styles.rateText, { color: colors.primary }]}>
                    {item.commissionRate}%
                  </Text>
                </View>
              </View>
              <Text style={[styles.meta, { color: colors.textSecondary }]}>
                Savdo: {formatSom(item.totalSalesAmount)} · To‘langan:{' '}
                {formatSom(item.totalSettledToSystem)}
              </Text>
              <View style={styles.debtRow}>
                <Text style={[styles.debtLabel, { color: colors.textPrimary }]}>
                  Tizimga qarzdorlik:
                </Text>
                <Text
                  style={[
                    styles.debtVal,
                    {
                      color:
                        item.currentSystemDebt > 0
                          ? colors.danger
                          : colors.success,
                    },
                  ]}
                >
                  {formatSom(item.currentSystemDebt)}
                </Text>
              </View>
              {item.currentSystemDebt > 0 ? (
                <PrimaryButton
                  title="To‘lov qabul qilish"
                  compact
                  variant="dark"
                  onPress={() => {
                    setSettleTarget(item);
                    setAmount(String(item.currentSystemDebt));
                  }}
                />
              ) : null}
            </View>
          )}
          ListEmptyComponent={
            <EmptyState icon="cash-outline" title="Ma’lumotlar yo‘q" />
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadDebts();
              }}
            />
          }
        />
      )}

      <Modal visible={!!settleTarget} animationType="slide" transparent>
        <View
          style={[styles.modalOverlay, { backgroundColor: colors.overlayBg }]}
        >
          <View
            style={[styles.modalCard, { backgroundColor: colors.surface }]}
          >
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              To‘lov qabul qilish: {settleTarget?.businessName}
            </Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              Joriy qarzdorlik:{' '}
              {formatSom(settleTarget?.currentSystemDebt ?? 0)}
            </Text>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              placeholder="Summa (so‘m)"
              placeholderTextColor={colors.textTertiary}
              keyboardType="numeric"
              style={inputStyle}
            />
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Izoh"
              placeholderTextColor={colors.textTertiary}
              style={inputStyle}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <PrimaryButton
                title="Bekor qilish"
                variant="outline"
                onPress={() => setSettleTarget(null)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                title="Tasdiqlash"
                variant="success"
                onPress={() => void handleSettle()}
                loading={saving}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6, gap: 4 },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.6 },
  subtitle: { fontSize: 13 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 16, gap: 12, paddingBottom: Platform.OS === 'android' ? 24 : 112 },
  card: {
    borderRadius: 18,
    borderCurve: 'continuous',
    padding: 16,
    gap: 8,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bizName: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  ratePill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill },
  rateText: { fontSize: 12, fontWeight: '700', ...typography.tabular },
  meta: { fontSize: 13, ...typography.tabular },
  debtRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  debtLabel: { fontSize: 13, fontWeight: '600' },
  debtVal: { fontSize: 18, fontWeight: '700', ...typography.tabular },
  modalOverlay: { flex: 1, justifyContent: 'flex-end' },
  modalCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    gap: 12,
  },
  modalTitle: { fontSize: 19, fontWeight: '700', letterSpacing: -0.3 },
  input: {
    height: 44,
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingHorizontal: 13,
    fontSize: 15,
  },
});
