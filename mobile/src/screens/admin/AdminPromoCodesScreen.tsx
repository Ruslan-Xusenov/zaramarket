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
import { formatSom } from '../../i18n/translations';
import { api } from '../../services/api';
import { platformShadow, radius, typography } from '../../theme/tokens';
import { DiscountType, PromoCodeDto } from '../../types/models';
import { confirmAction } from '../../utils/confirmAction';

export function AdminPromoCodesScreen() {
  const { showToast } = useToast();
  const { colors } = useTheme();

  const [promoCodes, setPromoCodes] = useState<PromoCodeDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PromoCodeDto | null>(null);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [discountType, setDiscountType] = useState<DiscountType>('PERCENT');
  const [discountValue, setDiscountValue] = useState('10');
  const [minOrderAmount, setMinOrderAmount] = useState('0');
  const [maxDiscountAmount, setMaxDiscountAmount] = useState('');
  const [usageLimit, setUsageLimit] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const res = await api.getAdminPromoCodes();
      setPromoCodes(res.promoCodes);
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
    setCode('');
    setTitle('');
    setDiscountType('PERCENT');
    setDiscountValue('10');
    setMinOrderAmount('0');
    setMaxDiscountAmount('');
    setUsageLimit('');
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (item: PromoCodeDto) => {
    setEditing(item);
    setCode(item.code);
    setTitle(item.title);
    setDiscountType(item.discountType);
    setDiscountValue(String(item.discountValue));
    setMinOrderAmount(String(item.minOrderAmount));
    setMaxDiscountAmount(
      item.maxDiscountAmount !== null ? String(item.maxDiscountAmount) : ''
    );
    setUsageLimit(item.usageLimit !== null ? String(item.usageLimit) : '');
    setIsActive(item.isActive);
    setModalOpen(true);
  };

  const handleSave = async () => {
    const cleanCode = code.trim().toUpperCase();
    const val = Number.parseFloat(discountValue.replace(',', '.'));
    const minOrd = Number.parseInt(minOrderAmount.replace(/\D/g, ''), 10) || 0;
    const maxDisc = maxDiscountAmount.trim()
      ? Number.parseInt(maxDiscountAmount.replace(/\D/g, ''), 10) || null
      : null;
    const limit = usageLimit.trim()
      ? Number.parseInt(usageLimit.replace(/\D/g, ''), 10) || null
      : null;

    if (!editing && cleanCode.length < 3) {
      showToast('Promokod kamida 3 ta belgidan iborat bo‘lsin', 'error');
      return;
    }
    if (title.trim().length < 2) {
      showToast('Chegirma nomini kiriting', 'error');
      return;
    }
    if (!Number.isFinite(val) || val <= 0) {
      showToast('Chegirma miqdorini to‘g‘ri kiriting', 'error');
      return;
    }
    if (discountType === 'PERCENT' && val > 100) {
      showToast('Foizli chegirma 100% dan oshmasligi kerak', 'error');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await api.updateAdminPromoCode(editing.id, {
          title: title.trim(),
          discountType,
          discountValue: val,
          minOrderAmount: minOrd,
          maxDiscountAmount: discountType === 'PERCENT' ? maxDisc : null,
          usageLimit: limit,
          isActive,
        });
        showToast('Promokod yangilandi', 'success');
      } else {
        await api.createAdminPromoCode({
          code: cleanCode,
          title: title.trim(),
          discountType,
          discountValue: val,
          minOrderAmount: minOrd,
          maxDiscountAmount: discountType === 'PERCENT' ? maxDisc : null,
          usageLimit: limit,
          isActive,
        });
        showToast('Yangi promokod yaratildi', 'success');
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: PromoCodeDto, nextActive: boolean) => {
    try {
      await api.updateAdminPromoCode(item.id, { isActive: nextActive });
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleDelete = (item: PromoCodeDto) => {
    confirmAction({
      title: 'Promokodni o‘chirish',
      message: `"${item.code}" promokodini o‘chirishga ishonchingiz komilmi?`,
      confirmText: 'O‘chirish',
      onConfirm: async () => {
        try {
          await api.deleteAdminPromoCode(item.id);
          showToast('Promokod o‘chirildi', 'info');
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
    <ScreenWrapper edges={['left', 'right', 'bottom']}>
      <View style={styles.topBar}>
        <Text style={[styles.hint, { color: colors.textSecondary }]}>
          Mijozlar savatda kiritadigan promokodlar
        </Text>
        <PrimaryButton
          title="+ Yangi"
          onPress={openCreate}
          style={{ paddingHorizontal: 14, minHeight: 38 }}
        />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={promoCodes}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
                platformShadow(1),
              ]}
            >
              <View style={styles.cardTop}>
                <View style={styles.codeRow}>
                  <View
                    style={[
                      styles.codePill,
                      { backgroundColor: colors.primarySoft },
                    ]}
                  >
                    <Text style={[styles.codeText, { color: colors.primary }]}>
                      {item.code}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor: item.isActive
                          ? colors.successSoft
                          : colors.surfaceSubtle,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        {
                          color: item.isActive
                            ? colors.success
                            : colors.textTertiary,
                        },
                      ]}
                    >
                      {item.isActive ? 'Faol' : 'Nofaol'}
                    </Text>
                  </View>
                </View>

                <Switch
                  value={item.isActive}
                  onValueChange={(v) => void handleToggleActive(item, v)}
                  trackColor={{ true: colors.success, false: colors.border }}
                />
              </View>

              <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
                {item.title}
              </Text>
              <Text style={[styles.metaLine, { color: colors.textSecondary }]}>
                Chegirma:{' '}
                {item.discountType === 'PERCENT'
                  ? `${item.discountValue}%`
                  : formatSom(item.discountValue)}
                {item.minOrderAmount > 0
                  ? ` · Min: ${formatSom(item.minOrderAmount)}`
                  : ''}
                {item.maxDiscountAmount
                  ? ` · Maks: ${formatSom(item.maxDiscountAmount)}`
                  : ''}
              </Text>
              <Text style={[styles.metaLine, { color: colors.textTertiary }]}>
                Ishlatilgan: {item.usedCount}
                {item.usageLimit ? ` / ${item.usageLimit}` : ' ta'}
              </Text>

              <View
                style={[styles.cardActions, { borderTopColor: colors.border }]}
              >
                <Pressable
                  onPress={() => openEdit(item)}
                  style={styles.actionBtn}
                >
                  <Ionicons
                    name="create-outline"
                    size={16}
                    color={colors.primary}
                  />
                  <Text style={[styles.actionText, { color: colors.primary }]}>
                    Tahrirlash
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => handleDelete(item)}
                  style={styles.actionBtn}
                >
                  <Ionicons
                    name="trash-outline"
                    size={16}
                    color={colors.danger}
                  />
                  <Text style={[styles.actionText, { color: colors.danger }]}>
                    O‘chirish
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <EmptyState
              icon="pricetag-outline"
              title="Hali promokodlar yo‘q"
              subtitle="Yangi mijozlarni jalb qilish uchun + Yangi tugmasini bosing"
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
            <ScrollView
              contentContainerStyle={{ gap: 10 }}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                {editing ? `Tahrirlash: ${editing.code}` : 'Yangi promokod'}
              </Text>

              {!editing ? (
                <TextInput
                  value={code}
                  onChangeText={setCode}
                  placeholder="Promokod (masalan: ZARA10)"
                  autoCapitalize="characters"
                  placeholderTextColor={colors.textTertiary}
                  style={inputStyle}
                />
              ) : null}

              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="Sarlavha (masalan: Birinchi buyurtmaga 10%)"
                placeholderTextColor={colors.textTertiary}
                style={inputStyle}
              />

              <View style={styles.typeRow}>
                {(
                  [
                    { key: 'PERCENT', label: 'Foiz (%)' },
                    { key: 'FIXED', label: 'Summa (so‘m)' },
                  ] as const
                ).map((opt) => {
                  const active = discountType === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => setDiscountType(opt.key)}
                      style={[
                        styles.typeChip,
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
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text
                    style={[styles.fieldLabel, { color: colors.textSecondary }]}
                  >
                    {discountType === 'PERCENT'
                      ? 'Foiz (%)'
                      : 'Chegirma (so‘m)'}
                  </Text>
                  <TextInput
                    value={discountValue}
                    onChangeText={setDiscountValue}
                    keyboardType="numeric"
                    placeholder={discountType === 'PERCENT' ? '10' : '15000'}
                    placeholderTextColor={colors.textTertiary}
                    style={inputStyle}
                  />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text
                    style={[styles.fieldLabel, { color: colors.textSecondary }]}
                  >
                    Min. buyurtma (so‘m)
                  </Text>
                  <TextInput
                    value={minOrderAmount}
                    onChangeText={setMinOrderAmount}
                    keyboardType="numeric"
                    placeholder="0"
                    placeholderTextColor={colors.textTertiary}
                    style={inputStyle}
                  />
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                {discountType === 'PERCENT' ? (
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text
                      style={[
                        styles.fieldLabel,
                        { color: colors.textSecondary },
                      ]}
                    >
                      Maks. chegirma (ixtiyoriy)
                    </Text>
                    <TextInput
                      value={maxDiscountAmount}
                      onChangeText={setMaxDiscountAmount}
                      keyboardType="numeric"
                      placeholder="30000"
                      placeholderTextColor={colors.textTertiary}
                      style={inputStyle}
                    />
                  </View>
                ) : null}
                <View style={{ flex: 1, gap: 4 }}>
                  <Text
                    style={[styles.fieldLabel, { color: colors.textSecondary }]}
                  >
                    Limit (ixtiyoriy)
                  </Text>
                  <TextInput
                    value={usageLimit}
                    onChangeText={setUsageLimit}
                    keyboardType="numeric"
                    placeholder="100"
                    placeholderTextColor={colors.textTertiary}
                    style={inputStyle}
                  />
                </View>
              </View>

              <View style={styles.switchRow}>
                <Text
                  style={[styles.switchLabel, { color: colors.textPrimary }]}
                >
                  Promokod faol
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
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 12,
  },
  hint: { flex: 1, fontSize: 13 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 16, paddingTop: 6, gap: 12, paddingBottom: 32 },
  card: {
    borderRadius: 18,
    borderCurve: 'continuous',
    padding: 16,
    gap: 8,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  codePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  codeText: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  statusText: { fontSize: 11, fontWeight: '600' },
  cardTitle: { fontSize: 16, fontWeight: '600', letterSpacing: -0.2 },
  metaLine: { fontSize: 13, ...typography.tabular },
  cardActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    marginTop: 2,
  },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionText: { fontSize: 13, fontWeight: '600' },
  modalOverlay: { flex: 1, justifyContent: 'flex-end' },
  modalCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    maxHeight: '85%',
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
  fieldLabel: { fontSize: 12, fontWeight: '600' },
  typeRow: { flexDirection: 'row', gap: 8 },
  typeChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
  },
  typeText: { fontSize: 13, fontWeight: '600' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  switchLabel: { fontSize: 14, fontWeight: '500' },
  modalActions: { flexDirection: 'row', gap: 10 },
});
