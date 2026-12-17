import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ImagePickerField } from '../../components/ImagePickerField';
import { PrimaryButton } from '../../components/PrimaryButton';
import { RemoteImage } from '../../components/RemoteImage';
import { ScreenWrapper } from '../../components/ScreenWrapper';
import { SystemDebtCard } from '../../components/SystemDebtCard';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { formatSom } from '../../i18n/translations';
import { api } from '../../services/api';
import { ApiError } from '../../services/apiClient';
import { platformShadow, radius, typography } from '../../theme/tokens';
import { PartnerDashboardResponse } from '../../types/models';
import { getBusinessVisual } from '../../utils/businessVisuals';

export function PartnerDashboardScreen() {
  const navigation = useNavigation<any>();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { colors } = useTheme();

  const [selectedBizId, setSelectedBizId] = useState<string | undefined>(
    undefined
  );
  const selectedBizIdRef = useRef<string | undefined>(undefined);
  const [data, setData] = useState<PartnerDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [draftImageUrl, setDraftImageUrl] = useState<string | null>(null);
  const [savingPhoto, setSavingPhoto] = useState(false);
  const [telegramModalOpen, setTelegramModalOpen] = useState(false);
  const [draftTelegramId, setDraftTelegramId] = useState('');
  const [savingTelegram, setSavingTelegram] = useState(false);

  const loadDashboard = useCallback(
    async (bizId?: string) => {
      if (!user || (user.role !== 'SELLER' && user.role !== 'CAFE')) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      try {
        const res = await api.getPartnerDashboard(bizId);
        setData(res);
        if (!bizId && res.selectedBusiness) {
          selectedBizIdRef.current = res.selectedBusiness.id;
          setSelectedBizId(res.selectedBusiness.id);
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

  useFocusEffect(
    useCallback(() => {
      void loadDashboard(selectedBizIdRef.current);
    }, [loadDashboard])
  );

  const handleToggleOpen = async (nextOpen: boolean) => {
    if (!data?.selectedBusiness) return;
    try {
      await api.toggleBusinessOpen(data.selectedBusiness.id, nextOpen);
      showToast(
        nextOpen ? 'Biznes ochildi' : 'Biznes vaqtincha yopildi',
        'info'
      );
      void loadDashboard(data.selectedBusiness.id);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const openPhotoModal = () => {
    if (!data?.selectedBusiness) return;
    setDraftImageUrl(data.selectedBusiness.imageUrl ?? null);
    setPhotoModalOpen(true);
  };

  const handleAutoSavePhoto = async (nextUrl: string | null) => {
    setDraftImageUrl(nextUrl);
    if (!data?.selectedBusiness) return;
    setSavingPhoto(true);
    try {
      const updated = await api.updatePartnerBusiness(
        data.selectedBusiness.id,
        { imageUrl: nextUrl }
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              selectedBusiness: updated.business,
              businesses: prev.businesses.map((b) =>
                b.id === updated.business.id ? updated.business : b
              ),
            }
          : prev
      );
      showToast(
        nextUrl ? 'Biznes rasmi saqlandi' : 'Biznes rasmi o‘chirildi',
        'success'
      );
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSavingPhoto(false);
    }
  };

  const handleSavePhoto = async () => {
    await handleAutoSavePhoto(draftImageUrl);
    setPhotoModalOpen(false);
  };

  const openTelegramModal = () => {
    if (!data?.selectedBusiness) return;
    setDraftTelegramId(data.selectedBusiness.telegramChatId ?? '');
    setTelegramModalOpen(true);
  };

  const handleSaveTelegram = async () => {
    if (!data?.selectedBusiness) return;
    setSavingTelegram(true);
    try {
      const cleaned = draftTelegramId.trim() || null;
      const updated = await api.updatePartnerBusiness(
        data.selectedBusiness.id,
        { telegramChatId: cleaned }
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              selectedBusiness: updated.business,
              businesses: prev.businesses.map((b) =>
                b.id === updated.business.id ? updated.business : b
              ),
            }
          : prev
      );
      setTelegramModalOpen(false);
      showToast(
        cleaned
          ? 'Telegram xabarnoma ulandi'
          : 'Telegram xabarnoma o‘chirildi',
        'success'
      );
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSavingTelegram(false);
    }
  };

  if (loading) {
    return (
      <ScreenWrapper>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </ScreenWrapper>
    );
  }

  const biz = data?.selectedBusiness;
  const visual = biz ? getBusinessVisual(biz.type, colors) : null;
  const cardStyle = {
    backgroundColor: colors.surface,
    borderColor: colors.border,
  };

  return (
    <ScreenWrapper>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadDashboard(selectedBizId);
            }}
          />
        }
      >
        <Text style={[styles.title, { color: colors.textPrimary }]}>
          Hamkor kabineti
        </Text>

        {data && data.businesses.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.bizTabs}
          >
            {data.businesses.map((b) => {
              const active = biz?.id === b.id;
              return (
                <Pressable
                  key={b.id}
                  onPress={() => {
                    selectedBizIdRef.current = b.id;
                    setSelectedBizId(b.id);
                    void loadDashboard(b.id);
                  }}
                  style={[
                    styles.bizTab,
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
                      styles.bizTabText,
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

        {biz && data?.debtSummary && visual ? (
          <>
            <View style={[styles.statusCard, cardStyle, platformShadow(1)]}>
              <Pressable
                onPress={openPhotoModal}
                style={[styles.bizIconBox, { backgroundColor: visual.tintBg }]}
              >
                <RemoteImage
                  uri={biz.imageUrl}
                  style={styles.bizThumb}
                  fallback={
                    <Ionicons
                      name={visual.icon}
                      size={22}
                      color={visual.tintFg}
                    />
                  }
                />
              </Pressable>
              <View style={{ flex: 1 }}>
                <Text style={[styles.bizName, { color: colors.textPrimary }]}>
                  {biz.name}
                </Text>
                <Text
                  style={[styles.bizAddress, { color: colors.textSecondary }]}
                  numberOfLines={1}
                >
                  {biz.address}
                </Text>
                <View style={styles.quickActionRow}>
                  <Pressable
                    onPress={openPhotoModal}
                    style={({ pressed }) => [
                      styles.photoBtn,
                      { backgroundColor: colors.primarySoft },
                      pressed && Platform.OS === 'ios' && { opacity: 0.78 },
                    ]}
                  >
                    <Ionicons
                      name="camera-outline"
                      size={13}
                      color={colors.primary}
                    />
                    <Text
                      style={[styles.photoBtnText, { color: colors.primary }]}
                    >
                      {biz.imageUrl ? 'Rasmni almashtirish' : 'Rasm qo‘yish'}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={openTelegramModal}
                    style={({ pressed }) => [
                      styles.photoBtn,
                      {
                        backgroundColor: biz.telegramChatId
                          ? colors.successSoft
                          : colors.tileBg,
                      },
                      pressed && Platform.OS === 'ios' && { opacity: 0.78 },
                    ]}
                  >
                    <Ionicons
                      name="paper-plane-outline"
                      size={13}
                      color={
                        biz.telegramChatId
                          ? colors.success
                          : colors.textPrimary
                      }
                    />
                    <Text
                      style={[
                        styles.photoBtnText,
                        {
                          color: biz.telegramChatId
                            ? colors.success
                            : colors.textPrimary,
                        },
                      ]}
                    >
                      {biz.telegramChatId ? 'Telegram ulangan' : 'Telegram bot'}
                    </Text>
                  </Pressable>
                </View>
              </View>
              <View style={styles.switchCol}>
                <Text
                  style={[
                    styles.switchLabel,
                    { color: biz.isOpen ? colors.success : colors.danger },
                  ]}
                >
                  {biz.isOpen ? 'Ochiq' : 'Yopiq'}
                </Text>
                <Switch
                  value={biz.isOpen}
                  onValueChange={(v) => void handleToggleOpen(v)}
                  trackColor={{ true: colors.success, false: colors.border }}
                />
              </View>
            </View>

            <SystemDebtCard summary={data.debtSummary} />

            <View style={styles.kpiRow}>
              <Pressable
                onPress={() =>
                  navigation.navigate('PartnerOrders', {
                    businessId: biz.id,
                    statusFilter: 'ALL',
                  })
                }
                style={({ pressed }) => [
                  styles.kpiCard,
                  cardStyle,
                  platformShadow(1),
                  pressed && Platform.OS === 'ios' && { opacity: 0.78 },
                ]}
              >
                <Text style={[styles.kpiNum, { color: colors.textPrimary }]}>
                  {data.activeOrdersCount}
                </Text>
                <View style={styles.kpiLabelRow}>
                  <Text
                    style={[styles.kpiLabel, { color: colors.textSecondary }]}
                    numberOfLines={1}
                  >
                    Faol buyurtmalar
                  </Text>
                  <Ionicons
                    name="chevron-forward"
                    size={12}
                    color={colors.textTertiary}
                  />
                </View>
              </Pressable>
              <Pressable
                onPress={() =>
                  navigation.navigate('PartnerOrders', {
                    businessId: biz.id,
                    statusFilter: 'COMPLETED',
                  })
                }
                style={({ pressed }) => [
                  styles.kpiCard,
                  cardStyle,
                  platformShadow(1),
                  pressed && Platform.OS === 'ios' && { opacity: 0.78 },
                ]}
              >
                <Text style={[styles.kpiNum, { color: colors.textPrimary }]}>
                  {data.debtSummary.completedOrdersCount}
                </Text>
                <View style={styles.kpiLabelRow}>
                  <Text
                    style={[styles.kpiLabel, { color: colors.textSecondary }]}
                    numberOfLines={1}
                  >
                    Yakunlangan
                  </Text>
                  <Ionicons
                    name="chevron-forward"
                    size={12}
                    color={colors.textTertiary}
                  />
                </View>
              </Pressable>
              <Pressable
                onPress={() =>
                  navigation.navigate('PartnerCatalog', {
                    businessId: biz.id,
                  })
                }
                style={({ pressed }) => [
                  styles.kpiCard,
                  cardStyle,
                  platformShadow(1),
                  pressed && Platform.OS === 'ios' && { opacity: 0.78 },
                ]}
              >
                <Text style={[styles.kpiNum, { color: colors.textPrimary }]}>
                  {biz.itemCount}
                </Text>
                <View style={styles.kpiLabelRow}>
                  <Text
                    style={[styles.kpiLabel, { color: colors.textSecondary }]}
                    numberOfLines={1}
                  >
                    {biz.type === 'CAFE' ? 'Menyu bandi' : 'Mahsulot'}
                  </Text>
                  <Ionicons
                    name="chevron-forward"
                    size={12}
                    color={colors.textTertiary}
                  />
                </View>
              </Pressable>
            </View>

            <View style={[styles.ledgerCard, cardStyle, platformShadow(1)]}>
              <View style={styles.ledgerHeader}>
                <Text
                  style={[styles.sectionTitle, { color: colors.textPrimary }]}
                >
                  So‘nggi qarzdorlik yozuvlari
                </Text>
                <Pressable
                  onPress={() =>
                    navigation.navigate('PartnerDebtHistory', {
                      businessId: biz.id,
                    })
                  }
                >
                  <Text style={[styles.linkText, { color: colors.primary }]}>
                    Barchasi
                  </Text>
                </Pressable>
              </View>

              {data.recentLedger.length === 0 ? (
                <Text
                  style={[styles.emptyLedger, { color: colors.textSecondary }]}
                >
                  Hozircha qarzdorlik yozuvlari yo‘q
                </Text>
              ) : (
                data.recentLedger.slice(0, 5).map((entry) => {
                  const isCharge = entry.entryType === 'COMMISSION_CHARGE';
                  return (
                    <View
                      key={entry.id}
                      style={[
                        styles.ledgerRow,
                        { borderTopColor: colors.border },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.ledgerDesc,
                            { color: colors.textPrimary },
                          ]}
                        >
                          {entry.description}
                        </Text>
                        <Text
                          style={[
                            styles.ledgerDate,
                            { color: colors.textTertiary },
                          ]}
                        >
                          {new Date(entry.createdAt).toLocaleString()}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.ledgerAmt,
                          { color: isCharge ? colors.danger : colors.success },
                        ]}
                      >
                        {isCharge ? '+' : ''}
                        {formatSom(entry.amount)}
                      </Text>
                    </View>
                  );
                })
              )}
            </View>
          </>
        ) : (
          <View style={[styles.statusCard, cardStyle, platformShadow(1)]}>
            <Text style={[styles.bizName, { color: colors.textPrimary }]}>
              Sizga biriktirilgan do‘kon yoki kafe topilmadi. Admin bilan
              bog‘laning.
            </Text>
          </View>
        )}

        {biz ? (
          <PrimaryButton
            title="Buyurtmalarni boshqarish"
            icon="receipt-outline"
            onPress={() => navigation.navigate('PartnerOrders')}
          />
        ) : null}
      </ScrollView>

      <Modal visible={photoModalOpen} animationType="slide" transparent>
        <View
          style={[styles.modalOverlay, { backgroundColor: colors.overlayBg }]}
        >
          <View
            style={[styles.modalCard, { backgroundColor: colors.surface }]}
          >
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              Biznes rasmi
            </Text>
            <ImagePickerField
              scope="partner"
              aspect={[16, 9]}
              label="Do‘kon yoki kafe asosiy rasmi"
              value={draftImageUrl}
              onChange={(url) => void handleAutoSavePhoto(url)}
              placeholderIcon={visual?.icon ?? 'storefront-outline'}
            />
            <View style={styles.modalActions}>
              <PrimaryButton
                title="Yopish"
                variant="outline"
                onPress={() => setPhotoModalOpen(false)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                title="Tayyor"
                onPress={() => void handleSavePhoto()}
                loading={savingPhoto}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={telegramModalOpen} animationType="slide" transparent>
        <View
          style={[styles.modalOverlay, { backgroundColor: colors.overlayBg }]}
        >
          <View
            style={[styles.modalCard, { backgroundColor: colors.surface }]}
          >
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              Telegram buyurtma xabarnomasi
            </Text>
            <Text style={[styles.tgHint, { color: colors.textSecondary }]}>
              Yangi buyurtma tushganda bot xabar yuborishi uchun shaxsiy yoki
              guruh Chat ID raqamingizni kiriting (masalan: -1001234567890).
            </Text>
            <TextInput
              value={draftTelegramId}
              onChangeText={setDraftTelegramId}
              placeholder="Masalan: 123456789 yoki -100..."
              placeholderTextColor={colors.textTertiary}
              style={[
                styles.tgInput,
                {
                  backgroundColor: colors.surfaceSubtle,
                  color: colors.textPrimary,
                },
              ]}
            />
            <View style={styles.modalActions}>
              <PrimaryButton
                title="Yopish"
                variant="outline"
                onPress={() => setTelegramModalOpen(false)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                title="Saqlash"
                onPress={() => void handleSaveTelegram()}
                loading={savingTelegram}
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
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: 16, gap: 14, paddingBottom: Platform.OS === 'android' ? 24 : 112 },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.6 },
  bizTabs: { gap: 8 },
  bizTab: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
  },
  bizTabText: { fontSize: 13, fontWeight: '600' },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderCurve: 'continuous',
    padding: 16,
    gap: 12,
  },
  bizIconBox: {
    width: 54,
    height: 54,
    borderRadius: 13,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  bizThumb: {
    width: 54,
    height: 54,
  },
  bizName: { fontSize: 17, fontWeight: '700', letterSpacing: -0.3 },
  bizAddress: { fontSize: 13, marginTop: 2 },
  photoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  quickActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  photoBtnText: { fontSize: 11, fontWeight: '600' },
  tgHint: { fontSize: 14, lineHeight: 20 },
  tgInput: {
    height: 44,
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingHorizontal: 13,
    fontSize: 15,
  },
  modalOverlay: { flex: 1, justifyContent: 'flex-end' },
  modalCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    gap: 14,
  },
  modalTitle: { fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  modalActions: { flexDirection: 'row', gap: 10 },
  switchCol: { alignItems: 'center', gap: 2 },
  switchLabel: { fontSize: 11, fontWeight: '600' },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCard: {
    flex: 1,
    borderRadius: 16,
    borderCurve: 'continuous',
    padding: 14,
    alignItems: 'center',
    gap: 3,
  },
  kpiNum: { fontSize: 24, fontWeight: '700', ...typography.tabular },
  kpiLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  kpiLabel: { fontSize: 11, textAlign: 'center', fontWeight: '500', flexShrink: 1 },
  ledgerCard: {
    borderRadius: 18,
    borderCurve: 'continuous',
    padding: 16,
    gap: 10,
  },
  ledgerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  linkText: { fontSize: 13, fontWeight: '600' },
  emptyLedger: { fontSize: 13 },
  ledgerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  ledgerDesc: { fontSize: 13, fontWeight: '600' },
  ledgerDate: { fontSize: 11 },
  ledgerAmt: { fontSize: 14, fontWeight: '700', ...typography.tabular },
});
