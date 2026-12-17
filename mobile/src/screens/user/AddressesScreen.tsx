import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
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
import { useAddresses } from '../../context/AddressesContext';
import { useCart } from '../../context/CartContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { platformShadow, radius } from '../../theme/tokens';
import { UserAddress } from '../../types/models';
import { confirmAction } from '../../utils/confirmAction';
import { detectCurrentAddress } from '../../utils/locationHelper';

const LABEL_PRESETS = ['Uy', 'Ish', 'Boshqa'] as const;

export function AddressesScreen() {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const { setDeliveryAddress } = useCart();
  const {
    addresses,
    addAddress,
    updateAddress,
    removeAddress,
    setAsDefault,
  } = useAddresses();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UserAddress | null>(null);
  const [label, setLabel] = useState('Uy');
  const [addressLine, setAddressLine] = useState('');
  const [note, setNote] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [isDefault, setIsDefault] = useState(true);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setLabel('Uy');
    setAddressLine('');
    setNote('');
    setLatitude(null);
    setLongitude(null);
    setIsDefault(addresses.length === 0);
    setModalOpen(true);
  };

  const openEdit = (item: UserAddress) => {
    setEditing(item);
    setLabel(item.label);
    setAddressLine(item.addressLine);
    setNote(item.note);
    setLatitude(item.latitude);
    setLongitude(item.longitude);
    setIsDefault(item.isDefault);
    setModalOpen(true);
  };

  const handleDetectGps = async () => {
    setGpsLoading(true);
    try {
      const res = await detectCurrentAddress();
      if (!res.ok) {
        showToast(res.error, 'error');
        return;
      }
      setAddressLine(res.addressLine);
      setLatitude(res.latitude);
      setLongitude(res.longitude);
      showToast('Joriy joylashuv aniqlandi', 'success');
    } finally {
      setGpsLoading(false);
    }
  };

  const handleSave = async () => {
    if (addressLine.trim().length < 3) {
      showToast('Manzilni to‘liq kiriting', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        label: label.trim() || 'Uy',
        addressLine: addressLine.trim(),
        latitude,
        longitude,
        note: note.trim(),
        isDefault,
      };
      if (editing) {
        await updateAddress(editing.id, payload);
        showToast('Manzil yangilandi', 'success');
      } else {
        await addAddress(payload);
        showToast('Manzil saqlandi', 'success');
      }
      if (isDefault) {
        setDeliveryAddress(payload.addressLine);
      }
      setModalOpen(false);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSelectDefault = async (item: UserAddress) => {
    try {
      await setAsDefault(item.id);
      setDeliveryAddress(item.addressLine);
      showToast(`Asosiy manzil: ${item.label}`, 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleDelete = (item: UserAddress) => {
    confirmAction({
      title: 'Manzilni o‘chirish',
      message: `"${item.label}" manzilini o‘chirasizmi?`,
      confirmText: 'O‘chirish',
      onConfirm: async () => {
        try {
          await removeAddress(item.id);
          showToast('Manzil o‘chirildi', 'info');
        } catch (err) {
          showToast((err as Error).message, 'error');
        }
      },
    });
  };

  const inputStyle = [
    styles.input,
    {
      backgroundColor: colors.surfaceSubtle,
      color: colors.textPrimary,
    },
  ];

  return (
    <ScreenWrapper edges={['left', 'right', 'bottom']}>
      <View style={styles.topBar}>
        <Text style={[styles.hint, { color: colors.textSecondary }]}>
          Tezkor yetkazish uchun saqlangan manzillar
        </Text>
        <PrimaryButton
          title="+ Qo‘shish"
          onPress={openCreate}
          style={{ paddingHorizontal: 14, minHeight: 38 }}
        />
      </View>

      <FlatList
        data={addresses}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => void handleSelectDefault(item)}
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
              },
              platformShadow(1),
            ]}
          >
            <View style={styles.cardTop}>
              <View style={styles.labelRow}>
                <Ionicons
                  name={
                    item.label === 'Uy'
                      ? 'home-outline'
                      : item.label === 'Ish'
                        ? 'briefcase-outline'
                        : 'location-outline'
                  }
                  size={17}
                  color={item.isDefault ? colors.primary : colors.textPrimary}
                />
                <Text style={[styles.labelTitle, { color: colors.textPrimary }]}>
                  {item.label}
                </Text>
                {item.isDefault ? (
                  <View
                    style={[
                      styles.defaultBadge,
                      { backgroundColor: colors.primarySoft },
                    ]}
                  >
                    <Text
                      style={[styles.defaultText, { color: colors.primary }]}
                    >
                      Asosiy
                    </Text>
                  </View>
                ) : null}
              </View>
              {item.latitude !== null ? (
                <Ionicons
                  name="navigate-circle-outline"
                  size={18}
                  color={colors.success}
                />
              ) : null}
            </View>

            <Text style={[styles.addrLine, { color: colors.textPrimary }]}>
              {item.addressLine}
            </Text>
            {item.note ? (
              <Text style={[styles.noteLine, { color: colors.textSecondary }]}>
                Mo‘ljal: {item.note}
              </Text>
            ) : null}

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
          </Pressable>
        )}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <EmptyState
            icon="location-outline"
            title="Hali saqlangan manzillar yo‘q"
            subtitle="GPS orqali yoki qo‘lda uy/ish manzilingizni saqlab qo‘ying"
          />
        }
      />

      <Modal visible={modalOpen} animationType="slide" transparent>
        <View
          style={[styles.modalOverlay, { backgroundColor: colors.overlayBg }]}
        >
          <View
            style={[styles.modalCard, { backgroundColor: colors.surface }]}
          >
            <View
              style={[
                styles.grabber,
                { backgroundColor: colors.borderStrong },
              ]}
            />
            <ScrollView
              contentContainerStyle={{ gap: 10 }}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                {editing ? 'Manzilni tahrirlash' : 'Yangi manzil'}
              </Text>

              <View style={styles.presetRow}>
                {LABEL_PRESETS.map((p) => {
                  const active = label === p;
                  return (
                    <Pressable
                      key={p}
                      onPress={() => setLabel(p)}
                      style={[
                        styles.presetChip,
                        {
                          backgroundColor: active
                            ? colors.activeChipBg
                            : colors.surfaceSubtle,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.presetText,
                          {
                            color: active
                              ? colors.activeChipText
                              : colors.textPrimary,
                          },
                        ]}
                      >
                        {p}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <TextInput
                value={label}
                onChangeText={setLabel}
                placeholder="Manzil nomi (masalan: Uy)"
                placeholderTextColor={colors.textTertiary}
                style={inputStyle}
              />

              <PrimaryButton
                title={
                  gpsLoading
                    ? 'Joylashuv aniqlanmoqda...'
                    : 'Joriy joylashuvim (GPS)'
                }
                variant="outline"
                icon="navigate-outline"
                onPress={() => void handleDetectGps()}
                loading={gpsLoading}
              />

              <TextInput
                value={addressLine}
                onChangeText={setAddressLine}
                placeholder="Ko‘cha, mikrorayon, uy raqami"
                placeholderTextColor={colors.textTertiary}
                style={inputStyle}
              />

              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="Mo‘ljal, kirish, qavat (ixtiyoriy)"
                placeholderTextColor={colors.textTertiary}
                style={inputStyle}
              />

              <View style={styles.switchRow}>
                <Text
                  style={[styles.switchLabel, { color: colors.textPrimary }]}
                >
                  Asosiy manzil sifatida belgilash
                </Text>
                <Switch value={isDefault} onValueChange={setIsDefault} />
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
  listContent: { padding: 16, paddingTop: 6, gap: 12 },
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
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  labelTitle: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  defaultBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  defaultText: { fontSize: 11, fontWeight: '600' },
  addrLine: { fontSize: 14, fontWeight: '500', lineHeight: 20 },
  noteLine: { fontSize: 13 },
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
    paddingTop: 10,
    maxHeight: '88%',
    gap: 12,
  },
  grabber: {
    width: 36,
    height: 5,
    borderRadius: 2.5,
    alignSelf: 'center',
    marginBottom: 2,
  },
  modalTitle: { fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  presetRow: { flexDirection: 'row', gap: 8 },
  presetChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radius.pill,
    alignItems: 'center',
  },
  presetText: { fontSize: 13, fontWeight: '600' },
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
    paddingVertical: 4,
  },
  switchLabel: { fontSize: 14, fontWeight: '500' },
  modalActions: { flexDirection: 'row', gap: 10 },
});
