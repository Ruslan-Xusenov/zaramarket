import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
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
import { PrimaryButton } from '../../components/PrimaryButton';
import { ScreenWrapper } from '../../components/ScreenWrapper';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';
import { platformShadow, radius } from '../../theme/tokens';
import {
  Business,
  Promotion,
  PromotionKind,
  PromotionTone,
} from '../../types/models';
import { confirmAction } from '../../utils/confirmAction';

const TONES: Array<{ key: PromotionTone; label: string }> = [
  { key: 'cobalt', label: 'Ko‘k' },
  { key: 'emerald', label: 'Yashil' },
  { key: 'amber', label: 'Sariq' },
  { key: 'slate', label: 'Neytral' },
];

export function AdminPromotionsScreen() {
  const { showToast } = useToast();
  const { colors } = useTheme();

  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Promotion | null>(null);
  const [kind, setKind] = useState<PromotionKind>('PROMO');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [badgeText, setBadgeText] = useState('AKSIYA');
  const [businessId, setBusinessId] = useState<string | null>(null);
  const [accentTone, setAccentTone] = useState<PromotionTone>('cobalt');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [promoRes, bizRes] = await Promise.all([
        api.getAdminPromotions(),
        api.getAdminBusinesses(),
      ]);
      setPromotions(promoRes.promotions);
      setBusinesses(bizRes.businesses);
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

  const openCreate = () => {
    setEditing(null);
    setKind('PROMO');
    setTitle('');
    setSubtitle('');
    setBadgeText('AKSIYA');
    setBusinessId(businesses[0]?.id ?? null);
    setAccentTone('cobalt');
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (promo: Promotion) => {
    setEditing(promo);
    setKind(promo.kind);
    setTitle(promo.title);
    setSubtitle(promo.subtitle);
    setBadgeText(promo.badgeText);
    setBusinessId(promo.businessId);
    setAccentTone(promo.accentTone);
    setIsActive(promo.isActive);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (title.trim().length < 2) {
      showToast('Sarlavhani kiriting', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        kind,
        title: title.trim(),
        subtitle: subtitle.trim(),
        badgeText:
          badgeText.trim() || (kind === 'PROMO' ? 'AKSIYA' : 'YANGILIK'),
        businessId,
        accentTone,
        isActive,
      };
      if (editing) {
        await api.updateAdminPromotion(editing.id, payload);
        showToast('Yangilandi', 'success');
      } else {
        await api.createAdminPromotion(payload);
        showToast('Qo‘shildi', 'success');
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (promo: Promotion) => {
    confirmAction({
      title: 'O‘chirish',
      message: `"${promo.title}" ni o‘chirasizmi?`,
      confirmText: 'O‘chirish',
      onConfirm: async () => {
        try {
          await api.deleteAdminPromotion(promo.id);
          setPromotions((prev) => prev.filter((p) => p.id !== promo.id));
          showToast('Aksiya o‘chirildi', 'info');
          await loadAll();
        } catch (err) {
          showToast((err as Error).message, 'error');
        }
      },
    });
  };

  const handleToggleActive = async (promo: Promotion) => {
    const nextActive = !promo.isActive;
    try {
      await api.updateAdminPromotion(promo.id, { isActive: nextActive });
      setPromotions((prev) =>
        prev.map((p) =>
          p.id === promo.id ? { ...p, isActive: nextActive } : p
        )
      );
      showToast(
        nextActive
          ? 'Aksiya foydalanuvchilarga ko‘rsatildi'
          : 'Aksiya vaqtincha yashirildi',
        'info'
      );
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
    <ScreenWrapper edges={['left', 'right', 'bottom']}>
      <View style={styles.topBar}>
        <PrimaryButton
          title="Yangi aksiya / yangilik"
          icon="add"
          onPress={openCreate}
        />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={promotions}
          keyExtractor={(p) => p.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
                platformShadow(1),
              ]}
            >
              <View style={styles.cardTop}>
                <View
                  style={[styles.badge, { backgroundColor: colors.primarySoft }]}
                >
                  <Text style={[styles.badgeText, { color: colors.primary }]}>
                    {item.badgeText ||
                      (item.kind === 'PROMO' ? 'AKSIYA' : 'YANGILIK')}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text
                    style={[
                      styles.statusText,
                      { color: item.isActive ? colors.success : colors.danger },
                    ]}
                  >
                    {item.isActive ? 'Faol' : 'Yashirilgan'}
                  </Text>
                  <Switch
                    value={item.isActive}
                    onValueChange={() => void handleToggleActive(item)}
                  />
                </View>
              </View>

              <Text style={[styles.title, { color: colors.textPrimary }]}>
                {item.title}
              </Text>
              {item.subtitle ? (
                <Text style={[styles.sub, { color: colors.textSecondary }]}>
                  {item.subtitle}
                </Text>
              ) : null}
              {item.businessName ? (
                <Text style={[styles.bizRef, { color: colors.primary }]}>
                  Bog‘langan biznes: {item.businessName}
                </Text>
              ) : null}

              <View style={styles.actions}>
                <PrimaryButton
                  title="Tahrirlash"
                  compact
                  variant="dark"
                  onPress={() => openEdit(item)}
                  style={{ flex: 1 }}
                />
                <Pressable
                  onPress={() => handleDelete(item)}
                  style={[
                    styles.delBtn,
                    { backgroundColor: colors.dangerSoft },
                  ]}
                >
                  <Ionicons
                    name="trash-outline"
                    size={18}
                    color={colors.danger}
                  />
                </Pressable>
              </View>
            </View>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="megaphone-outline"
              title="Hali yangilik yoki aksiya yo‘q"
              subtitle="Asosiy sahifada chiqadigan aksiyalarni shu yerdan qo‘shing"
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
              {editing ? 'Tahrirlash' : 'Yangi yangilik / aksiya'}
            </Text>

            <ScrollView contentContainerStyle={{ gap: 10 }}>
              <View style={styles.typeRow}>
                {(
                  [
                    { key: 'PROMO', label: 'Aksiya' },
                    { key: 'NEWS', label: 'Yangilik' },
                  ] as const
                ).map((opt) => {
                  const active = kind === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => {
                        setKind(opt.key);
                        if (!editing) {
                          setBadgeText(
                            opt.key === 'PROMO' ? 'AKSIYA' : 'YANGILIK'
                          );
                        }
                      }}
                      style={[
                        styles.typeBtn,
                        {
                          backgroundColor: active
                            ? colors.primarySoft
                            : colors.background,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.typeText,
                          {
                            color: active
                              ? colors.primary
                              : colors.textSecondary,
                          },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <TextInput
                value={badgeText}
                onChangeText={setBadgeText}
                placeholder="Belgi (masalan: AKSIYA, -15%, YANGILIK)"
                placeholderTextColor={colors.textTertiary}
                style={inputStyle}
              />
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="Sarlavha"
                placeholderTextColor={colors.textTertiary}
                style={inputStyle}
              />
              <TextInput
                value={subtitle}
                onChangeText={setSubtitle}
                placeholder="Qisqacha matn"
                placeholderTextColor={colors.textTertiary}
                style={inputStyle}
              />

              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                Rang uslubi
              </Text>
              <View style={styles.typeRow}>
                {TONES.map((tn) => {
                  const active = accentTone === tn.key;
                  return (
                    <Pressable
                      key={tn.key}
                      onPress={() => setAccentTone(tn.key)}
                      style={[
                        styles.typeBtn,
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
                          styles.typeText,
                          {
                            color: active
                              ? colors.activeChipText
                              : colors.textPrimary,
                          },
                        ]}
                      >
                        {tn.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                Bog‘lanadigan do‘kon / kafe / xizmat (ixtiyoriy)
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6 }}
              >
                <Pressable
                  onPress={() => setBusinessId(null)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor:
                        businessId === null
                          ? colors.activeChipBg
                          : colors.background,
                      borderColor:
                        businessId === null
                          ? colors.activeChipBg
                          : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '600',
                      color:
                        businessId === null
                          ? colors.activeChipText
                          : colors.textPrimary,
                    }}
                  >
                    Bog‘lanmagan
                  </Text>
                </Pressable>
                {businesses.map((b) => {
                  const active = businessId === b.id;
                  return (
                    <Pressable
                      key={b.id}
                      onPress={() => setBusinessId(b.id)}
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
                        style={{
                          fontSize: 12,
                          fontWeight: '600',
                          color: active
                            ? colors.activeChipText
                            : colors.textPrimary,
                        }}
                      >
                        {b.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <View style={styles.switchRow}>
                <Text
                  style={[styles.switchLabel, { color: colors.textPrimary }]}
                >
                  Asosiy sahifada ko‘rsatish
                </Text>
                <Switch value={isActive} onValueChange={setIsActive} />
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
                title="Saqlash"
                onPress={() => void handleSave()}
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
  topBar: { padding: 16, paddingBottom: 8 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 16, paddingTop: 6, gap: 12, paddingBottom: 32 },
  card: {
    borderRadius: 18,
    borderCurve: 'continuous',
    padding: 16,
    gap: 6,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: radius.pill },
  badgeText: { fontSize: 11, fontWeight: '700' },
  statusText: { fontSize: 11, fontWeight: '600' },
  title: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  sub: { fontSize: 13, lineHeight: 18 },
  bizRef: { fontSize: 12, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  delBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
    paddingVertical: 9,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
  },
  typeText: { fontSize: 13, fontWeight: '600' },
  fieldLabel: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  input: {
    height: 44,
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingHorizontal: 13,
    fontSize: 15,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: radius.pill,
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
