import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { EmptyState } from '../../components/EmptyState';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ScreenWrapper } from '../../components/ScreenWrapper';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { formatSom } from '../../i18n/translations';
import { api } from '../../services/api';
import { platformShadow, radius, typography } from '../../theme/tokens';
import { Order, OrderStatus } from '../../types/models';
import { getBusinessVisual } from '../../utils/businessVisuals';
import { reorderOrderIntoCart } from '../../utils/reorderHelper';

export function OrdersScreen() {
  const navigation = useNavigation<any>();
  const { user } = useAuth();
  const { t } = useLanguage();
  const { colors, isDark } = useTheme();
  const { showToast } = useToast();
  const { business: cartBiz, replaceCartItems } = useCart();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [reorderingId, setReorderingId] = useState<string | null>(null);

  const statusStyle: Record<OrderStatus, { bg: string; fg: string }> = {
    PENDING: { bg: colors.warningSoft, fg: colors.warning },
    ACCEPTED: { bg: colors.infoSoft, fg: colors.info },
    PREPARING: { bg: colors.infoSoft, fg: colors.info },
    DELIVERING: { bg: colors.primarySoft, fg: colors.primary },
    COMPLETED: { bg: colors.successSoft, fg: colors.success },
    CANCELLED: { bg: colors.dangerSoft, fg: colors.danger },
  };

  const loadOrders = useCallback(async () => {
    if (!user) {
      setOrders([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const res = await api.getMyOrders();
      setOrders(res.orders);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      void loadOrders();
      if (!user) return undefined;
      const interval = setInterval(() => {
        void loadOrders();
      }, 8000);
      return () => clearInterval(interval);
    }, [loadOrders, user])
  );

  return (
    <ScreenWrapper edges={['left', 'right', 'bottom']}>
      {!user ? (
        <View style={styles.guestBox}>
          <EmptyState
            icon="receipt-outline"
            title="Buyurtmalar tarixi"
            subtitle="Buyurtmalaringizni kuzatish uchun hisobingizga kiring"
          />
          <PrimaryButton
            title="Kirish / Ro‘yxatdan o‘tish"
            onPress={() =>
              navigation.navigate('AuthModal', { intent: 'customer' })
            }
            style={{ width: 240 }}
          />
        </View>
      ) : loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(o) => o.id}
          renderItem={({ item }) => {
            const st = statusStyle[item.status];
            const visual = getBusinessVisual(item.businessType, colors);
            return (
              <Pressable
                onPress={() =>
                  navigation.navigate('OrderDetail', { orderId: item.id })
                }
                style={[
                  styles.card,
                  {
                    backgroundColor: colors.surface,
                  },
                  platformShadow(1, isDark),
                ]}
              >
                <View style={styles.topRow}>
                  <View
                    style={[styles.iconBox, { backgroundColor: visual.tintBg }]}
                  >
                    <Ionicons
                      name={visual.icon}
                      size={18}
                      color={visual.tintFg}
                    />
                  </View>
                  <Text
                    style={[styles.bizName, { color: colors.textPrimary }]}
                    numberOfLines={1}
                  >
                    {item.businessName}
                  </Text>
                  <View style={[styles.badge, { backgroundColor: st.bg }]}>
                    <Text style={[styles.badgeText, { color: st.fg }]}>
                      {t.orderStatus[item.status]}
                    </Text>
                  </View>
                </View>

                <Text style={[styles.meta, { color: colors.textSecondary }]}>
                  #{item.orderNumber} · {item.items.length} ta band
                </Text>

                <View style={styles.bottomRow}>
                  <Text
                    style={[
                      styles.itemsPreview,
                      { color: colors.textSecondary },
                    ]}
                    numberOfLines={1}
                  >
                    {item.items
                      .map((i) => `${i.itemName} ×${i.quantity}`)
                      .join(', ')}
                  </Text>
                  <Text style={[styles.total, { color: colors.textPrimary }]}>
                    {formatSom(item.totalAmount)}
                  </Text>
                </View>

                <View
                  style={[styles.cardFooter, { borderTopColor: colors.border }]}
                >
                  {item.review ? (
                    <View style={styles.reviewedPill}>
                      <Ionicons name="star" size={12} color={colors.warning} />
                      <Text
                        style={[
                          styles.reviewedText,
                          { color: colors.textSecondary },
                        ]}
                      >
                        {item.review.rating}.0 baho
                      </Text>
                    </View>
                  ) : (
                    <View />
                  )}

                  <Pressable
                    onPress={(e) => {
                      e?.stopPropagation?.();
                      setReorderingId(item.id);
                      void reorderOrderIntoCart(item, {
                        cartBusiness: cartBiz,
                        replaceCartItems,
                        showToast,
                        onSuccess: () => navigation.navigate('CartCheckout'),
                      })
                        .catch((err: Error) => showToast(err.message, 'error'))
                        .finally(() => setReorderingId(null));
                    }}
                    disabled={reorderingId === item.id}
                    style={[
                      styles.reorderBtn,
                      { backgroundColor: colors.primarySoft },
                    ]}
                  >
                    <Ionicons
                      name="refresh-outline"
                      size={14}
                      color={colors.primary}
                    />
                    <Text
                      style={[styles.reorderText, { color: colors.primary }]}
                    >
                      {reorderingId === item.id
                        ? 'Yuklanmoqda...'
                        : 'Takrorlash'}
                    </Text>
                  </Pressable>
                </View>
              </Pressable>
            );
          }}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <EmptyState
              icon="receipt-outline"
              title="Hali buyurtmalar yo‘q"
              subtitle="Do‘kon, kafe yoki xizmatlardan buyurtma bering"
            />
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadOrders();
              }}
            />
          }
        />
      )}
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10 },
  title: { fontSize: 24, fontWeight: '700', letterSpacing: -0.4 },
  guestBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 40,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 16, paddingTop: 8, gap: 12, paddingBottom: 32 },
  card: {
    borderRadius: 18,
    borderCurve: 'continuous',
    padding: 16,
    gap: 8,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bizName: { flex: 1, fontSize: 16, fontWeight: '600', letterSpacing: -0.2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  badgeText: { fontSize: 11, fontWeight: '600' },
  meta: { fontSize: 13 },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  itemsPreview: { flex: 1, fontSize: 13 },
  total: { fontSize: 16, fontWeight: '700', ...typography.tabular },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    marginTop: 2,
  },
  reviewedPill: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  reviewedText: { fontSize: 12, fontWeight: '500' },
  reorderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  reorderText: { fontSize: 12, fontWeight: '600' },
});
