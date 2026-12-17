import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import React, { useCallback, useEffect, useState } from 'react';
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
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';
import { platformShadow, radius, typography } from '../../theme/tokens';
import { Business, BusinessType, ServiceCategory } from '../../types/models';
import { getBusinessVisual } from '../../utils/businessVisuals';
import { confirmAction } from '../../utils/confirmAction';

const TYPE_FILTERS: Array<{ key: BusinessType | 'ALL'; label: string }> = [
  { key: 'ALL', label: 'Barchasi' },
  { key: 'SHOP', label: 'Do‘konlar' },
  { key: 'CAFE', label: 'Kafelar' },
  { key: 'SERVICE', label: 'Xizmatlar' },
];

export function AdminBusinessesScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { showToast } = useToast();
  const { colors } = useTheme();

  const initialFilter = route.params?.initialFilter as
    | (BusinessType | 'ALL')
    | undefined;
  const [filter, setFilter] = useState<BusinessType | 'ALL'>(
    initialFilter ?? 'ALL'
  );
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [serviceCats, setServiceCats] = useState<ServiceCategory[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Business | null>(null);
  const [type, setType] = useState<BusinessType>('SHOP');
  const [serviceCatId, setServiceCatId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('+99890');
  const [commissionRate, setCommissionRate] = useState('1');
  const [deliveryFee, setDeliveryFee] = useState('8000');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [telegramChatId, setTelegramChatId] = useState('');
  const [imageUploading, setImageUploading] = useState(false);
  const [isFeatured, setIsFeatured] = useState(false);
  const [createOwner, setCreateOwner] = useState(false);
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('+998');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(
    async (filterOverride?: BusinessType | 'ALL') => {
      const targetFilter = filterOverride ?? filter;
      try {
        const [bizRes, catRes] = await Promise.all([
          api.getAdminBusinesses(
            targetFilter === 'ALL' ? undefined : targetFilter
          ),
          api.getAdminServiceCategories(),
        ]);
        setBusinesses(bizRes.businesses);
        setServiceCats(catRes.categories);
      } catch (err) {
        showToast((err as Error).message, 'error');
      } finally {
        setLoading(false);
      }
    },
    [filter, showToast]
  );

  useEffect(() => {
    if (initialFilter) {
      setFilter(initialFilter);
      navigation.setParams({ initialFilter: undefined });
      void loadAll(initialFilter);
    }
  }, [initialFilter, loadAll, navigation]);

  useFocusEffect(
    useCallback(() => {
      void loadAll();
    }, [loadAll])
  );

  const openCreate = () => {
    setEditing(null);
    setType(filter === 'ALL' ? 'SHOP' : filter);
    setServiceCatId(serviceCats[0]?.id ?? null);
    setName('');
    setDescription('');
    setAddress('Toshkent sh.');
    setPhone('+99890');
    setCommissionRate(filter === 'CAFE' ? '10' : filter === 'SERVICE' ? '5' : '1');
    setDeliveryFee(filter === 'SERVICE' ? '0' : '8000');
    setImageUrl(null);
    setTelegramChatId('');
    setIsFeatured(false);
    setCreateOwner(false);
    setOwnerName('');
    setOwnerPhone('+998');
    setOwnerPassword('');
    setModalOpen(true);
  };

  const openEdit = (biz: Business) => {
    setEditing(biz);
    setType(biz.type);
    setServiceCatId(biz.serviceCategoryId);
    setName(biz.name);
    setDescription(biz.description);
    setAddress(biz.address);
    setPhone(biz.phone);
    setCommissionRate(String(biz.commissionRate ?? 1));
    setDeliveryFee(String(biz.deliveryFee));
    setImageUrl(biz.imageUrl ?? null);
    setTelegramChatId(biz.telegramChatId ?? '');
    setIsFeatured(Boolean(biz.isFeatured));
    setCreateOwner(false);
    setModalOpen(true);
  };

  const handleSave = async () => {
    const rate = Number.parseFloat(commissionRate.replace(',', '.'));
    const fee = Number.parseInt(deliveryFee.replace(/\D/g, ''), 10) || 0;

    if (name.trim().length < 2 || !Number.isFinite(rate) || rate < 0 || rate > 100) {
      showToast('Nomi va foiz stavkasini (0-100%) to‘g‘ri kiriting', 'error');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await api.updateAdminBusiness(editing.id, {
          name: name.trim(),
          description: description.trim(),
          address: address.trim(),
          phone: phone.trim(),
          commissionRate: rate,
          deliveryFee: fee,
          imageUrl,
          telegramChatId: telegramChatId.trim() || null,
          isFeatured,
          serviceCategoryId: type === 'SERVICE' ? serviceCatId : null,
        });
        showToast('Biznes yangilandi', 'success');
      } else {
        const ownerAccount =
          createOwner && (type === 'SHOP' || type === 'CAFE')
            ? {
                fullName: ownerName.trim(),
                phone: ownerPhone.trim(),
                password: ownerPassword,
              }
            : undefined;

        await api.createAdminBusiness({
          type,
          serviceCategoryId: type === 'SERVICE' ? serviceCatId : null,
          ownerAccount,
          name: name.trim(),
          description: description.trim(),
          address: address.trim(),
          phone: phone.trim(),
          commissionRate: rate,
          deliveryFee: fee,
          imageUrl,
          telegramChatId: telegramChatId.trim() || null,
          isFeatured,
          estimatedMinutes: 30,
          imageEmoji: type === 'CAFE' ? 'C' : type === 'SERVICE' ? 'S' : 'M',
          accentColor: '#EFF6FF',
        });
        showToast('Yangi biznes qo‘shildi', 'success');
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleFeatured = async (biz: Business) => {
    try {
      await api.updateAdminBusiness(biz.id, { isFeatured: !biz.isFeatured });
      showToast(
        !biz.isFeatured
          ? `"${biz.name}" asosiy sahifaga qo‘shildi`
          : `"${biz.name}" asosiy sahifadan olindi`,
        'info'
      );
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleDelete = (biz: Business) => {
    confirmAction({
      title: 'O‘chirish',
      message: `"${biz.name}" ni o‘chirasizmi?`,
      confirmText: 'O‘chirish',
      onConfirm: async () => {
        try {
          await api.deleteAdminBusiness(biz.id);
          setBusinesses((prev) => prev.filter((b) => b.id !== biz.id));
          showToast('Biznes o‘chirildi / faolsizlantirildi', 'info');
          await loadAll();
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
    <ScreenWrapper>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            Bizneslar va %
          </Text>
          <PrimaryButton
            title="Qo‘shish"
            icon="add"
            compact
            onPress={openCreate}
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {TYPE_FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => setFilter(f.key)}
                style={[
                  styles.chip,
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
          data={businesses}
          keyExtractor={(b) => b.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const visual = getBusinessVisual(item.type, colors);
            return (
              <View
                style={[
                  styles.card,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                  platformShadow(1),
                ]}
              >
                <Pressable
                  onPress={() =>
                    navigation.navigate('AdminCatalog', {
                      businessId: item.id,
                      businessName: item.name,
                    })
                  }
                  style={{ gap: 4 }}
                >
                  <View style={styles.topRow}>
                    <View
                      style={[styles.iconBox, { backgroundColor: visual.tintBg }]}
                    >
                      <RemoteImage
                        uri={item.imageUrl}
                        style={styles.iconThumb}
                        fallback={
                          <Ionicons
                            name={visual.icon}
                            size={18}
                            color={visual.tintFg}
                          />
                        }
                      />
                    </View>
                    <Text style={[styles.bizTitle, { color: colors.textPrimary }]}>
                      {item.name}
                    </Text>
                    <View
                      style={[
                        styles.commBadge,
                        { backgroundColor: colors.primarySoft },
                      ]}
                    >
                      <Text
                        style={[styles.commBadgeText, { color: colors.primary }]}
                      >
                        {item.commissionRate}% ulush
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.sub, { color: colors.textSecondary }]}>
                    {visual.label}
                    {item.serviceCategoryName
                      ? ` · ${item.serviceCategoryName}`
                      : ''}
                    {item.ownerName ? ` · Egasi: ${item.ownerName}` : ''}
                  </Text>
                  <Text style={[styles.addr, { color: colors.textTertiary }]}>
                    {item.address}
                  </Text>
                </Pressable>

                <View style={styles.featuredRow}>
                  <Pressable
                    onPress={() => void toggleFeatured(item)}
                    style={[
                      styles.featuredPill,
                      {
                        backgroundColor: item.isFeatured
                          ? colors.successSoft
                          : colors.background,
                        borderColor: item.isFeatured
                          ? colors.success
                          : colors.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name={item.isFeatured ? 'star' : 'star-outline'}
                      size={14}
                      color={
                        item.isFeatured ? colors.success : colors.textSecondary
                      }
                    />
                    <Text
                      style={[
                        styles.featuredPillText,
                        {
                          color: item.isFeatured
                            ? colors.success
                            : colors.textSecondary,
                        },
                      ]}
                    >
                      {item.isFeatured
                        ? 'Asosiy sahifada ko‘rinmoqda'
                        : 'Asosiy sahifaga chiqarish'}
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.btnRow}>
                  <PrimaryButton
                    title="Tahrirlash / %"
                    compact
                    variant="dark"
                    onPress={() => openEdit(item)}
                    style={{ flex: 1 }}
                  />
                  <PrimaryButton
                    title="Katalog"
                    compact
                    variant="primary"
                    onPress={() =>
                      navigation.navigate('AdminCatalog', {
                        businessId: item.id,
                        businessName: item.name,
                      })
                    }
                    style={{ flex: 1 }}
                  />
                  <PrimaryButton
                    title="O‘chirish"
                    compact
                    variant="danger"
                    onPress={() => handleDelete(item)}
                  />
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon="business-outline"
              title="Bizneslar topilmadi"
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
              {editing ? 'Biznes va % tahrirlash' : 'Yangi biznes qo‘shish'}
            </Text>

            <ScrollView contentContainerStyle={{ gap: 10 }}>
              {!editing ? (
                <View style={styles.typeRow}>
                  {(['SHOP', 'CAFE', 'SERVICE'] as BusinessType[]).map((bt) => {
                    const active = type === bt;
                    return (
                      <Pressable
                        key={bt}
                        onPress={() => {
                          setType(bt);
                          setCommissionRate(
                            bt === 'CAFE' ? '10' : bt === 'SERVICE' ? '5' : '1'
                          );
                        }}
                        style={[
                          styles.typeBtn,
                          {
                            backgroundColor: active
                              ? colors.primarySoft
                              : colors.background,
                            borderColor: active
                              ? colors.primary
                              : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.typeBtnText,
                            {
                              color: active
                                ? colors.primary
                                : colors.textSecondary,
                            },
                          ]}
                        >
                          {bt === 'SHOP'
                            ? 'Do‘kon'
                            : bt === 'CAFE'
                              ? 'Kafe'
                              : 'Xizmat'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              {type === 'SERVICE' && serviceCats.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 6 }}
                >
                  {serviceCats.map((sc) => {
                    const active = serviceCatId === sc.id;
                    return (
                      <Pressable
                        key={sc.id}
                        onPress={() => setServiceCatId(sc.id)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active
                              ? colors.activeChipBg
                              : colors.background,
                            borderColor: active
                              ? colors.activeChipBg
                              : colors.border,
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
                          {sc.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : null}

              <ImagePickerField
                scope="admin"
                aspect={[16, 9]}
                label="Biznes rasmi"
                value={imageUrl}
                onChange={setImageUrl}
                onUploadingChange={setImageUploading}
              />

              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Biznes nomi"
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
                value={address}
                onChangeText={setAddress}
                placeholder="Manzil"
                placeholderTextColor={colors.textTertiary}
                style={inputStyle}
              />
              <TextInput
                value={phone}
                onChangeText={setPhone}
                placeholder="Telefon (+998...)"
                placeholderTextColor={colors.textTertiary}
                style={inputStyle}
              />
              <TextInput
                value={telegramChatId}
                onChangeText={setTelegramChatId}
                placeholder="Telegram Chat ID (ixtiyoriy, buyurtma xabari uchun)"
                placeholderTextColor={colors.textTertiary}
                style={inputStyle}
              />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text
                    style={[styles.fieldLabel, { color: colors.textSecondary }]}
                  >
                    Tizim ulushi (%)
                  </Text>
                  <TextInput
                    value={commissionRate}
                    onChangeText={setCommissionRate}
                    keyboardType="decimal-pad"
                    placeholder="Masalan: 1"
                    placeholderTextColor={colors.textTertiary}
                    style={inputStyle}
                  />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text
                    style={[styles.fieldLabel, { color: colors.textSecondary }]}
                  >
                    Yetkazish (so‘m)
                  </Text>
                  <TextInput
                    value={deliveryFee}
                    onChangeText={setDeliveryFee}
                    keyboardType="numeric"
                    placeholder="8000"
                    placeholderTextColor={colors.textTertiary}
                    style={inputStyle}
                  />
                </View>
              </View>

              <View style={styles.switchRow}>
                <Text
                  style={[styles.switchLabel, { color: colors.textPrimary }]}
                >
                  Asosiy sahifada ko‘rsatish
                </Text>
                <Switch value={isFeatured} onValueChange={setIsFeatured} />
              </View>

              {!editing && (type === 'SHOP' || type === 'CAFE') ? (
                <View
                  style={[
                    styles.ownerBox,
                    { backgroundColor: colors.background },
                  ]}
                >
                  <Pressable
                    onPress={() => setCreateOwner((v) => !v)}
                    style={styles.ownerToggle}
                  >
                    <Ionicons
                      name={createOwner ? 'checkbox' : 'square-outline'}
                      size={18}
                      color={
                        createOwner ? colors.primary : colors.textSecondary
                      }
                    />
                    <Text
                      style={[
                        styles.ownerToggleText,
                        { color: colors.textPrimary },
                      ]}
                    >
                      Yangi sotuvchi / kafe hisobini birga yaratish
                    </Text>
                  </Pressable>
                  {createOwner ? (
                    <>
                      <TextInput
                        value={ownerName}
                        onChangeText={setOwnerName}
                        placeholder="Egasi ismi"
                        placeholderTextColor={colors.textTertiary}
                        style={inputStyle}
                      />
                      <TextInput
                        value={ownerPhone}
                        onChangeText={setOwnerPhone}
                        placeholder="Telefon (+99890...)"
                        placeholderTextColor={colors.textTertiary}
                        keyboardType="phone-pad"
                        style={inputStyle}
                      />
                      <TextInput
                        value={ownerPassword}
                        onChangeText={setOwnerPassword}
                        placeholder="Parol (kamida 6 belgi)"
                        placeholderTextColor={colors.textTertiary}
                        secureTextEntry
                        style={inputStyle}
                      />
                    </>
                  ) : null}
                </View>
              ) : null}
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
    justifyContent: 'space-between',
    alignItems: 'center',
  },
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
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 11,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  iconThumb: {
    width: 40,
    height: 40,
  },
  bizTitle: { flex: 1, fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  commBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  commBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    ...typography.tabular,
  },
  sub: { fontSize: 12, fontWeight: '600' },
  addr: { fontSize: 13 },
  featuredRow: { flexDirection: 'row', marginTop: 2 },
  featuredPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  featuredPillText: { fontSize: 12, fontWeight: '600' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  switchLabel: { fontSize: 14, fontWeight: '600' },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  modalOverlay: { flex: 1, justifyContent: 'flex-end' },
  modalCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    maxHeight: '88%',
    gap: 12,
  },
  modalTitle: { fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  typeRow: { flexDirection: 'row', gap: 8 },
  typeBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
  },
  typeBtnText: { fontSize: 13, fontWeight: '600' },
  fieldLabel: { fontSize: 12, fontWeight: '600' },
  input: {
    height: 44,
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingHorizontal: 13,
    fontSize: 15,
  },
  ownerBox: { padding: 12, borderRadius: radius.md, gap: 8 },
  ownerToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  ownerToggleText: { fontSize: 13, fontWeight: '600', flex: 1 },
  modalActions: { flexDirection: 'row', gap: 10 },
});
