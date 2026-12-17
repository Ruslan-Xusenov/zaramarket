import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CatalogItemCard } from '../../components/CatalogItemCard';
import { EmptyState } from '../../components/EmptyState';
import { GlassSurface } from '../../components/GlassSurface';
import { PrimaryButton } from '../../components/PrimaryButton';
import { RemoteImage } from '../../components/RemoteImage';
import { ScreenWrapper } from '../../components/ScreenWrapper';
import { useCart } from '../../context/CartContext';
import { useFavorites } from '../../context/FavoritesContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { formatSom } from '../../i18n/translations';
import { api } from '../../services/api';
import { platformShadow, radius, typography } from '../../theme/tokens';
import { Business, BusinessReview, CatalogItem } from '../../types/models';
import { confirmAction } from '../../utils/confirmAction';
import {
  callPhoneNumber,
  openInMaps,
  shareBusiness,
} from '../../utils/externalActions';

export function BusinessDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const { colors } = useTheme();
  const { isFavorite, toggleFavorite } = useFavorites();
  const businessId: string = route.params.businessId;

  const {
    business: cartBiz,
    totalItemsCount,
    subtotal,
    getItemQuantity,
    addItem,
    replaceCartWithItem,
    decrementItem,
  } = useCart();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [business, setBusiness] = useState<Business | null>(null);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [reviews, setReviews] = useState<BusinessReview[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('Hammasi');
  const [selectedItem, setSelectedItem] = useState<CatalogItem | null>(null);

  const loadDetail = useCallback(async () => {
    try {
      const res = await api.getBusinessDetail(businessId);
      setBusiness(res.business);
      setItems(res.items);
      setReviews(res.reviews ?? []);
      navigation.setOptions({ title: res.business.name });
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [businessId, navigation, showToast]);

  useEffect(() => {
    setLoading(true);
    setSelectedCategory('Hammasi');
    setSelectedItem(null);
    void loadDetail();
  }, [businessId, loadDetail]);

  const categories = useMemo(() => {
    const set = new Set(items.map((i) => i.categoryName));
    return ['Hammasi', ...Array.from(set)];
  }, [items]);

  const filteredItems = useMemo(() => {
    if (selectedCategory === 'Hammasi') return items;
    return items.filter((i) => i.categoryName === selectedCategory);
  }, [items, selectedCategory]);

  const handleAdd = useCallback(
    (item: CatalogItem) => {
      if (!business) return;
      if (!business.isOpen) {
        showToast('Bu biznes hozir yopiq', 'error');
        return;
      }
      const status = addItem(business, item);
      if (status === 'CONFLICT_BUSINESS') {
        confirmAction({
          title: 'Savatni almashtirasizmi?',
          message: `Savatda "${cartBiz?.name}" buyurtmasi bor. Uni tozalab "${business.name}" dan qo‘shasizmi?`,
          confirmText: 'Ha, yangilash',
          onConfirm: () => replaceCartWithItem(business, item),
        });
      }
    },
    [business, cartBiz, addItem, replaceCartWithItem, showToast]
  );

  const handleRemove = useCallback(
    (item: CatalogItem) => {
      decrementItem(item.id);
    },
    [decrementItem]
  );

  if (loading) {
    return (
      <ScreenWrapper edges={['left', 'right', 'bottom']}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </ScreenWrapper>
    );
  }

  if (!business) {
    return (
      <ScreenWrapper edges={['left', 'right', 'bottom']}>
        <View style={[styles.center, { padding: 24, gap: 16 }]}>
          <EmptyState
            icon="storefront-outline"
            title="Biznes topilmadi"
            subtitle="Ushbu do‘kon yoki kafe hozirda faol emas"
          />
          <PrimaryButton
            title="Orqaga qaytish"
            onPress={() => navigation.goBack()}
            style={{ width: 200 }}
          />
        </View>
      </ScreenWrapper>
    );
  }

  const showFloatingCart = totalItemsCount > 0 && cartBiz?.id === business.id;
  const fav = isFavorite(business.id);

  return (
    <ScreenWrapper edges={['left', 'right']}>
      <FlatList
        data={filteredItems}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <CatalogItemCard
            item={item}
            quantity={
              cartBiz?.id === business.id ? getItemQuantity(item.id) : 0
            }
            disabled={!business.isOpen}
            onPress={setSelectedItem}
            onAdd={handleAdd}
            onRemove={handleRemove}
          />
        )}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.coverWrap}>
              <RemoteImage
                uri={business.imageUrl}
                style={[styles.coverImage, { backgroundColor: colors.tileBg }]}
              />
              <View style={styles.coverOverlay}>
                <Pressable
                  onPress={() => toggleFavorite(business.id)}
                  hitSlop={8}
                >
                  <GlassSurface
                    variant="clear"
                    interactive
                    style={styles.coverGlassBtn}
                  >
                    <Ionicons
                      name={fav ? 'heart' : 'heart-outline'}
                      size={18}
                      color={fav ? colors.danger : colors.textPrimary}
                    />
                  </GlassSurface>
                </Pressable>
                <Pressable
                  onPress={() =>
                    void shareBusiness({
                      name: business.name,
                      description: business.description,
                      address: business.address,
                      phone: business.phone,
                    })
                  }
                  hitSlop={8}
                >
                  <GlassSurface
                    variant="clear"
                    interactive
                    style={styles.coverGlassBtn}
                  >
                    <Ionicons
                      name="share-social-outline"
                      size={18}
                      color={colors.textPrimary}
                    />
                  </GlassSurface>
                </Pressable>
              </View>
            </View>
            <View style={styles.summaryBlock}>
              <View style={styles.metaRow}>
                <Ionicons name="star" size={14} color={colors.warning} />
                <Text style={[styles.metaBold, { color: colors.textPrimary }]}>
                  {business.rating.toFixed(1)}
                </Text>
                <Text style={[styles.metaMuted, { color: colors.textSecondary }]}>
                  · {business.estimatedMinutes} daq ·{' '}
                  {business.deliveryFee > 0
                    ? formatSom(business.deliveryFee)
                    : 'Bepul'}
                  {!business.isOpen ? ' · Yopiq' : ''}
                </Text>
              </View>
              {business.description ? (
                <Text style={[styles.desc, { color: colors.textSecondary }]}>
                  {business.description}
                </Text>
              ) : null}
              <Text style={[styles.addr, { color: colors.textTertiary }]}>
                {business.address}
              </Text>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.actionsRow}
              >
                <Pressable
                  onPress={() => toggleFavorite(business.id)}
                  style={[
                    styles.actionPill,
                    {
                      backgroundColor: fav ? colors.dangerSoft : colors.tileBg,
                      borderColor: fav ? colors.danger : colors.border,
                    },
                  ]}
                >
                  <Ionicons
                    name={fav ? 'heart' : 'heart-outline'}
                    size={15}
                    color={fav ? colors.danger : colors.textPrimary}
                  />
                  <Text
                    style={[
                      styles.actionText,
                      { color: fav ? colors.danger : colors.textPrimary },
                    ]}
                  >
                    {fav ? 'Saqlangan' : 'Sevimli'}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => void callPhoneNumber(business.phone)}
                  style={[
                    styles.actionPill,
                    {
                      backgroundColor: colors.tileBg,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Ionicons
                    name="call-outline"
                    size={15}
                    color={colors.textPrimary}
                  />
                  <Text
                    style={[styles.actionText, { color: colors.textPrimary }]}
                  >
                    Qo‘ng‘iroq
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() =>
                    void openInMaps(business.address, business.name)
                  }
                  style={[
                    styles.actionPill,
                    {
                      backgroundColor: colors.tileBg,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Ionicons
                    name="map-outline"
                    size={15}
                    color={colors.textPrimary}
                  />
                  <Text
                    style={[styles.actionText, { color: colors.textPrimary }]}
                  >
                    Xarita
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() =>
                    void shareBusiness({
                      name: business.name,
                      description: business.description,
                      address: business.address,
                      phone: business.phone,
                    })
                  }
                  style={[
                    styles.actionPill,
                    {
                      backgroundColor: colors.surfaceSubtle,
                    },
                  ]}
                >
                  <Ionicons
                    name="share-social-outline"
                    size={15}
                    color={colors.textPrimary}
                  />
                  <Text
                    style={[styles.actionText, { color: colors.textPrimary }]}
                  >
                    Ulashish
                  </Text>
                </Pressable>
              </ScrollView>
            </View>

            {categories.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.catRow}
              >
                {categories.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <Pressable
                      key={cat}
                      onPress={() => setSelectedCategory(cat)}
                      style={[
                        styles.catPill,
                        {
                          backgroundColor: active
                            ? colors.activeChipBg
                            : colors.surfaceSubtle,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.catText,
                          {
                            color: active
                              ? colors.activeChipText
                              : colors.textPrimary,
                          },
                        ]}
                      >
                        {cat}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            icon="albums-outline"
            title="Hozircha ro‘yxat bo‘sh"
            subtitle="Tez orada yangi bandlar qo‘shiladi"
          />
        }
        ListFooterComponent={
          reviews.length > 0 ? (
            <View style={styles.reviewsSection}>
              <Text style={[styles.reviewsTitle, { color: colors.textPrimary }]}>
                Mijozlar baholari ({reviews.length})
              </Text>
              {reviews.map((rev) => (
                <View
                  key={rev.id}
                  style={[
                    styles.reviewCard,
                    {
                      backgroundColor: colors.surface,
                    },
                  ]}
                >
                  <View style={styles.reviewHeader}>
                    <Text
                      style={[styles.reviewAuthor, { color: colors.textPrimary }]}
                    >
                      {rev.customerName}
                    </Text>
                    <View style={styles.starsRow}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Ionicons
                          key={star}
                          name={star <= rev.rating ? 'star' : 'star-outline'}
                          size={13}
                          color={colors.warning}
                        />
                      ))}
                    </View>
                  </View>
                  {rev.comment ? (
                    <Text
                      style={[
                        styles.reviewComment,
                        { color: colors.textSecondary },
                      ]}
                    >
                      {rev.comment}
                    </Text>
                  ) : null}
                  <Text
                    style={[styles.reviewDate, { color: colors.textTertiary }]}
                  >
                    {new Date(rev.createdAt).toLocaleDateString()}
                  </Text>
                </View>
              ))}
            </View>
          ) : undefined
        }
        contentContainerStyle={[
          styles.listContent,
          showFloatingCart && { paddingBottom: 100 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadDetail();
            }}
          />
        }
        removeClippedSubviews
      />

      <Modal
        visible={Boolean(selectedItem)}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedItem(null)}
      >
        <View
          style={[styles.modalOverlay, { backgroundColor: colors.overlayBg }]}
        >
          <GlassSurface variant="sheet" style={styles.modalCard}>
            <View
              style={[styles.grabber, { backgroundColor: colors.borderStrong }]}
            />
            {selectedItem ? (
              (() => {
                const qty =
                  cartBiz?.id === business.id
                    ? getItemQuantity(selectedItem.id)
                    : 0;
                const outOfStock =
                  selectedItem.stockQty !== null && selectedItem.stockQty <= 0;
                const maxReached =
                  selectedItem.stockQty !== null &&
                  qty >= selectedItem.stockQty;
                return (
                  <>
                    <View style={styles.modalTopBar}>
                      <View
                        style={[
                          styles.modalCatPill,
                          { backgroundColor: colors.primarySoft },
                        ]}
                      >
                        <Text
                          style={[
                            styles.modalCatText,
                            { color: colors.primary },
                          ]}
                        >
                          {selectedItem.categoryName} · {business.name}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => setSelectedItem(null)}
                        hitSlop={10}
                      >
                        <Ionicons
                          name="close"
                          size={22}
                          color={colors.textPrimary}
                        />
                      </Pressable>
                    </View>

                    <View
                      style={[
                        styles.modalImageBox,
                        { backgroundColor: colors.tileBg },
                      ]}
                    >
                      <RemoteImage
                        uri={selectedItem.imageUrl}
                        style={styles.modalImage}
                        fallback={
                          <Ionicons
                            name="pricetag-outline"
                            size={44}
                            color={colors.textTertiary}
                          />
                        }
                      />
                    </View>

                    <View style={styles.modalBody}>
                      <Text
                        style={[
                          styles.modalItemName,
                          { color: colors.textPrimary },
                        ]}
                      >
                        {selectedItem.name}
                      </Text>
                      <Text
                        style={[
                          styles.modalItemPrice,
                          { color: colors.textPrimary },
                        ]}
                      >
                        {formatSom(selectedItem.price)}
                        <Text
                          style={[
                            styles.modalItemUnit,
                            { color: colors.textTertiary },
                          ]}
                        >
                          {' '}
                          / {selectedItem.unit}
                        </Text>
                      </Text>
                      {selectedItem.description ? (
                        <Text
                          style={[
                            styles.modalItemDesc,
                            { color: colors.textSecondary },
                          ]}
                        >
                          {selectedItem.description}
                        </Text>
                      ) : null}
                      {selectedItem.stockQty !== null ? (
                        <Text
                          style={[
                            styles.modalStock,
                            {
                              color: outOfStock
                                ? colors.danger
                                : colors.textSecondary,
                            },
                          ]}
                        >
                          {outOfStock
                            ? 'Hozircha tugagan'
                            : `Omborda mavjud: ${selectedItem.stockQty} ${selectedItem.unit}`}
                        </Text>
                      ) : null}
                    </View>

                    <View style={styles.modalFooter}>
                      {qty > 0 ? (
                        <View
                          style={[
                            styles.modalStepper,
                            { backgroundColor: colors.surfaceSubtle },
                          ]}
                        >
                          <Pressable
                            onPress={() => handleRemove(selectedItem)}
                            style={[
                              styles.modalStepBtn,
                              { backgroundColor: colors.surface },
                            ]}
                          >
                            <Ionicons
                              name="remove"
                              size={18}
                              color={colors.textPrimary}
                            />
                          </Pressable>
                          <Text
                            style={[
                              styles.modalQtyText,
                              { color: colors.textPrimary },
                            ]}
                          >
                            {qty}
                          </Text>
                          <Pressable
                            onPress={() => handleAdd(selectedItem)}
                            disabled={!business.isOpen || maxReached}
                            style={[
                              styles.modalStepBtn,
                              { backgroundColor: colors.primary },
                              (!business.isOpen || maxReached) && {
                                opacity: 0.45,
                              },
                            ]}
                          >
                            <Ionicons name="add" size={18} color="#FFFFFF" />
                          </Pressable>
                        </View>
                      ) : null}

                      <PrimaryButton
                        title={
                          !business.isOpen
                            ? 'Biznes hozir yopiq'
                            : outOfStock
                              ? 'Tugagan'
                              : qty > 0
                                ? 'Davom etish'
                                : 'Savatga qo‘shish'
                        }
                        disabled={!business.isOpen || outOfStock}
                        onPress={() => {
                          if (qty === 0) {
                            handleAdd(selectedItem);
                          }
                          setSelectedItem(null);
                        }}
                        style={{ flex: 1 }}
                      />
                    </View>
                  </>
                );
              })()
            ) : null}
          </GlassSurface>
        </View>
      </Modal>

      {showFloatingCart ? (
        <GlassSurface
          variant="regular"
          intensity={76}
          style={[
            styles.cartBar,
            {
              bottom: Math.max(insets.bottom, 10),
            },
            platformShadow(3),
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.cartCount, { color: colors.textSecondary }]}>
              {totalItemsCount} ta tanlandi
            </Text>
            <Text style={[styles.cartTotal, { color: colors.textPrimary }]}>
              {formatSom(subtotal)}
            </Text>
          </View>
          <PrimaryButton
            title="Buyurtma berish"
            onPress={() => navigation.navigate('CartCheckout')}
            style={{ minWidth: 160 }}
          />
        </GlassSurface>
      ) : null}
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 16, paddingBottom: 32 },
  header: { gap: 12, marginBottom: 12 },
  coverWrap: { position: 'relative' },
  coverImage: {
    width: '100%',
    height: 168,
    borderRadius: radius.lg,
  },
  coverOverlay: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    gap: 8,
  },
  coverGlassBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryBlock: { gap: 4, paddingBottom: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaBold: { fontSize: 13, fontWeight: '700', ...typography.tabular },
  metaMuted: { fontSize: 13, ...typography.tabular },
  desc: { fontSize: 13, lineHeight: 19, marginTop: 2 },
  addr: { fontSize: 12 },
  actionsRow: { gap: 8, paddingTop: 10 },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: radius.pill,
  },
  actionText: { fontSize: 13, fontWeight: '600' },
  reviewsSection: { marginTop: 20, gap: 10 },
  reviewsTitle: { fontSize: 18, fontWeight: '700', letterSpacing: -0.3 },
  reviewCard: {
    borderRadius: 16,
    borderCurve: 'continuous',
    padding: 14,
    gap: 6,
  },
  reviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  reviewAuthor: { fontSize: 14, fontWeight: '600' },
  starsRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  reviewComment: { fontSize: 14, lineHeight: 19 },
  reviewDate: { fontSize: 12 },
  catRow: { gap: 8 },
  catPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.pill,
  },
  catText: { fontSize: 13, fontWeight: '600' },
  cartBar: {
    position: 'absolute',
    left: 14,
    right: 14,
    borderRadius: 28,
    borderCurve: 'continuous',
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cartCount: { fontSize: 12, fontWeight: '500' },
  cartTotal: { fontSize: 18, fontWeight: '700', ...typography.tabular },
  modalOverlay: { flex: 1, justifyContent: 'flex-end' },
  modalCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 34 : 22,
    gap: 14,
  },
  grabber: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    marginBottom: 2,
  },
  modalTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  modalCatPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    flexShrink: 1,
  },
  modalCatText: { fontSize: 12, fontWeight: '600' },
  modalImageBox: {
    width: '100%',
    height: 196,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  modalImage: { width: '100%', height: '100%' },
  modalBody: { gap: 6 },
  modalItemName: { fontSize: 22, fontWeight: '700', letterSpacing: -0.4 },
  modalItemPrice: { fontSize: 19, fontWeight: '700', ...typography.tabular },
  modalItemUnit: { fontSize: 14, fontWeight: '400' },
  modalItemDesc: { fontSize: 14, lineHeight: 20, marginTop: 2 },
  modalStock: { fontSize: 12, fontWeight: '500', marginTop: 2 },
  modalFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 4,
  },
  modalStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.pill,
    padding: 4,
    gap: 12,
  },
  modalStepBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalQtyText: {
    fontSize: 16,
    fontWeight: '700',
    minWidth: 22,
    textAlign: 'center',
    ...typography.tabular,
  },
});
