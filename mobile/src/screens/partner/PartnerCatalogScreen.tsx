import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { EmptyState } from '../../components/EmptyState';
import { ImagePickerField } from '../../components/ImagePickerField';
import { PrimaryButton } from '../../components/PrimaryButton';
import { RemoteImage } from '../../components/RemoteImage';
import { ScreenWrapper } from '../../components/ScreenWrapper';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { formatSom } from '../../i18n/translations';
import { api } from '../../services/api';
import { ApiError } from '../../services/apiClient';
import { platformShadow, radius, typography } from '../../theme/tokens';
import { Business, CatalogItem } from '../../types/models';
import { confirmAction } from '../../utils/confirmAction';

export function PartnerCatalogScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { colors } = useTheme();
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [selectedBiz, setSelectedBiz] = useState<Business | null>(null);
  const selectedBizIdRef = useRef<string | undefined>(undefined);
  const justHandledParamRef = useRef(false);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CatalogItem | null>(null);
  const [categoryName, setCategoryName] = useState('Asosiy');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [unit, setUnit] = useState('dona');
  const [stockQty, setStockQty] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageUploading, setImageUploading] = useState(false);
  const [isAvailable, setIsAvailable] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadCatalog = useCallback(
    async (bizIdOverride?: string) => {
      if (!user || (user.role !== 'SELLER' && user.role !== 'CAFE')) {
        setLoading(false);
        return;
      }
      try {
        const targetOverride = bizIdOverride ?? selectedBizIdRef.current;
        const dash = await api.getPartnerDashboard(targetOverride);
        setBusinesses(dash.businesses);
        const target =
          dash.businesses.find((b) => b.id === targetOverride) ??
          dash.selectedBusiness;
        selectedBizIdRef.current = target?.id;
        setSelectedBiz(target);
        if (target) {
          const cat = await api.getPartnerCatalog(target.id);
          setItems(cat.items);
        } else {
          setItems([]);
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          return;
        }
        showToast((err as Error).message, 'error');
      } finally {
        setLoading(false);
      }
    },
    [user, showToast]
  );

  const routeBusinessId = route.params?.businessId as string | undefined;

  useFocusEffect(
    useCallback(() => {
      if (routeBusinessId) {
        selectedBizIdRef.current = routeBusinessId;
        justHandledParamRef.current = true;
        navigation.setParams({ businessId: undefined });
        void loadCatalog(routeBusinessId);
        return;
      }
      if (justHandledParamRef.current) {
        justHandledParamRef.current = false;
        return;
      }
      void loadCatalog();
    }, [loadCatalog, navigation, routeBusinessId])
  );

  const openCreate = () => {
    setEditingItem(null);
    setCategoryName(selectedBiz?.type === 'CAFE' ? 'Issiq taomlar' : 'Asosiy');
    setName('');
    setDescription('');
    setPrice('');
    setUnit(selectedBiz?.type === 'CAFE' ? 'porsiya' : 'dona');
    setStockQty('');
    setImageUrl(null);
    setIsAvailable(true);
    setModalOpen(true);
  };

  const openEdit = (item: CatalogItem) => {
    setEditingItem(item);
    setCategoryName(item.categoryName);
    setName(item.name);
    setDescription(item.description);
    setPrice(String(item.price));
    setUnit(item.unit);
    setStockQty(item.stockQty !== null ? String(item.stockQty) : '');
    setImageUrl(item.imageUrl ?? null);
    setIsAvailable(item.isAvailable);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!selectedBiz) return;
    const numericPrice = Number.parseInt(price.replace(/\D/g, ''), 10);
    if (name.trim().length < 2 || !Number.isFinite(numericPrice)) {
      showToast('Nomi va narxini to‘g‘ri kiriting', 'error');
      return;
    }

    const parsedStock =
      stockQty.trim().length > 0
        ? Number.parseInt(stockQty.replace(/\D/g, ''), 10)
        : null;

    setSaving(true);
    try {
      const payload = {
        categoryName: categoryName.trim() || 'Asosiy',
        name: name.trim(),
        description: description.trim(),
        price: numericPrice,
        unit: unit.trim() || 'dona',
        stockQty: parsedStock,
        prepMinutes: 15,
        imageUrl,
        isAvailable,
      };
      if (editingItem) {
        await api.updatePartnerCatalogItem(
          selectedBiz.id,
          editingItem.id,
          payload
        );
        showToast('Yangilandi', 'success');
      } else {
        await api.createPartnerCatalogItem(selectedBiz.id, payload);
        showToast('Qo‘shildi', 'success');
      }
      setModalOpen(false);
      await loadCatalog(selectedBiz.id);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (item: CatalogItem) => {
    if (!selectedBiz) return;
    confirmAction({
      title: 'O‘chirish',
      message: `"${item.name}" ni o‘chirasizmi?`,
      confirmText: 'O‘chirish',
      onConfirm: async () => {
        try {
          await api.deletePartnerCatalogItem(selectedBiz.id, item.id);
          setItems((prev) => prev.filter((i) => i.id !== item.id));
          showToast('O‘chirildi', 'info');
          await loadCatalog(selectedBiz.id);
        } catch (err) {
          showToast((err as Error).message, 'error');
        }
      },
    });
  };

  const isCafe = selectedBiz?.type === 'CAFE';
  const inputStyle = [
    styles.input,
    {
      backgroundColor: colors.surfaceSubtle,
      color: colors.textPrimary,
    },
  ];

  return (
    <ScreenWrapper>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              {isCafe ? 'Kafe menyusi' : 'Do‘kon mahsulotlari'}
            </Text>
            {selectedBiz ? (
              <Text
                style={[styles.bizSubtitle, { color: colors.textSecondary }]}
                numberOfLines={1}
              >
                {selectedBiz.name} · {items.length} ta
              </Text>
            ) : null}
          </View>
          {selectedBiz ? (
            <PrimaryButton
              title="Qo‘shish"
              icon="add"
              compact
              onPress={openCreate}
            />
          ) : null}
        </View>

        {businesses.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabs}
          >
            {businesses.map((b) => {
              const active = selectedBiz?.id === b.id;
              return (
                <Pressable
                  key={b.id}
                  onPress={() => void loadCatalog(b.id)}
                  style={[
                    styles.tab,
                    {
                      backgroundColor: active
                        ? colors.activeChipBg
                        : colors.surface,
                      borderColor: active ? colors.activeChipBg : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.tabText,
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
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(i) => i.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
                platformShadow(1),
              ]}
            >
              <View
                style={[
                  styles.itemThumbBox,
                  {
                    backgroundColor: colors.tileBg,
                    borderColor: colors.border,
                  },
                ]}
              >
                <RemoteImage
                  uri={item.imageUrl}
                  style={styles.itemThumb}
                  fallback={
                    <Ionicons
                      name={isCafe ? 'restaurant-outline' : 'cube-outline'}
                      size={20}
                      color={colors.textTertiary}
                    />
                  }
                />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[styles.cat, { color: colors.textTertiary }]}>
                  {item.categoryName}
                </Text>
                <Text style={[styles.name, { color: colors.textPrimary }]}>
                  {item.name}
                </Text>
                <Text style={[styles.price, { color: colors.textSecondary }]}>
                  {formatSom(item.price)} / {item.unit}
                  {item.stockQty !== null ? ` · Qoldiq: ${item.stockQty}` : ''}
                </Text>
                <Text
                  style={[
                    styles.avail,
                    { color: item.isAvailable ? colors.success : colors.danger },
                  ]}
                >
                  {item.isAvailable ? 'Sotuvda bor' : 'Vaqtincha tugagan'}
                </Text>
              </View>
              <View style={styles.iconActions}>
                <Pressable onPress={() => openEdit(item)} hitSlop={8}>
                  <Ionicons
                    name="create-outline"
                    size={21}
                    color={colors.primary}
                  />
                </Pressable>
                <Pressable onPress={() => handleDelete(item)} hitSlop={8}>
                  <Ionicons
                    name="trash-outline"
                    size={21}
                    color={colors.danger}
                  />
                </Pressable>
              </View>
            </View>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="list-outline"
              title="Hozircha ro‘yxat bo‘sh"
              subtitle="Yuqoridagi Qo‘shish tugmasi orqali yangi band qo‘shing"
            />
          }
        />
      )}

      <Modal visible={modalOpen} animationType="slide" transparent>
        <View
          style={[styles.modalOverlay, { backgroundColor: colors.overlayBg }]}
        >
          <View
            style={[styles.modalCard, { backgroundColor: colors.surface }]}
          >
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              {editingItem
                ? 'Tahrirlash'
                : isCafe
                  ? 'Yangi taom / ichimlik'
                  : 'Yangi mahsulot'}
            </Text>

            <ScrollView contentContainerStyle={{ gap: 10 }}>
              <ImagePickerField
                scope="partner"
                aspect={[1, 1]}
                label={isCafe ? 'Taom / ichimlik rasmi' : 'Mahsulot rasmi'}
                value={imageUrl}
                onChange={setImageUrl}
                onUploadingChange={setImageUploading}
                placeholderIcon={isCafe ? 'restaurant-outline' : 'cube-outline'}
              />
              <TextInput
                value={categoryName}
                onChangeText={setCategoryName}
                placeholder="Kategoriya (masalan: Ichimliklar)"
                placeholderTextColor={colors.textTertiary}
                style={inputStyle}
              />
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Nomi"
                placeholderTextColor={colors.textTertiary}
                style={inputStyle}
              />
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder="Tavsifi"
                placeholderTextColor={colors.textTertiary}
                style={inputStyle}
              />
              <TextInput
                value={price}
                onChangeText={setPrice}
                placeholder="Narxi (so‘m)"
                placeholderTextColor={colors.textTertiary}
                keyboardType="numeric"
                style={inputStyle}
              />
              <TextInput
                value={unit}
                onChangeText={setUnit}
                placeholder="O‘lchov birligi (dona, porsiya, kg)"
                placeholderTextColor={colors.textTertiary}
                style={inputStyle}
              />
              {!isCafe ? (
                <TextInput
                  value={stockQty}
                  onChangeText={setStockQty}
                  placeholder="Ombor qoldig‘i (bo‘sh qoldirsangiz cheksiz)"
                  placeholderTextColor={colors.textTertiary}
                  keyboardType="numeric"
                  style={inputStyle}
                />
              ) : null}

              <View style={styles.switchRow}>
                <Text
                  style={[styles.switchLabel, { color: colors.textPrimary }]}
                >
                  Sotuvda mavjud
                </Text>
                <Switch value={isAvailable} onValueChange={setIsAvailable} />
              </View>
            </ScrollView>

            <View style={styles.modalActions}>
              <PrimaryButton
                title="Bekor qilish"
                variant="outline"
                onPress={() => setModalOpen(false)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                title={imageUploading ? 'Rasm yuklanmoqda...' : 'Saqlash'}
                onPress={() => void handleSave()}
                loading={saving}
                disabled={imageUploading}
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
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.6 },
  bizSubtitle: { fontSize: 13, fontWeight: '500', marginTop: 2 },
  tabs: { gap: 8 },
  tab: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.pill,
  },
  tabText: { fontSize: 13, fontWeight: '600' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 16, gap: 10, paddingBottom: Platform.OS === 'android' ? 24 : 112 },
  card: {
    flexDirection: 'row',
    borderRadius: 16,
    borderCurve: 'continuous',
    padding: 14,
    alignItems: 'center',
    gap: 12,
  },
  itemThumbBox: {
    width: 54,
    height: 54,
    borderRadius: 13,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  itemThumb: {
    width: 54,
    height: 54,
  },
  cat: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  name: { fontSize: 16, fontWeight: '600', letterSpacing: -0.2 },
  price: { fontSize: 14, fontWeight: '600', ...typography.tabular },
  avail: { fontSize: 11, fontWeight: '600' },
  iconActions: { gap: 14, paddingLeft: 8 },
  modalOverlay: { flex: 1, justifyContent: 'flex-end' },
  modalCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    maxHeight: '85%',
    gap: 14,
  },
  modalTitle: { fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  input: {
    height: 44,
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingHorizontal: 13,
    fontSize: 15,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  switchLabel: { fontSize: 14, fontWeight: '600' },
  modalActions: { flexDirection: 'row', gap: 10 },
});
