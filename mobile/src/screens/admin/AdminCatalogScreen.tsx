import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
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
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { formatSom } from '../../i18n/translations';
import { api } from '../../services/api';
import { platformShadow, radius } from '../../theme/tokens';
import { CatalogItem } from '../../types/models';
import { confirmAction } from '../../utils/confirmAction';

export function AdminCatalogScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { showToast } = useToast();
  const { colors } = useTheme();
  const businessId: string = route.params.businessId;
  const businessName: string = route.params.businessName || 'Katalog';

  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CatalogItem | null>(null);
  const [categoryName, setCategoryName] = useState('Asosiy');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [unit, setUnit] = useState('xizmat');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageUploading, setImageUploading] = useState(false);
  const [isAvailable, setIsAvailable] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    navigation.setOptions({ title: `${businessName} — Katalog` });
  }, [businessName, navigation]);

  const loadItems = useCallback(async () => {
    try {
      const res = await api.getAdminBusinessCatalog(businessId);
      setItems(res.items);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [businessId, showToast]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  const openCreate = () => {
    setEditing(null);
    setCategoryName('Asosiy');
    setName('');
    setDescription('');
    setPrice('');
    setUnit('xizmat');
    setImageUrl(null);
    setIsAvailable(true);
    setModalOpen(true);
  };

  const openEdit = (item: CatalogItem) => {
    setEditing(item);
    setCategoryName(item.categoryName);
    setName(item.name);
    setDescription(item.description);
    setPrice(String(item.price));
    setUnit(item.unit);
    setImageUrl(item.imageUrl ?? null);
    setIsAvailable(item.isAvailable);
    setModalOpen(true);
  };

  const handleSave = async () => {
    const numPrice = Number.parseInt(price.replace(/\D/g, ''), 10);
    if (name.trim().length < 2 || !Number.isFinite(numPrice)) {
      showToast('Nomi va narxini kiriting', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        categoryName: categoryName.trim() || 'Asosiy',
        name: name.trim(),
        description: description.trim(),
        price: numPrice,
        unit: unit.trim() || 'xizmat',
        prepMinutes: 30,
        imageUrl,
        isAvailable,
      };
      if (editing) {
        await api.updateAdminCatalogItem(businessId, editing.id, payload);
        showToast('Yangilandi', 'success');
      } else {
        await api.createAdminCatalogItem(businessId, payload);
        showToast('Qo‘shildi', 'success');
      }
      setModalOpen(false);
      await loadItems();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (item: CatalogItem) => {
    confirmAction({
      title: 'O‘chirish',
      message: `"${item.name}" ni o‘chirasizmi?`,
      confirmText: 'O‘chirish',
      onConfirm: async () => {
        try {
          await api.deleteAdminCatalogItem(businessId, item.id);
          setItems((prev) => prev.filter((i) => i.id !== item.id));
          showToast('O‘chirildi', 'info');
          await loadItems();
        } catch (err) {
          showToast((err as Error).message, 'error');
        }
      },
    });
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
    <ScreenWrapper edges={['left', 'right', 'bottom']}>
      <View style={styles.topBar}>
        <PrimaryButton title="+ Yangi band qo‘shish" onPress={openCreate} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.textPrimary} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(i) => i.id}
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
                style={[
                  styles.thumbBox,
                  {
                    backgroundColor: colors.tileBg,
                    borderColor: colors.border,
                  },
                ]}
              >
                <RemoteImage
                  uri={item.imageUrl}
                  style={styles.thumbImg}
                  fallback={
                    <Ionicons
                      name="pricetags-outline"
                      size={18}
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
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 14 }}>
                <Pressable onPress={() => openEdit(item)} hitSlop={8}>
                  <Ionicons name="create-outline" size={22} color={colors.info} />
                </Pressable>
                <Pressable onPress={() => handleDelete(item)} hitSlop={8}>
                  <Ionicons name="trash-outline" size={22} color={colors.danger} />
                </Pressable>
              </View>
            </View>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="pricetags-outline"
              title="Bandlar yo‘q"
              subtitle="Yangi xizmat tarifi yoki mahsulot qo‘shing"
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
              {editing ? 'Bandni tahrirlash' : 'Yangi band qo‘shish'}
            </Text>
            <ScrollView contentContainerStyle={{ gap: 10 }}>
              <ImagePickerField
                scope="admin"
                aspect={[1, 1]}
                label="Taom / mahsulot / xizmat rasmi"
                value={imageUrl}
                onChange={setImageUrl}
                onUploadingChange={setImageUploading}
              />
              <TextInput
                value={categoryName}
                onChangeText={setCategoryName}
                placeholder="Kategoriya"
                placeholderTextColor={colors.textTertiary}
                style={inputStyle}
              />
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Nomi (masalan: Soch turmagi)"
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
                placeholder="Birlik (xizmat, dona)"
                placeholderTextColor={colors.textTertiary}
                style={inputStyle}
              />
              <View style={styles.switchRow}>
                <Text style={[styles.switchLabel, { color: colors.textPrimary }]}>
                  Mavjud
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
  topBar: { padding: 16, paddingBottom: 8 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 16, paddingTop: 6, gap: 10, paddingBottom: 32 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderCurve: 'continuous',
    padding: 14,
    gap: 12,
  },
  thumbBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImg: {
    width: 48,
    height: 48,
  },
  cat: { fontSize: 11, fontWeight: '600', textTransform: 'uppercase' },
  name: { fontSize: 16, fontWeight: '600', letterSpacing: -0.2 },
  price: { fontSize: 14, fontWeight: '600' },
  modalOverlay: { flex: 1, justifyContent: 'flex-end' },
  modalCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    maxHeight: '88%',
    gap: 10,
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
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  switchLabel: { fontSize: 14, fontWeight: '700' },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
});
