import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { EmptyState } from '../../components/EmptyState';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ScreenWrapper } from '../../components/ScreenWrapper';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { formatSom } from '../../i18n/translations';
import { api } from '../../services/api';
import { ApiError } from '../../services/apiClient';
import { platformShadow, radius, typography } from '../../theme/tokens';
import { Business, Order, OrderStatus } from '../../types/models';

const FILTERS: Array<{ key: OrderStatus | 'ALL'; label: string }> = [
  { key: 'ALL', label: 'Barchasi' },
  { key: 'PENDING', label: 'Yangi' },
  { key: 'ACCEPTED', label: 'Qabul qilingan' },
  { key: 'PREPARING', label: 'Tayyorlanmoqda' },
  { key: 'DELIVERING', label: 'Yetkazilmoqda' },
  { key: 'COMPLETED', label: 'Yakunlangan' },
];

export function PartnerOrdersScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { t } = useLanguage();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { colors } = useTheme();

  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [selectedBizId, setSelectedBizId] = useState<string | null>(null);
  const selectedBizIdRef = useRef<string | null>(null);
  const justHandledParamRef = useRef(false);
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'ALL'>('ALL');
  const statusFilterRef = useRef<OrderStatus | 'ALL'>('ALL');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadData = useCallback(
    async (bizIdOverride?: string, statusOverride?: OrderStatus | 'ALL') => {
      if (!user || (user.role !== 'SELLER' && user.role !== 'CAFE')) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      try {
        const dash = await api.getPartnerDashboard(
          bizIdOverride ?? selectedBizIdRef.current ?? undefined
        );
        setBusinesses(dash.businesses);
        const targetId =
          bizIdOverride ??
          selectedBizIdRef.current ??
          dash.selectedBusiness?.id ??
          null;
        if (targetId) {
          selectedBizIdRef.current = targetId;
          setSelectedBizId(targetId);
          const targetStatus = statusOverride ?? statusFilterRef.current;
          const res = await api.getPartnerOrders(
            targetId,
            targetStatus === 'ALL' ? undefined : targetStatus
          );
          setOrders(res.orders);
        } else {
          setOrders([]);
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          return;
        }
        showToast((err as Error).message, 'error');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user, showToast]
  );

  const routeBusinessId = route.params?.businessId as string | undefined;
  const routeStatusFilter = route.params?.statusFilter as
    | OrderStatus
    | 'ALL'
    | undefined;

  useFocusEffect(
    useCallback(() => {
      if (routeBusinessId || routeStatusFilter) {
        if (routeBusinessId) {
          selectedBizIdRef.current = routeBusinessId;
          setSelectedBizId(routeBusinessId);
        }
        const nextStatus = routeStatusFilter ?? statusFilterRef.current;
        if (routeStatusFilter) {
          statusFilterRef.current = routeStatusFilter;
          setStatusFilter(routeStatusFilter);
        }
        justHandledParamRef.current = true;
        navigation.setParams({
          businessId: undefined,
          statusFilter: undefined,
        });
        void loadData(
          routeBusinessId ?? selectedBizIdRef.current ?? undefined,
          nextStatus
        );
      } else if (justHandledParamRef.current) {
        justHandledParamRef.current = false;
      } else {
        void loadData();
      }
      const timer = setInterval(() => {
        void loadData();
      }, 8000);
      return () => clearInterval(timer);
    }, [loadData, navigation, routeBusinessId, routeStatusFilter])
  );

  const transition = async (orderId: string, nextStatus: OrderStatus) => {
    setUpdatingId(orderId);
    try {
      await api.transitionPartnerOrder(orderId, nextStatus);
      showToast(
        nextStatus === 'COMPLETED'
          ? 'Buyurtma yakunlandi va tizim ulushi hisoblandi'
          : `Holat yangilandi: ${t.orderStatus[nextStatus]}`,
        'success'
      );
      await loadData();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const renderActions = (order: Order) => {
    const busy = updatingId === order.id;
    if (order.status === 'PENDING') {
      return (
        <View style={styles.actionRow}>
          <PrimaryButton
            title="Qabul qilish"
            compact
            variant="success"
            loading={busy}
            onPress={() => void transition(order.id, 'ACCEPTED')}
            style={{ flex: 1 }}
          />
          <PrimaryButton
            title="Rad etish"
            compact
            variant="danger"
            loading={busy}
            onPress={() => void transition(order.id, 'CANCELLED')}
          />
        </View>
      );
    }
    if (order.status === 'ACCEPTED') {
      return (
        <View style={styles.actionRow}>
          {order.businessType === 'CAFE' ? (
            <PrimaryButton
              title="Tayyorlash"
              compact
              variant="dark"
              loading={busy}
              onPress={() => void transition(order.id, 'PREPARING')}
              style={{ flex: 1 }}
            />
          ) : null}
          <PrimaryButton
            title="Yetkazib berish"
            compact
            variant="primary"
            loading={busy}
            onPress={() => void transition(order.id, 'DELIVERING')}
            style={{ flex: 1 }}
          />
        </View>
      );
    }
    if (order.status === 'PREPARING') {
      return (
        <PrimaryButton
          title="Yetkazib berishga chiqarish"
          compact
          variant="primary"
          loading={busy}
          onPress={() => void transition(order.id, 'DELIVERING')}
        />
      );
    }
    if (order.status === 'DELIVERING') {
      return (
        <PrimaryButton
          title="Buyurtmani yakunlash"
          compact
          variant="success"
          loading={busy}
          onPress={() => void transition(order.id, 'COMPLETED')}
        />
      );
    }
    return null;
  };

  return (
    <ScreenWrapper>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>
          Kiruvchi buyurtmalar
        </Text>

        {businesses.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
          >
            {businesses.map((b) => {
              const active = selectedBizId === b.id;
              return (
                <Pressable
                  key={b.id}
                  onPress={() => {
                    selectedBizIdRef.current = b.id;
                    setSelectedBizId(b.id);
                    void loadData(b.id, statusFilter);
                  }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active
                        ? colors.activeChipBg
                        : colors.surfaceSubtle,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      {
                        color: active
                          ? colors.activeChipText
                          : colors.textPrimary,
                      },
                    ]}
                  >
                    {b.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {FILTERS.map((f) => {
            const active = statusFilter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => {
                  statusFilterRef.current = f.key;
                  setStatusFilter(f.key);
                  void loadData(selectedBizId ?? undefined, f.key);
                }}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active
                      ? colors.activeChipBg
                      : colors.surfaceSubtle,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    {
                      color: active
                        ? colors.activeChipText
                        : colors.textPrimary,
                    },
                  ]}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(o) => o.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
                platformShadow(1),
              ]}
            >
              <View style={styles.cardTop}>
                <Text style={[styles.orderNum, { color: colors.textPrimary }]}>
                  #{item.orderNumber}
                </Text>
                <View
                  style={[
                    styles.statusBadge,
                    { backgroundColor: colors.infoSoft },
                  ]}
                >
                  <Text style={[styles.statusLabel, { color: colors.info }]}>
                    {t.orderStatus[item.status]}
                  </Text>
                </View>
              </View>

              <View style={styles.infoRow}>
                <Ionicons
                  name="person-outline"
                  size={14}
                  color={colors.textSecondary}
                />
                <Text
                  style={[styles.customerName, { color: colors.textPrimary }]}
                >
                  {item.customerName} · {item.customerPhone}
                </Text>
              </View>

              <View style={styles.infoRow}>
                <Ionicons
                  name="location-outline"
                  size={14}
                  color={colors.textSecondary}
                />
                <Text style={[styles.address, { color: colors.textSecondary }]}>
                  {item.deliveryAddress}
                </Text>
              </View>

              {item.note ? (
                <View style={styles.infoRow}>
                  <Ionicons
                    name="chatbubble-ellipses-outline"
                    size={14}
                    color={colors.warning}
                  />
                  <Text style={[styles.note, { color: colors.warning }]}>
                    {item.note}
                  </Text>
                </View>
              ) : null}

              <View
                style={[
                  styles.itemsBox,
                  { backgroundColor: colors.background },
                ]}
              >
                {item.items.map((oi) => (
                  <View key={oi.id} style={styles.itemLineRow}>
                    <Text
                      style={[styles.itemLine, { color: colors.textPrimary }]}
                    >
                      {oi.itemName} × {oi.quantity}
                    </Text>
                    <Text
                      style={[styles.itemLineAmt, { color: colors.textPrimary }]}
                    >
                      {formatSom(oi.lineTotal)}
                    </Text>
                  </View>
                ))}
              </View>

              <View style={styles.finRow}>
                <Text style={[styles.total, { color: colors.textPrimary }]}>
                  Jami: {formatSom(item.totalAmount)}
                </Text>
                <Text style={[styles.comm, { color: colors.danger }]}>
                  Tizim ulushi ({item.commissionRateSnapshot}%):{' '}
                  {formatSom(item.commissionAmount)}
                </Text>
              </View>

              {renderActions(item)}
            </View>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="receipt-outline"
              title="Buyurtmalar topilmadi"
              subtitle="Yangi buyurtmalar kelishi bilan shu yerda ko‘rinadi"
            />
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadData();
              }}
            />
          }
        />
      )}
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingTop: 10, gap: 10, paddingBottom: 8 },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.6 },
  chipsRow: { gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.pill,
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 16, gap: 12, paddingBottom: Platform.OS === 'android' ? 24 : 112 },
  card: {
    borderRadius: 18,
    borderCurve: 'continuous',
    padding: 16,
    gap: 8,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  orderNum: { fontSize: 15, fontWeight: '700', ...typography.tabular },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  statusLabel: { fontSize: 11, fontWeight: '600' },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  customerName: { fontSize: 13, fontWeight: '600', flex: 1 },
  address: { fontSize: 13, flex: 1 },
  note: { fontSize: 12, fontWeight: '500', flex: 1 },
  itemsBox: { borderRadius: radius.sm, padding: 10, gap: 4 },
  itemLineRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  itemLine: { fontSize: 13, flex: 1 },
  itemLineAmt: { fontSize: 13, fontWeight: '600', ...typography.tabular },
  finRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  total: { fontSize: 15, fontWeight: '700', ...typography.tabular },
  comm: { fontSize: 12, fontWeight: '600', ...typography.tabular },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
});
