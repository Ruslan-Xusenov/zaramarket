import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ScreenWrapper } from '../../components/ScreenWrapper';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { formatSom } from '../../i18n/translations';
import { api } from '../../services/api';
import { platformShadow, radius, typography } from '../../theme/tokens';
import { AdminOverviewResponse } from '../../types/models';

export function AdminDashboardScreen() {
  const navigation = useNavigation<any>();
  const { showToast } = useToast();
  const { colors } = useTheme();

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadOverview = useCallback(async () => {
    try {
      const res = await api.getAdminOverview();
      setOverview(res);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [showToast]);

  useFocusEffect(
    useCallback(() => {
      void loadOverview();
    }, [loadOverview])
  );

  if (loading || !overview) {
    return (
      <ScreenWrapper>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </ScreenWrapper>
    );
  }

  const cardStyle = {
    backgroundColor: colors.surface,
    borderColor: colors.border,
  };

  const kpis = [
    {
      label: 'Do‘konlar',
      value: overview.counts.shops,
      icon: 'bag-handle-outline' as const,
      tintBg: colors.primarySoft,
      tintFg: colors.primary,
      onPress: () =>
        navigation.navigate('AdminBusinesses', { initialFilter: 'SHOP' }),
    },
    {
      label: 'Kafelar',
      value: overview.counts.cafes,
      icon: 'restaurant-outline' as const,
      tintBg: colors.warningSoft,
      tintFg: colors.warning,
      onPress: () =>
        navigation.navigate('AdminBusinesses', { initialFilter: 'CAFE' }),
    },
    {
      label: 'Xizmatlar',
      value: overview.counts.services,
      icon: 'briefcase-outline' as const,
      tintBg: colors.successSoft,
      tintFg: colors.success,
      onPress: () => navigation.navigate('AdminServices'),
    },
    {
      label: 'Faol buyurtmalar',
      value: overview.counts.activeOrders,
      icon: 'pulse-outline' as const,
      tintBg: colors.infoSoft,
      tintFg: colors.info,
      onPress: () => navigation.navigate('AdminDebts'),
    },
  ];

  return (
    <ScreenWrapper>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadOverview();
            }}
          />
        }
      >
        <Text style={[styles.title, { color: colors.textPrimary }]}>
          Boshqaruv paneli
        </Text>

        <View
          style={[
            styles.heroCard,
            {
              backgroundColor: colors.ledgerBg,
              borderColor: colors.ledgerBorder,
            },
            platformShadow(2),
          ]}
        >
          <View style={styles.heroHeader}>
            <Ionicons
              name="wallet-outline"
              size={16}
              color={colors.ledgerAccent}
            />
            <Text style={styles.heroLabel}>
              Tizimga to‘lanishi kerak bo‘lgan jami qarzdorlik
            </Text>
          </View>
          <Text style={styles.heroAmount}>
            {formatSom(overview.financials.totalSystemDebtOutstanding)}
          </Text>
          <View
            style={[styles.heroGrid, { borderTopColor: colors.ledgerDivider }]}
          >
            <View style={styles.heroStat}>
              <Text style={[styles.heroStatLabel, { color: colors.ledgerMuted }]}>
                Jami aylanma (GMV)
              </Text>
              <Text style={styles.heroStatVal}>
                {formatSom(overview.financials.totalCompletedGmv)}
              </Text>
            </View>
            <View style={styles.heroStat}>
              <Text style={[styles.heroStatLabel, { color: colors.ledgerMuted }]}>
                Undirilgan ulush
              </Text>
              <Text style={[styles.heroStatVal, { color: '#34D399' }]}>
                {formatSom(overview.financials.totalSystemSettled)}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.kpiGrid}>
          {kpis.map((k) => (
            <Pressable
              key={k.label}
              onPress={k.onPress}
              style={({ pressed }) => [
                styles.kpiCard,
                cardStyle,
                platformShadow(1),
                pressed && Platform.OS === 'ios' && { opacity: 0.78 },
              ]}
            >
              <View style={styles.kpiTop}>
                <View style={[styles.kpiIcon, { backgroundColor: k.tintBg }]}>
                  <Ionicons name={k.icon} size={18} color={k.tintFg} />
                </View>
                <Text style={[styles.kpiNum, { color: colors.textPrimary }]}>
                  {k.value}
                </Text>
              </View>
              <Text style={[styles.kpiLabel, { color: colors.textSecondary }]}>
                {k.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.quickActions}>
          <PrimaryButton
            title="Yangiliklar va Aksiyalar (Asosiy)"
            icon="megaphone-outline"
            onPress={() => navigation.navigate('AdminPromotions')}
          />
          <PrimaryButton
            title="Promokodlar (ZARA10 va chegirmalar)"
            variant="outline"
            icon="pricetag-outline"
            onPress={() => navigation.navigate('AdminPromoCodes')}
          />
          <PrimaryButton
            title="Bizneslar, % va Asosiy sahifaga chiqarish"
            variant="dark"
            icon="storefront-outline"
            onPress={() => navigation.navigate('AdminBusinesses')}
          />
          <PrimaryButton
            title="Xizmatlar CRUD (Sartarosh, Salon...)"
            variant="outline"
            icon="cut-outline"
            onPress={() => navigation.navigate('AdminServices')}
          />
          <PrimaryButton
            title="Qarzdorliklar va to‘lov qabul qilish"
            variant="outline"
            icon="cash-outline"
            onPress={() => navigation.navigate('AdminDebts')}
          />
          <PrimaryButton
            title="Murojaatlar (Support)"
            variant="outline"
            icon="chatbubbles-outline"
            onPress={() => navigation.navigate('AdminSupport')}
          />
        </View>

        <View style={[styles.auditCard, cardStyle, platformShadow(1)]}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            So‘nggi tizim va xavfsizlik jurnali
          </Text>
          {overview.recentAuditLogs.length === 0 ? (
            <Text style={[styles.muted, { color: colors.textSecondary }]}>
              Hali yozuvlar yo‘q
            </Text>
          ) : (
            overview.recentAuditLogs.slice(0, 8).map((log) => (
              <View
                key={log.id}
                style={[styles.auditRow, { borderTopColor: colors.border }]}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={[styles.auditAction, { color: colors.textPrimary }]}
                  >
                    {log.action} · {log.entityType}
                  </Text>
                  <Text
                    style={[styles.auditTime, { color: colors.textTertiary }]}
                  >
                    {log.actorRole} · {new Date(log.createdAt).toLocaleString()}
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: 16, gap: 14, paddingBottom: Platform.OS === 'android' ? 24 : 112 },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.6 },
  heroCard: { borderRadius: 20, borderCurve: 'continuous', padding: 18, gap: 10 },
  heroHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroLabel: { fontSize: 12, color: '#E5E7EB', fontWeight: '500' },
  heroAmount: {
    fontSize: 32,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.8,
    ...typography.tabular,
  },
  heroGrid: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    marginTop: 2,
    gap: 10,
  },
  heroStat: { flex: 1, gap: 3 },
  heroStatLabel: { fontSize: 11, fontWeight: '500' },
  heroStatVal: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    ...typography.tabular,
  },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48.5%',
    borderRadius: 16,
    borderCurve: 'continuous',
    padding: 14,
    gap: 8,
  },
  kpiTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  kpiIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiNum: { fontSize: 24, fontWeight: '700', ...typography.tabular },
  kpiLabel: { fontSize: 13, fontWeight: '500' },
  quickActions: { gap: 8 },
  auditCard: {
    borderRadius: 18,
    borderCurve: 'continuous',
    padding: 16,
    gap: 8,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  muted: { fontSize: 13 },
  auditRow: { paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  auditAction: { fontSize: 13, fontWeight: '600' },
  auditTime: { fontSize: 11, marginTop: 2 },
});
