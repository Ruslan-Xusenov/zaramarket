import { Ionicons } from '@expo/vector-icons';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { OrderStatusStepper } from '../../components/OrderStatusStepper';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ScreenWrapper } from '../../components/ScreenWrapper';
import { useCart } from '../../context/CartContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { formatSom } from '../../i18n/translations';
import { api } from '../../services/api';
import { platformShadow, radius, typography } from '../../theme/tokens';
import { Order } from '../../types/models';
import { getBusinessVisual } from '../../utils/businessVisuals';
import { confirmAction } from '../../utils/confirmAction';
import { callPhoneNumber, openInMaps } from '../../utils/externalActions';
import { reorderOrderIntoCart } from '../../utils/reorderHelper';

export function OrderDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { showToast } = useToast();
  const { colors } = useTheme();
  const { business: cartBiz, replaceCartItems } = useCart();
  const orderId: string = route.params.orderId;

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  const loadOrder = useCallback(async () => {
    try {
      const res = await api.getOrderById(orderId);
      setOrder(res.order);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [orderId, showToast]);

  useFocusEffect(
    useCallback(() => {
      void loadOrder();
      const timer = setInterval(() => {
        void loadOrder();
      }, 6000);
      return () => clearInterval(timer);
    }, [loadOrder])
  );

  const handleCancel = () => {
    confirmAction({
      title: 'Buyurtmani bekor qilish',
      message: 'Haqiqatan ham ushbu buyurtmani bekor qilmoqchimisiz?',
      confirmText: 'Ha, bekor qilish',
      cancelText: 'Yo‘q',
      onConfirm: async () => {
        setCancelling(true);
        try {
          const res = await api.cancelOrder(orderId);
          setOrder(res.order);
          showToast('Buyurtma bekor qilindi', 'info');
        } catch (err) {
          showToast((err as Error).message, 'error');
        } finally {
          setCancelling(false);
        }
      },
    });
  };

  const handleSubmitReview = async () => {
    setReviewSubmitting(true);
    try {
      const res = await api.submitOrderReview(orderId, {
        rating: reviewRating,
        comment: reviewComment.trim(),
      });
      setOrder(res.order);
      showToast('Bahoyingiz uchun rahmat!', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleReorder = async () => {
    if (!order) return;
    setReordering(true);
    try {
      await reorderOrderIntoCart(order, {
        cartBusiness: cartBiz,
        replaceCartItems,
        showToast,
        onSuccess: () => navigation.navigate('CartCheckout'),
      });
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setReordering(false);
    }
  };

  if (loading || !order) {
    return (
      <ScreenWrapper edges={['left', 'right', 'bottom']}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </ScreenWrapper>
    );
  }

  const visual = getBusinessVisual(order.businessType, colors);
  const cardStyle = [
    styles.card,
    { backgroundColor: colors.surface },
    platformShadow(1),
  ];

  return (
    <ScreenWrapper edges={['left', 'right', 'bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={cardStyle}>
          <View style={styles.headerRow}>
            <View
              style={[styles.iconBox, { backgroundColor: visual.tintBg }]}
            >
              <Ionicons name={visual.icon} size={20} color={visual.tintFg} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.orderNum, { color: colors.textSecondary }]}>
                Buyurtma #{order.orderNumber}
              </Text>
              <Text style={[styles.bizName, { color: colors.textPrimary }]}>
                {order.businessName}
              </Text>
            </View>
          </View>
          <OrderStatusStepper
            status={order.status}
            businessType={order.businessType}
          />
        </View>

        <View style={cardStyle}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Buyurtma tarkibi
          </Text>
          {order.items.map((item) => (
            <View key={item.id} style={styles.row}>
              <Text style={[styles.itemText, { color: colors.textPrimary }]}>
                {item.itemName} × {item.quantity}
              </Text>
              <Text style={[styles.itemPrice, { color: colors.textPrimary }]}>
                {formatSom(item.lineTotal)}
              </Text>
            </View>
          ))}
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.row}>
            <Text style={[styles.muted, { color: colors.textSecondary }]}>
              Mahsulotlar
            </Text>
            <Text style={[styles.itemPrice, { color: colors.textPrimary }]}>
              {formatSom(order.subtotal)}
            </Text>
          </View>
          {order.discountAmount > 0 ? (
            <View style={styles.row}>
              <Text style={[styles.muted, { color: colors.success }]}>
                Promokod {order.promoCode ? `(${order.promoCode})` : ''}
              </Text>
              <Text style={[styles.itemPrice, { color: colors.success }]}>
                -{formatSom(order.discountAmount)}
              </Text>
            </View>
          ) : null}
          <View style={styles.row}>
            <Text style={[styles.muted, { color: colors.textSecondary }]}>
              Yetkazish
            </Text>
            <Text style={[styles.itemPrice, { color: colors.textPrimary }]}>
              {order.deliveryFee > 0 ? formatSom(order.deliveryFee) : 'Bepul'}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={[styles.totalLabel, { color: colors.textPrimary }]}>
              Jami
            </Text>
            <Text style={[styles.totalPrice, { color: colors.textPrimary }]}>
              {formatSom(order.totalAmount)}
            </Text>
          </View>
        </View>

        <View style={cardStyle}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Tafsilotlar
          </Text>
          <Text style={[styles.infoLine, { color: colors.textSecondary }]}>
            Manzil: {order.deliveryAddress}
          </Text>
          <Text style={[styles.infoLine, { color: colors.textSecondary }]}>
            Telefon: {order.customerPhone}
          </Text>
          {order.scheduledFor ? (
            <Text style={[styles.infoLine, { color: colors.textSecondary }]}>
              Belgilangan vaqt: {order.scheduledFor}
            </Text>
          ) : null}
          {order.note ? (
            <Text style={[styles.infoLine, { color: colors.textSecondary }]}>
              Izoh: {order.note}
            </Text>
          ) : null}

          <View style={styles.quickRow}>
            {order.businessPhone ? (
              <Pressable
                onPress={() => void callPhoneNumber(order.businessPhone)}
                style={[styles.quickBtn, { backgroundColor: colors.primarySoft }]}
              >
                <Ionicons
                  name="call-outline"
                  size={15}
                  color={colors.primary}
                />
                <Text style={[styles.quickBtnText, { color: colors.primary }]}>
                  Biznesga qo‘ng‘iroq
                </Text>
              </Pressable>
            ) : null}
            {order.businessAddress || order.deliveryAddress ? (
              <Pressable
                onPress={() =>
                  void openInMaps(
                    order.businessAddress || order.deliveryAddress,
                    order.businessName
                  )
                }
                style={[styles.quickBtn, { backgroundColor: colors.surfaceSubtle }]}
              >
                <Ionicons
                  name="map-outline"
                  size={15}
                  color={colors.textPrimary}
                />
                <Text
                  style={[styles.quickBtnText, { color: colors.textPrimary }]}
                >
                  Xaritada ochish
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() =>
                navigation.navigate('Support', {
                  orderId: order.id,
                  orderNumber: order.orderNumber,
                })
              }
              style={[styles.quickBtn, { backgroundColor: colors.surfaceSubtle }]}
            >
              <Ionicons
                name="headset-outline"
                size={15}
                color={colors.textPrimary}
              />
              <Text
                style={[styles.quickBtnText, { color: colors.textPrimary }]}
              >
                Yordam
              </Text>
            </Pressable>
          </View>
        </View>

        {order.status === 'COMPLETED' ? (
          <View style={cardStyle}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {order.review ? 'Sizning bahoyingiz' : 'Xizmatni baholang'}
            </Text>
            {order.review ? (
              <View style={styles.reviewDoneBox}>
                <View style={styles.starsRow}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Ionicons
                      key={star}
                      name={
                        star <= order.review!.rating ? 'star' : 'star-outline'
                      }
                      size={20}
                      color={colors.warning}
                    />
                  ))}
                  <Text
                    style={[styles.ratingLabel, { color: colors.textPrimary }]}
                  >
                    {order.review.rating}.0 / 5
                  </Text>
                </View>
                {order.review.comment ? (
                  <Text
                    style={[styles.infoLine, { color: colors.textSecondary }]}
                  >
                    “{order.review.comment}”
                  </Text>
                ) : null}
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                <View style={styles.starsRow}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Pressable
                      key={star}
                      onPress={() => setReviewRating(star)}
                      hitSlop={6}
                    >
                      <Ionicons
                        name={star <= reviewRating ? 'star' : 'star-outline'}
                        size={28}
                        color={colors.warning}
                      />
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  value={reviewComment}
                  onChangeText={setReviewComment}
                  placeholder="Taassurotingizni yozing (ixtiyoriy)"
                  placeholderTextColor={colors.textTertiary}
                  multiline
                  style={[
                    styles.reviewInput,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      color: colors.textPrimary,
                    },
                  ]}
                />
                <PrimaryButton
                  title="Bahoni yuborish"
                  onPress={handleSubmitReview}
                  loading={reviewSubmitting}
                />
              </View>
            )}
          </View>
        ) : null}

        {order.status === 'COMPLETED' || order.status === 'CANCELLED' ? (
          <PrimaryButton
            title="Buyurtmani takrorlash"
            onPress={handleReorder}
            loading={reordering}
          />
        ) : null}

        {order.status === 'PENDING' ? (
          <PrimaryButton
            title="Buyurtmani bekor qilish"
            variant="danger"
            onPress={handleCancel}
            loading={cancelling}
          />
        ) : null}
      </ScrollView>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: 16, gap: 12, paddingBottom: 32 },
  card: {
    borderRadius: 18,
    borderCurve: 'continuous',
    padding: 16,
    gap: 10,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderNum: { fontSize: 12, fontWeight: '600' },
  bizName: { fontSize: 18, fontWeight: '700', letterSpacing: -0.3 },
  sectionTitle: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemText: { fontSize: 14, flex: 1 },
  itemPrice: { fontSize: 14, fontWeight: '600', ...typography.tabular },
  muted: { fontSize: 13 },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 4 },
  totalLabel: { fontSize: 16, fontWeight: '700' },
  totalPrice: { fontSize: 18, fontWeight: '700', ...typography.tabular },
  infoLine: { fontSize: 14, lineHeight: 20 },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  quickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: radius.pill,
  },
  quickBtnText: { fontSize: 13, fontWeight: '600' },
  reviewDoneBox: { gap: 6 },
  starsRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ratingLabel: { fontSize: 14, fontWeight: '700', marginLeft: 4 },
  reviewInput: {
    minHeight: 76,
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    textAlignVertical: 'top',
  },
});
