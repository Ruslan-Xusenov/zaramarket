import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { resolveServerOrigin } from '../../config/apiConfig';
import { GlassSurface } from '../../components/GlassSurface';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ScreenWrapper } from '../../components/ScreenWrapper';
import { SystemDebtCard } from '../../components/SystemDebtCard';
import { ThemeSwitcher } from '../../components/ThemeSwitcher';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { AppLanguage } from '../../i18n/translations';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';
import { radius, typography } from '../../theme/tokens';
import { SystemDebtSummary } from '../../types/models';

export function ProfileScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const isPushedDrawer = route.name === 'ProfileMenu';

  const { user, partnerOverview, logout, deleteAccount, refreshProfile } =
    useAuth();
  const { language, setLanguage, t } = useLanguage();
  const { colors, themeMode } = useTheme();
  const { totalItemsCount } = useCart();
  const { showToast } = useToast();

  const [liveDebt, setLiveDebt] = useState<SystemDebtSummary | null>(
    partnerOverview?.debtSummary ?? null
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
  const [refreshingSession, setRefreshingSession] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  const handleOpenPrivacy = async () => {
    const url = `${resolveServerOrigin()}/privacy`;
    try {
      await Linking.openURL(url);
    } catch {
      showToast(url, 'info');
    }
  };

  const handleConfirmDeleteAccount = async () => {
    if (deletePassword.trim().length < 1) {
      showToast('Tasdiqlash uchun amaldagi parolingizni kiriting', 'error');
      return;
    }
    setDeletingAccount(true);
    try {
      await deleteAccount(deletePassword);
      setDeleteOpen(false);
      setDeletePassword('');
      showToast('Hisobingiz va shaxsiy ma’lumotlaringiz o‘chirildi', 'info');
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setDeletingAccount(false);
    }
  };

  const userId = user?.id;
  const userRole = user?.role;

  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      if (userRole === 'SELLER' || userRole === 'CAFE') {
        void api
          .getPartnerDashboard()
          .then((res) => setLiveDebt(res.debtSummary))
          .catch(() => {});
      }
      void refreshProfile().catch(() => {});
    }, [userId, userRole, refreshProfile])
  );

  const isGuestOrCustomer = !user || user.role === 'USER';
  const themeLabel =
    themeMode === 'light'
      ? t.theme.light
      : themeMode === 'dark'
        ? t.theme.dark
        : t.theme.system;
  const langLabel =
    language === 'uz'
      ? 'O‘zbekcha'
      : language === 'ru'
        ? 'Русский'
        : 'English';

  const MenuRow = ({
    icon,
    title,
    subtitle,
    rightText,
    onPress,
    showDivider = false,
  }: {
    icon: keyof typeof Ionicons.glyphMap;
    title: string;
    subtitle?: string;
    rightText?: string;
    onPress: () => void;
    showDivider?: boolean;
  }) => (
    <>
      {showDivider ? (
        <View style={[styles.hairline, { backgroundColor: colors.border }]} />
      ) : null}
      <Pressable onPress={onPress} style={styles.menuRow}>
        <Ionicons name={icon} size={21} color={colors.textPrimary} />
        <View style={{ flex: 1, gap: 1 }}>
          <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {rightText ? (
          <Text style={[styles.rowRight, { color: colors.textSecondary }]}>
            {rightText}
          </Text>
        ) : null}
        <Ionicons
          name="chevron-forward"
          size={17}
          color={colors.textTertiary}
        />
      </Pressable>
    </>
  );

  return (
    <ScreenWrapper>
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Top Bar (Back button when opened from Home top-left icon) */}
        <View style={styles.topBar}>
          {isPushedDrawer && navigation.canGoBack() ? (
            <Pressable
              onPress={() => navigation.goBack()}
              style={styles.backBtn}
              hitSlop={10}
            >
              <Ionicons
                name="chevron-back"
                size={26}
                color={colors.primary}
              />
            </Pressable>
          ) : (
            <View style={{ width: 26 }} />
          )}

          {totalItemsCount > 0 && isGuestOrCustomer ? (
            <Pressable
              onPress={() => navigation.navigate('CartCheckout')}
              style={[styles.cartPill, { backgroundColor: colors.primary }]}
            >
              <Ionicons name="cart-outline" size={14} color="#FFFFFF" />
              <Text style={styles.cartPillText}>{totalItemsCount}</Text>
            </Pressable>
          ) : null}
        </View>

        {/* Centered Avatar + User Name (Screenshot 2 style) */}
        <View style={styles.profileCenter}>
          <View
            style={[
              styles.avatarCircle,
              { backgroundColor: colors.primarySoft },
            ]}
          >
            {user ? (
              <Text style={[styles.avatarLetter, { color: colors.primary }]}>
                {user.fullName.charAt(0).toUpperCase()}
              </Text>
            ) : (
              <Ionicons
                name="person-outline"
                size={30}
                color={colors.primary}
              />
            )}
          </View>

          <Pressable
            onPress={() => {
              if (!user) {
                navigation.navigate('AuthModal', { intent: 'customer' });
              }
            }}
            style={styles.nameRow}
          >
            <Text style={[styles.userName, { color: colors.textPrimary }]}>
              {user ? user.fullName : 'Kirish / Ro‘yxatdan o‘tish'}
            </Text>
            {!user ? (
              <View
                style={[
                  styles.nameArrow,
                  { backgroundColor: colors.textPrimary },
                ]}
              >
                <Ionicons
                  name="chevron-forward"
                  size={13}
                  color={colors.background}
                />
              </View>
            ) : null}
          </Pressable>

          <Text style={[styles.userSub, { color: colors.textSecondary }]}>
            {user
              ? user.phone
              : 'Buyurtma berish va tarixni ko‘rish uchun'}
          </Text>
        </View>

        {/* 4 Circular Quick Actions Row (Screenshot 2 layout!) */}
        {isGuestOrCustomer ? (
          <View style={styles.quickRow}>
            {(
              [
                {
                  label: 'Buyurtmalar',
                  icon: 'time-outline' as const,
                  onPress: () => navigation.navigate('OrdersTab'),
                },
                {
                  label: 'Yordam',
                  icon: 'headset-outline' as const,
                  onPress: () => navigation.navigate('Support'),
                },
                {
                  label: 'Manzillar',
                  icon: 'location-outline' as const,
                  onPress: () => navigation.navigate('Addresses'),
                },
                {
                  label: 'Sozlamalar',
                  icon: 'settings-outline' as const,
                  onPress: () => setSettingsOpen(true),
                },
              ] as const
            ).map((q) => (
              <Pressable
                key={q.label}
                onPress={q.onPress}
                style={styles.quickItem}
              >
                <View
                  style={[
                    styles.quickCircle,
                    { backgroundColor: colors.tileBg },
                  ]}
                >
                  <Ionicons name={q.icon} size={22} color={colors.textPrimary} />
                </View>
                <Text
                  style={[styles.quickLabel, { color: colors.textPrimary }]}
                  numberOfLines={1}
                >
                  {q.label}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {/* Seller / Cafe System Debt visibility */}
        {user && (user.role === 'SELLER' || user.role === 'CAFE') && liveDebt ? (
          <View style={styles.debtSection}>
            <SystemDebtCard summary={liveDebt} />
            <PrimaryButton
              title="Qarzdorlik tarixini ko‘rish"
              variant="outline"
              icon="document-text-outline"
              onPress={() =>
                navigation.navigate('PartnerDebtHistory', {
                  businessId: liveDebt.businessId,
                })
              }
            />
          </View>
        ) : null}

        {/* Grouped Menu List Block 1 */}
        {isGuestOrCustomer ? (
          <>
            <View style={[styles.groupCard, { backgroundColor: colors.tileBg }]}>
              <MenuRow
                icon="receipt-outline"
                title="Buyurtmalarim"
                subtitle="Faol va yakunlangan buyurtmalar"
                onPress={() => navigation.navigate('OrdersTab')}
              />
              <MenuRow
                showDivider
                icon="location-outline"
                title="Manzillarim"
                subtitle="Uy, ish va GPS manzillar"
                onPress={() => navigation.navigate('Addresses')}
              />
              <MenuRow
                showDivider
                icon="headset-outline"
                title="Qo‘llab-quvvatlash"
                subtitle="Qo‘ng‘iroq, Telegram yoki murojaat"
                onPress={() => navigation.navigate('Support')}
              />
              <MenuRow
                showDivider
                icon="storefront-outline"
                title="Barcha do‘kon, kafe va xizmatlar"
                subtitle="To‘liq katalog bo‘limi"
                onPress={() => navigation.navigate('CatalogTab')}
              />
            </View>

            {/* Lavender Accent Strip (Screenshot 2 style) */}
            <Pressable
              onPress={() => navigation.navigate('HomeTab')}
              style={[
                styles.promoStrip,
                { backgroundColor: colors.promoStripBg },
              ]}
            >
              <Ionicons
                name="gift-outline"
                size={21}
                color={colors.promoStripText}
              />
              <View style={{ flex: 1 }}>
                <Text
                  style={[styles.rowTitle, { color: colors.textPrimary }]}
                >
                  Yangiliklar va aksiyalar
                </Text>
                <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
                  Asosiy sahifadagi maxsus takliflar
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={17}
                color={colors.textTertiary}
              />
            </Pressable>
          </>
        ) : null}

        {/* Grouped Menu List Block 2: Business Owner + Settings + Security */}
        <View style={[styles.groupCard, { backgroundColor: colors.tileBg }]}>
          {isGuestOrCustomer ? (
            <MenuRow
              icon="briefcase-outline"
              title="Biznes egasimisiz?"
              subtitle="Do‘kon, kafe yoki admin kabinetiga kirish"
              onPress={() =>
                navigation.navigate('AuthModal', { intent: 'business' })
              }
            />
          ) : null}

          <MenuRow
            showDivider={isGuestOrCustomer}
            icon="contrast-outline"
            title={t.theme.title}
            rightText={themeLabel}
            onPress={() => setSettingsOpen(true)}
          />
          <MenuRow
            showDivider
            icon="globe-outline"
            title="Ilova tili"
            rightText={langLabel}
            onPress={() => setSettingsOpen(true)}
          />
          <MenuRow
            showDivider
            icon="shield-checkmark-outline"
            title="Xavfsizlik"
            subtitle={
              user && user.role !== 'ADMIN'
                ? 'Sessiya va hisobni o‘chirish'
                : 'Shifrlangan Keychain / Keystore sessiyasi'
            }
            onPress={() => setSecurityOpen(true)}
          />
          <MenuRow
            showDivider
            icon="document-text-outline"
            title="Maxfiylik siyosati"
            subtitle="Ma’lumotlarni saqlash va o‘chirish qoidalari"
            onPress={() => void handleOpenPrivacy()}
          />
          {user && (user.role === 'SELLER' || user.role === 'CAFE') ? (
            <MenuRow
              showDivider
              icon="headset-outline"
              title="Qo‘llab-quvvatlash"
              subtitle="Admin bilan bog‘lanish"
              onPress={() => navigation.navigate('Support')}
            />
          ) : null}
        </View>

        {/* Bottom Auth Action */}
        {user ? (
          <Pressable
            onPress={() => void logout()}
            style={[styles.bottomPill, { backgroundColor: colors.tileBg }]}
          >
            <Ionicons
              name="log-out-outline"
              size={20}
              color={colors.danger}
            />
            <Text style={[styles.bottomPillText, { color: colors.danger }]}>
              Hisobdan chiqish
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>

      {/* Settings Bottom Sheet (Theme + Language) */}
      <Modal visible={settingsOpen} animationType="slide" transparent>
        <View
          style={[styles.modalOverlay, { backgroundColor: colors.overlayBg }]}
        >
          <GlassSurface variant="sheet" style={styles.modalCard}>
            <View
              style={[
                styles.grabber,
                { backgroundColor: colors.borderStrong },
              ]}
            />
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                Sozlamalar
              </Text>
              <Pressable onPress={() => setSettingsOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={colors.textPrimary} />
              </Pressable>
            </View>

            <View style={{ gap: 8 }}>
              <Text style={[styles.modalLabel, { color: colors.textSecondary }]}>
                {t.theme.title}
              </Text>
              <ThemeSwitcher />
            </View>

            <View style={{ gap: 8 }}>
              <Text style={[styles.modalLabel, { color: colors.textSecondary }]}>
                Ilova tili
              </Text>
              <View style={styles.langRow}>
                {(
                  [
                    { code: 'uz', label: 'O‘zbekcha' },
                    { code: 'ru', label: 'Русский' },
                    { code: 'en', label: 'English' },
                  ] as Array<{ code: AppLanguage; label: string }>
                ).map((item) => {
                  const active = language === item.code;
                  return (
                    <Pressable
                      key={item.code}
                      onPress={() => void setLanguage(item.code)}
                      style={[
                        styles.langChip,
                        {
                          backgroundColor: active
                            ? colors.activeChipBg
                            : colors.surfaceSubtle,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.langText,
                          {
                            color: active
                              ? colors.activeChipText
                              : colors.textPrimary,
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
          </GlassSurface>
        </View>
      </Modal>

      {/* Security Bottom Sheet */}
      <Modal visible={securityOpen} animationType="slide" transparent>
        <View
          style={[styles.modalOverlay, { backgroundColor: colors.overlayBg }]}
        >
          <GlassSurface variant="sheet" style={styles.modalCard}>
            <View
              style={[
                styles.grabber,
                { backgroundColor: colors.borderStrong },
              ]}
            />
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                Xavfsizlik va sessiya
              </Text>
              <Pressable onPress={() => setSecurityOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={colors.textPrimary} />
              </Pressable>
            </View>

            <View
              style={[
                styles.secInfoBox,
                { backgroundColor: colors.surfaceSubtle },
              ]}
            >
              <Ionicons
                name="shield-checkmark-outline"
                size={22}
                color={colors.success}
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  style={[styles.rowTitle, { color: colors.textPrimary }]}
                >
                  {user
                    ? `Faol hisob: ${user.fullName} (${user.role})`
                    : 'Mehmon rejimi (token talab qilinmaydi)'}
                </Text>
                <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
                  Tokenlar qurilmaning shifrlangan Keychain / Keystore xotirasida
                  saqlanadi va avtomatik yangilanadi.
                </Text>
              </View>
            </View>

            {user ? (
              <View style={{ gap: 10 }}>
                <PrimaryButton
                  title="Sessiyani tekshirish va yangilash"
                  icon="refresh-outline"
                  loading={refreshingSession}
                  onPress={async () => {
                    setRefreshingSession(true);
                    try {
                      await refreshProfile();
                      showToast('Sessiya faol va xavfsiz', 'success');
                    } catch (err) {
                      showToast((err as Error).message, 'error');
                    } finally {
                      setRefreshingSession(false);
                    }
                  }}
                />
                <PrimaryButton
                  title="Hisobdan chiqish"
                  variant="outline"
                  icon="log-out-outline"
                  onPress={() => {
                    setSecurityOpen(false);
                    void logout();
                  }}
                />
                {user.role !== 'ADMIN' ? (
                  <Pressable
                    onPress={() => {
                      setSecurityOpen(false);
                      setDeletePassword('');
                      setDeleteOpen(true);
                    }}
                    style={styles.deleteLinkBtn}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={16}
                      color={colors.danger}
                    />
                    <Text
                      style={[styles.deleteLinkText, { color: colors.danger }]}
                    >
                      Hisobni butunlay o‘chirish
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <PrimaryButton
                title="Kirish / Ro‘yxatdan o‘tish"
                icon="log-in-outline"
                onPress={() => {
                  setSecurityOpen(false);
                  navigation.navigate('AuthModal', { intent: 'customer' });
                }}
              />
            )}
          </GlassSurface>
        </View>
      </Modal>

      {/* Delete Account Confirmation Sheet (Apple 5.1.1(v) / Google Play) */}
      <Modal visible={deleteOpen} animationType="slide" transparent>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.modalOverlay, { backgroundColor: colors.overlayBg }]}
        >
          <GlassSurface variant="sheet" style={styles.modalCard}>
            <View
              style={[
                styles.grabber,
                { backgroundColor: colors.borderStrong },
              ]}
            />
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.danger }]}>
                Hisobni o‘chirish
              </Text>
              <Pressable onPress={() => setDeleteOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={colors.textPrimary} />
              </Pressable>
            </View>

            <View
              style={[
                styles.secInfoBox,
                { backgroundColor: colors.dangerSoft },
              ]}
            >
              <Ionicons
                name="warning-outline"
                size={22}
                color={colors.danger}
              />
              <Text style={[styles.rowSub, { color: colors.textPrimary, flex: 1 }]}>
                Shaxsiy profilingiz, saqlangan manzillaringiz, push tokenlar va
                barcha sessiyalaringiz o‘chiriladi. Ushbu amalni ortga qaytarib
                bo‘lmaydi.
              </Text>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={[styles.modalLabel, { color: colors.textSecondary }]}>
                Tasdiqlash uchun amaldagi parol
              </Text>
              <TextInput
                value={deletePassword}
                onChangeText={setDeletePassword}
                placeholder="Parolingizni kiriting"
                placeholderTextColor={colors.textTertiary}
                secureTextEntry
                autoCapitalize="none"
                style={[
                  styles.deleteInput,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    color: colors.textPrimary,
                  },
                ]}
              />
            </View>

            <View style={styles.langRow}>
              <PrimaryButton
                title="Bekor qilish"
                variant="outline"
                onPress={() => setDeleteOpen(false)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                title="O‘chirish"
                variant="danger"
                loading={deletingAccount}
                onPress={() => void handleConfirmDeleteAccount()}
                style={{ flex: 1 }}
              />
            </View>
          </GlassSurface>
        </KeyboardAvoidingView>
      </Modal>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 16, paddingBottom: Platform.OS === 'android' ? 28 : 112, gap: 16 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    height: 40,
  },
  backBtn: {
    width: 36,
    height: 36,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  cartPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    height: 30,
    borderRadius: radius.pill,
    gap: 5,
  },
  cartPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    ...typography.tabular,
  },
  profileCenter: {
    alignItems: 'center',
    gap: 6,
    paddingBottom: 4,
  },
  avatarCircle: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  avatarLetter: { fontSize: 30, fontWeight: '700' },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  userName: { fontSize: 22, fontWeight: '700', letterSpacing: -0.4 },
  nameArrow: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userSub: { fontSize: 13 },
  quickRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    gap: 8,
  },
  quickItem: { flex: 1, alignItems: 'center', gap: 6 },
  quickCircle: {
    width: 54,
    height: 54,
    borderRadius: 16,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: { fontSize: 12, fontWeight: '500', textAlign: 'center' },
  debtSection: { gap: 10 },
  groupCard: {
    borderRadius: 16,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  hairline: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 50,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 14,
  },
  rowTitle: { fontSize: 16, fontWeight: '500', letterSpacing: -0.2 },
  rowSub: { fontSize: 12, marginTop: 1 },
  rowRight: { fontSize: 14 },
  promoStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderCurve: 'continuous',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 14,
  },
  bottomPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    borderCurve: 'continuous',
    paddingVertical: 15,
    gap: 8,
  },
  bottomPillText: { fontSize: 16, fontWeight: '600' },
  modalOverlay: { flex: 1, justifyContent: 'flex-end' },
  modalCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    paddingTop: 10,
    paddingBottom: 32,
    gap: 18,
  },
  grabber: {
    width: 36,
    height: 5,
    borderRadius: 2.5,
    alignSelf: 'center',
    marginBottom: 2,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: { fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  modalLabel: { fontSize: 13, fontWeight: '600' },
  langRow: { flexDirection: 'row', gap: 8 },
  langChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderCurve: 'continuous',
    alignItems: 'center',
  },
  langText: { fontSize: 13, fontWeight: '600' },
  secInfoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderCurve: 'continuous',
  },
  deleteLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    marginTop: 2,
  },
  deleteLinkText: {
    fontSize: 14,
    fontWeight: '600',
  },
  deleteInput: {
    height: 46,
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingHorizontal: 14,
    fontSize: 15,
  },
});
