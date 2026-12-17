import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import React, { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { PrimaryButton } from '../../components/PrimaryButton';
import { RemoteImage } from '../../components/RemoteImage';
import { ScreenWrapper } from '../../components/ScreenWrapper';
import { useAddresses } from '../../context/AddressesContext';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { formatSom } from '../../i18n/translations';
import { api } from '../../services/api';
import { platformShadow, radius, typography } from '../../theme/tokens';
import { PaymentMethod, PromoValidationResult } from '../../types/models';
import { detectCurrentAddress } from '../../utils/locationHelper';

export function CartCheckoutScreen() {
  const navigation = useNavigation<any>();
  const { user } = useAuth();
  const { colors, isDark } = useTheme();
  const {
    business,
    entries,
    deliveryAddress,
    subtotal,
    deliveryFee,
    totalAmount,
    addItem,
    decrementItem,
    clearCart,
  } = useCart();
  const { showToast } = useToast();
  const { addresses, defaultAddress } = useAddresses();

  const [address, setAddress] = useState(
    business?.type === 'SERVICE'
      ? business.address
      : defaultAddress?.addressLine || deliveryAddress
  );
  const [gpsLoading, setGpsLoading] = useState(false);
  const [phone, setPhone] = useState(user?.phone ?? '+998');
  const [scheduledFor, setScheduledFor] = useState('');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<PromoValidationResult | null>(
    null
  );
  const [promoLoading, setPromoLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Sync user's phone automatically right after they log in from AuthModal
  useEffect(() => {
    if (user?.phone && (phone === '+998' || phone.trim().length < 5)) {
      setPhone(user.phone);
    }
  }, [user?.phone, phone]);

  // Keep applied promo discount synced if user adjusts item quantities
  useEffect(() => {
    if (!appliedPromo || subtotal <= 0) return;
    let active = true;
    api
      .validatePromoCode(appliedPromo.code, subtotal)
      .then((updated) => {
        if (active) setAppliedPromo(updated);
      })
      .catch(() => {
        if (active) setAppliedPromo(null);
      });
    return () => {
      active = false;
    };
  }, [subtotal, appliedPromo?.code]);

  if (!business || entries.length === 0) {
    return (
      <ScreenWrapper edges={['left', 'right', 'bottom']}>
        <View style={styles.emptyBox}>
          <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
            Savat hozircha bo‘sh
          </Text>
          <PrimaryButton
            title="Orqaga qaytish"
            onPress={() => navigation.goBack()}
          />
        </View>
      </ScreenWrapper>
    );
  }

  const discountAmount = appliedPromo?.discountAmount ?? 0;
  const finalTotal = Math.max(0, subtotal - discountAmount) + deliveryFee;

  const handleApplyPromo = async () => {
    const code = promoInput.trim();
    if (!code) {
      showToast('Promokodni kiriting', 'error');
      return;
    }
    setPromoLoading(true);
    try {
      const res = await api.validatePromoCode(code, subtotal);
      setAppliedPromo(res);
      setPromoInput(res.code);
      showToast(`${res.code} promokodi qo‘llandi`, 'success');
    } catch (err) {
      setAppliedPromo(null);
      showToast((err as Error).message, 'error');
    } finally {
      setPromoLoading(false);
    }
  };

  const handlePlaceOrder = async () => {
    // Only ask for Login / Register right when placing an order
    if (!user) {
      showToast('Buyurtma berish uchun hisobingizga kiring', 'info');
      navigation.navigate('AuthModal', { intent: 'customer' });
      return;
    }

    if (address.trim().length < 3) {
      showToast('Manzilni to‘liq kiriting', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createOrder({
        businessId: business.id,
        items: entries.map((e) => ({
          catalogItemId: e.item.id,
          quantity: e.quantity,
        })),
        deliveryAddress: address.trim(),
        customerPhone: phone.trim(),
        scheduledFor: scheduledFor.trim() || undefined,
        paymentMethod,
        promoCode: appliedPromo?.code,
        note: note.trim() || undefined,
      });
      clearCart();
      showToast('Buyurtmangiz yuborildi', 'success');
      navigation.replace('OrderDetail', { orderId: res.order.id });
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const inputStyle = [
    styles.input,
    {
      backgroundColor: colors.surfaceSubtle,
      color: colors.textPrimary,
    },
  ];

  const cardStyle = [
    styles.card,
    { backgroundColor: colors.surface },
    platformShadow(1, isDark),
  ];

  return (
    <ScreenWrapper edges={['left', 'right', 'bottom']} withKeyboard>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <View style={cardStyle}>
          <View style={styles.bizHeaderRow}>
            <RemoteImage uri={business.imageUrl} style={styles.bizThumb} />
            <Text style={[styles.bizTitle, { color: colors.textPrimary }]}>
              {business.name}
            </Text>
          </View>

          {entries.map((e) => (
            <View key={e.item.id} style={styles.itemRow}>
              <RemoteImage uri={e.item.imageUrl} style={styles.itemThumb} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemName, { color: colors.textPrimary }]}>
                  {e.item.name}
                </Text>
                <Text style={[styles.itemPrice, { color: colors.textSecondary }]}>
                  {formatSom(e.item.price)}
                </Text>
              </View>
              <View
                style={[
                  styles.miniStepper,
                  { backgroundColor: colors.surfaceSubtle },
                ]}
              >
                <Pressable
                  onPress={() => decrementItem(e.item.id)}
                  style={[styles.miniBtn, { backgroundColor: colors.surface }]}
                >
                  <Ionicons name="remove" size={15} color={colors.textPrimary} />
                </Pressable>
                <Text style={[styles.miniQty, { color: colors.textPrimary }]}>
                  {e.quantity}
                </Text>
                <Pressable
                  onPress={() => addItem(business, e.item)}
                  style={[styles.miniBtn, { backgroundColor: colors.surface }]}
                >
                  <Ionicons name="add" size={15} color={colors.textPrimary} />
                </Pressable>
              </View>
            </View>
          ))}
        </View>

        <View style={cardStyle}>
          <View style={styles.field}>
            <View style={styles.addrLabelRow}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Manzil
              </Text>
              {business.type !== 'SERVICE' ? (
                <Pressable
                  onPress={async () => {
                    setGpsLoading(true);
                    try {
                      const res = await detectCurrentAddress();
                      if (!res.ok) {
                        showToast(res.error, 'error');
                        return;
                      }
                      setAddress(res.addressLine);
                      showToast('Joylashuv aniqlandi', 'success');
                    } finally {
                      setGpsLoading(false);
                    }
                  }}
                  disabled={gpsLoading}
                  style={[
                    styles.gpsInlineBtn,
                    { backgroundColor: colors.primarySoft },
                  ]}
                >
                  <Ionicons
                    name="navigate-outline"
                    size={13}
                    color={colors.primary}
                  />
                  <Text style={[styles.gpsInlineText, { color: colors.primary }]}>
                    {gpsLoading ? 'Aniqlanmoqda...' : 'GPS'}
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {business.type !== 'SERVICE' && addresses.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.savedChipsRow}
              >
                {addresses.map((addr) => {
                  const active = address.trim() === addr.addressLine;
                  return (
                    <Pressable
                      key={addr.id}
                      onPress={() => {
                        setAddress(addr.addressLine);
                        if (addr.note && !note.trim()) {
                          setNote(addr.note);
                        }
                      }}
                      style={[
                        styles.savedChip,
                        {
                          backgroundColor: active
                            ? colors.activeChipBg
                            : colors.surfaceSubtle,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.savedChipText,
                          {
                            color: active
                              ? colors.activeChipText
                              : colors.textPrimary,
                          },
                        ]}
                      >
                        {addr.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            <TextInput
              value={address}
              onChangeText={setAddress}
              placeholder="Ko‘cha, uy, xonadon"
              placeholderTextColor={colors.textTertiary}
              style={inputStyle}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              Telefon raqami
            </Text>
            <TextInput
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              placeholderTextColor={colors.textTertiary}
              style={inputStyle}
            />
          </View>

          {business.type === 'SERVICE' ? (
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Qulay vaqt (ixtiyoriy)
              </Text>
              <TextInput
                value={scheduledFor}
                onChangeText={setScheduledFor}
                placeholder="Bugun 17:00"
                placeholderTextColor={colors.textTertiary}
                style={inputStyle}
              />
            </View>
          ) : null}

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              Izoh (ixtiyoriy)
            </Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Qo‘shimcha istaklar..."
              placeholderTextColor={colors.textTertiary}
              style={inputStyle}
            />
          </View>
        </View>

        <View style={cardStyle}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            To‘lov turi
          </Text>
          <View style={[styles.payRow, { backgroundColor: colors.surfaceSubtle }]}>
            {(
              [
                { key: 'CASH', label: 'Naqd pul' },
                { key: 'CARD_ON_DELIVERY', label: 'Karta orqali joyida' },
              ] as const
            ).map((opt) => {
              const active = paymentMethod === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => setPaymentMethod(opt.key)}
                  style={[
                    styles.payChip,
                    active && [
                      { backgroundColor: colors.surfaceElevated },
                      platformShadow(1, isDark),
                    ],
                  ]}
                >
                  <Text
                    style={[
                      styles.payText,
                      {
                        color: active ? colors.textPrimary : colors.textSecondary,
                        fontWeight: active ? '600' : '500',
                      },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={cardStyle}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Promokod
          </Text>
          <View style={styles.promoRow}>
            <TextInput
              value={promoInput}
              onChangeText={(txt) => {
                setPromoInput(txt);
                if (appliedPromo && txt.trim().toUpperCase() !== appliedPromo.code) {
                  setAppliedPromo(null);
                }
              }}
              placeholder="Masalan: ZARA10"
              autoCapitalize="characters"
              placeholderTextColor={colors.textTertiary}
              style={[inputStyle, { flex: 1 }]}
            />
            {appliedPromo ? (
              <Pressable
                onPress={() => {
                  setAppliedPromo(null);
                  setPromoInput('');
                }}
                style={[
                  styles.promoBtn,
                  {
                    backgroundColor: colors.dangerSoft,
                  },
                ]}
              >
                <Text style={[styles.promoBtnText, { color: colors.danger }]}>
                  Bekor
                </Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={() => void handleApplyPromo()}
                disabled={promoLoading}
                style={[
                  styles.promoBtn,
                  {
                    backgroundColor: colors.primary,
                    opacity: promoLoading ? 0.65 : 1,
                  },
                ]}
              >
                <Text style={[styles.promoBtnText, { color: '#FFFFFF' }]}>
                  {promoLoading ? '...' : 'Qo‘llash'}
                </Text>
              </Pressable>
            )}
          </View>
          {appliedPromo ? (
            <Text style={[styles.promoAppliedText, { color: colors.success }]}>
              ✓ {appliedPromo.title} — {appliedPromo.description} (-
              {formatSom(appliedPromo.discountAmount)})
            </Text>
          ) : null}
        </View>

        <View style={cardStyle}>
          <View style={styles.sumRow}>
            <Text style={[styles.sumLabel, { color: colors.textSecondary }]}>
              Mahsulot / xizmatlar
            </Text>
            <Text style={[styles.sumVal, { color: colors.textPrimary }]}>
              {formatSom(subtotal)}
            </Text>
          </View>
          {discountAmount > 0 && appliedPromo ? (
            <View style={styles.sumRow}>
              <Text style={[styles.sumLabel, { color: colors.success }]}>
                Promokod ({appliedPromo.code})
              </Text>
              <Text style={[styles.sumVal, { color: colors.success }]}>
                -{formatSom(discountAmount)}
              </Text>
            </View>
          ) : null}
          <View style={styles.sumRow}>
            <Text style={[styles.sumLabel, { color: colors.textSecondary }]}>
              Yetkazib berish
            </Text>
            <Text style={[styles.sumVal, { color: colors.textPrimary }]}>
              {deliveryFee > 0 ? formatSom(deliveryFee) : 'Bepul'}
            </Text>
          </View>
          <View
            style={[
              styles.sumRow,
              styles.sumTotalRow,
              { borderTopColor: colors.border },
            ]}
          >
            <Text style={[styles.totalLabel, { color: colors.textPrimary }]}>
              Jami
            </Text>
            <Text style={[styles.totalVal, { color: colors.textPrimary }]}>
              {formatSom(finalTotal)}
            </Text>
          </View>
        </View>

        <PrimaryButton
          title={
            user
              ? `Buyurtma berish · ${formatSom(finalTotal)}`
              : `Kirish va buyurtma berish · ${formatSom(finalTotal)}`
          }
          onPress={handlePlaceOrder}
          loading={submitting}
        />
      </ScrollView>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, gap: 12, paddingBottom: 36 },
  emptyBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: 24,
  },
  emptyTitle: { fontSize: 17, fontWeight: '600' },
  card: {
    borderRadius: 18,
    borderCurve: 'continuous',
    padding: 16,
    gap: 12,
  },
  bizHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  bizThumb: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderCurve: 'continuous',
  },
  bizTitle: { fontSize: 17, fontWeight: '700', letterSpacing: -0.3 },
  sectionTitle: { fontSize: 15, fontWeight: '600', letterSpacing: -0.2 },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  itemThumb: {
    width: 44,
    height: 44,
    borderRadius: 11,
    borderCurve: 'continuous',
  },
  itemName: { fontSize: 15, fontWeight: '600', letterSpacing: -0.2 },
  itemPrice: { fontSize: 13, ...typography.tabular },
  miniStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    padding: 3,
    gap: 8,
  },
  miniBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniQty: {
    fontSize: 14,
    fontWeight: '700',
    minWidth: 16,
    textAlign: 'center',
    ...typography.tabular,
  },
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: '500' },
  addrLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  gpsInlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  gpsInlineText: { fontSize: 12, fontWeight: '600' },
  savedChipsRow: { gap: 6, paddingBottom: 2 },
  savedChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  savedChipText: { fontSize: 12, fontWeight: '600' },
  input: {
    height: 44,
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingHorizontal: 13,
    fontSize: 15,
  },
  payRow: {
    flexDirection: 'row',
    borderRadius: 10,
    borderCurve: 'continuous',
    padding: 3,
    gap: 2,
  },
  payChip: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  payText: { fontSize: 13 },
  promoRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  promoBtn: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  promoBtnText: { fontSize: 14, fontWeight: '600' },
  promoAppliedText: { fontSize: 12, fontWeight: '600' },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between' },
  sumLabel: { fontSize: 14 },
  sumVal: { fontSize: 14, fontWeight: '600', ...typography.tabular },
  sumTotalRow: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, marginTop: 4 },
  totalLabel: { fontSize: 17, fontWeight: '700', letterSpacing: -0.2 },
  totalVal: { fontSize: 19, fontWeight: '700', letterSpacing: -0.3, ...typography.tabular },
});
