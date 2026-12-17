import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { EmptyState } from '../../components/EmptyState';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ScreenWrapper } from '../../components/ScreenWrapper';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { formatSom } from '../../i18n/translations';
import { api } from '../../services/api';
import { platformShadow, radius, typography } from '../../theme/tokens';
import { Business, Order, OrderStatus, ServiceCategory } from '../../types/models';
import { confirmAction } from '../../utils/confirmAction';

const SERVICE_ICONS = [
  'cut-outline',
  'sparkles-outline',
  'home-outline',
  'car-sport-outline',
  'construct-outline',
  'medical-outline',
];

export function AdminServicesScreen() {
  const navigation = useNavigation<any>();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const { colors } = useTheme();

  const [tab, setTab] = useState<'categories' | 'services' | 'orders'>(
    'categories'
  );
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<Business[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  const [catModal, setCatModal] = useState(false);
  const [editingCat, setEditingCat] = useState<ServiceCategory | null>(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catIcon, setCatIcon] = useState('sparkles-outline');
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [catRes, bizRes, ordRes] = await Promise.all([
        api.getAdminServiceCategories(),
        api.getAdminBusinesses('SERVICE'),
        api.getAdminOrders({ businessType: 'SERVICE' }),
      ]);
      setCategories(catRes.categories);
      setServices(bizRes.businesses);
      setOrders(ordRes.orders);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useFocusEffect(
    useCallback(() => {
      void loadAll();
    }, [loadAll])
  );

  const openNewCategory = () => {
    setEditingCat(null);
    setCatName('');
    setCatDesc('');
    setCatIcon('sparkles-outline');
    setCatModal(true);
  };

  const openEditCategory = (cat: ServiceCategory) => {
    setEditingCat(cat);
    setCatName(cat.name);
    setCatDesc(cat.description);
    setCatIcon(cat.icon);
    setCatModal(true);
  };

  const saveCategory = async () => {
    if (catName.trim().length < 2) {
      showToast('Kategoriya nomini kiriting', 'error');
      return;
    }
    setSaving(true);
    try {
      if (editingCat) {
        await api.updateAdminServiceCategory(editingCat.id, {
          name: catName.trim(),
          description: catDesc.trim(),
          icon: catIcon,
        });
        showToast('Kategoriya yangilandi', 'success');
      } else {
        await api.createAdminServiceCategory({
          name: catName.trim(),
          description: catDesc.trim(),
          icon: catIcon,
        });
        showToast('Yangi xizmat kategoriyasi yaratildi', 'success');
      }
      setCatModal(false);
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const removeCategory = (cat: ServiceCategory) => {
    confirmAction({
      title: 'O‘chirish',
      message: `"${cat.name}" kategoriyasini o‘chirasizmi?`,
      confirmText: 'O‘chirish',
      onConfirm: async () => {
        try {
          await api.deleteAdminServiceCategory(cat.id);
          setCategories((prev) => prev.filter((c) => c.id !== cat.id));
          showToast('O‘chirildi', 'info');
          await loadAll();
        } catch (err) {
          showToast((err as Error).message, 'error');
        }
      },
    });
  };

  const transitionServiceOrder = async (orderId: string, next: OrderStatus) => {
    try {
      await api.transitionAdminOrder(orderId, next);
      showToast(`Buyurtma holati: ${t.orderStatus[next]}`, 'success');
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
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
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            Xizmatlar CRUD
          </Text>
          {tab === 'categories' ? (
            <PrimaryButton
              title="Kategoriya"
              icon="add"
              compact
              onPress={openNewCategory}
            />
          ) : tab === 'services' ? (
            <PrimaryButton
              title="Xizmat qo‘shish"
              icon="add"
              compact
              onPress={() => navigation.navigate('AdminBusinesses')}
            />
          ) : null}
        </View>

        <View
          style={[styles.segRow, { backgroundColor: colors.surfaceSubtle }]}
        >
          {(
            [
              { key: 'categories', label: 'Kategoriyalar' },
              { key: 'services', label: 'Xizmatlar' },
              { key: 'orders', label: `Buyurtmalar (${orders.length})` },
            ] as const
          ).map((item) => {
            const active = tab === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setTab(item.key)}
                style={[
                  styles.segBtn,
                  active && {
                    backgroundColor: colors.surface,
                    ...platformShadow(1),
                  },
                ]}
              >
                <Text
                  style={[
                    styles.segText,
                    {
                      color: active
                        ? colors.textPrimary
                        : colors.textSecondary,
                      fontWeight: active ? '600' : '500',
                    },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : tab === 'categories' ? (
        <FlatList
          data={categories}
          keyExtractor={(c) => c.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
                platformShadow(1),
              ]}
            >
              <View
                style={[styles.iconBox, { backgroundColor: colors.primarySoft }]}
              >
                <Ionicons
                  name={(item.icon as any) || 'sparkles-outline'}
                  size={20}
                  color={colors.primary}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: colors.textPrimary }]}>
                  {item.name}
                </Text>
                <Text style={[styles.sub, { color: colors.textSecondary }]}>
                  {item.description || item.slug} · {item.businessCount} ta xizmat
                </Text>
              </View>
              <Pressable onPress={() => openEditCategory(item)} hitSlop={8}>
                <Ionicons
                  name="create-outline"
                  size={21}
                  color={colors.primary}
                />
              </Pressable>
              <Pressable onPress={() => removeCategory(item)} hitSlop={8}>
                <Ionicons
                  name="trash-outline"
                  size={21}
                  color={colors.danger}
                />
              </Pressable>
            </View>
          )}
        />
      ) : tab === 'services' ? (
        <FlatList
          data={services}
          keyExtractor={(b) => b.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View
              style={[
                styles.svcCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
                platformShadow(1),
              ]}
            >
              <View style={styles.svcTop}>
                <View
                  style={[
                    styles.smallIcon,
                    { backgroundColor: colors.successSoft },
                  ]}
                >
                  <Ionicons
                    name="briefcase-outline"
                    size={16}
                    color={colors.success}
                  />
                </View>
                <Text
                  style={[styles.name, { color: colors.textPrimary, flex: 1 }]}
                >
                  {item.name}
                </Text>
                <Text style={[styles.comm, { color: colors.primary }]}>
                  {item.commissionRate}%
                </Text>
              </View>
              <Text style={[styles.sub, { color: colors.textSecondary }]}>
                {item.serviceCategoryName ?? 'Umumiy'} · {item.address}
              </Text>
              <PrimaryButton
                title="Tarif / Xizmat turlarini boshqarish"
                compact
                variant="primary"
                onPress={() =>
                  navigation.navigate('AdminCatalog', {
                    businessId: item.id,
                    businessName: item.name,
                  })
                }
              />
            </View>
          )}
          ListEmptyComponent={
            <EmptyState icon="cut-outline" title="Xizmatlar hali yo‘q" />
          }
        />
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(o) => o.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View
              style={[
                styles.svcCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
                platformShadow(1),
              ]}
            >
              <View style={styles.svcTop}>
                <Text
                  style={[styles.name, { color: colors.textPrimary, flex: 1 }]}
                >
                  #{item.orderNumber} · {item.businessName}
                </Text>
                <Text style={[styles.comm, { color: colors.primary }]}>
                  {t.orderStatus[item.status]}
                </Text>
              </View>
              <Text style={[styles.sub, { color: colors.textSecondary }]}>
                {item.customerName} ({item.customerPhone}) ·{' '}
                {formatSom(item.totalAmount)}
              </Text>
              {item.scheduledFor ? (
                <Text style={[styles.sub, { color: colors.textSecondary }]}>
                  Vaqt: {item.scheduledFor}
                </Text>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {item.status === 'PENDING' ? (
                  <PrimaryButton
                    title="Tasdiqlash"
                    compact
                    variant="success"
                    onPress={() =>
                      void transitionServiceOrder(item.id, 'ACCEPTED')
                    }
                    style={{ flex: 1 }}
                  />
                ) : null}
                {item.status === 'ACCEPTED' || item.status === 'PREPARING' ? (
                  <PrimaryButton
                    title="Yakunlash (% yoziladi)"
                    compact
                    variant="primary"
                    onPress={() =>
                      void transitionServiceOrder(item.id, 'COMPLETED')
                    }
                    style={{ flex: 1 }}
                  />
                ) : null}
              </View>
            </View>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="calendar-outline"
              title="Xizmat buyurtmalari yo‘q"
            />
          }
        />
      )}

      <Modal visible={catModal} animationType="slide" transparent>
        <View
          style={[styles.modalOverlay, { backgroundColor: colors.overlayBg }]}
        >
          <View
            style={[styles.modalCard, { backgroundColor: colors.surface }]}
          >
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              {editingCat
                ? 'Kategoriyani tahrirlash'
                : 'Yangi xizmat kategoriyasi'}
            </Text>
            <TextInput
              value={catName}
              onChangeText={setCatName}
              placeholder="Masalan: Sartaroshxona"
              placeholderTextColor={colors.textTertiary}
              style={inputStyle}
            />
            <TextInput
              value={catDesc}
              onChangeText={setCatDesc}
              placeholder="Qisqacha tavsif"
              placeholderTextColor={colors.textTertiary}
              style={inputStyle}
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {SERVICE_ICONS.map((ic) => {
                const active = catIcon === ic;
                return (
                  <Pressable
                    key={ic}
                    onPress={() => setCatIcon(ic)}
                    style={[
                      styles.iconChoice,
                      {
                        backgroundColor: active
                          ? colors.primarySoft
                          : colors.background,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name={ic as any}
                      size={21}
                      color={active ? colors.primary : colors.textPrimary}
                    />
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={styles.modalActions}>
              <PrimaryButton
                title="Bekor qilish"
                variant="outline"
                onPress={() => setCatModal(false)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                title="Saqlash"
                onPress={() => void saveCategory()}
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
  header: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8, gap: 10 },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { fontSize: 22, fontWeight: '700', letterSpacing: -0.3 },
  segRow: { flexDirection: 'row', borderRadius: radius.md, padding: 4, gap: 4 },
  segBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radius.sm,
    alignItems: 'center',
  },
  segText: { fontSize: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 16, gap: 12, paddingBottom: Platform.OS === 'android' ? 24 : 112 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderCurve: 'continuous',
    padding: 14,
    gap: 12,
  },
  svcCard: {
    borderRadius: 18,
    borderCurve: 'continuous',
    padding: 16,
    gap: 8,
  },
  svcTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 11,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontSize: 16, fontWeight: '600', letterSpacing: -0.2 },
  sub: { fontSize: 13 },
  comm: { fontSize: 12, fontWeight: '700', ...typography.tabular },
  modalOverlay: { flex: 1, justifyContent: 'flex-end' },
  modalCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    gap: 12,
  },
  modalTitle: { fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  input: {
    height: 44,
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingHorizontal: 13,
    fontSize: 15,
  },
  iconChoice: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalActions: { flexDirection: 'row', gap: 10 },
});
