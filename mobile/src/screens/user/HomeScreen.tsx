import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BusinessCard } from '../../components/BusinessCard';
import { EmptyState } from '../../components/EmptyState';
import { GlassSurface } from '../../components/GlassSurface';
import { PrimaryButton } from '../../components/PrimaryButton';
import { RemoteImage } from '../../components/RemoteImage';
import { ScreenWrapper } from '../../components/ScreenWrapper';
import { SearchInput } from '../../components/SearchInput';
import { useAddresses } from '../../context/AddressesContext';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useFavorites } from '../../context/FavoritesContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { formatSom } from '../../i18n/translations';
import { api } from '../../services/api';
import { platformShadow, radius, typography } from '../../theme/tokens';
import {
  Business,
  BusinessType,
  CatalogItem,
  Order,
  Promotion,
  PromotionTone,
} from '../../types/models';
import { detectCurrentAddress } from '../../utils/locationHelper';

export function HomeScreen() {
  const navigation = useNavigation<any>();
  const { user } = useAuth();
  const { t } = useLanguage();
  const { colors, isDark } = useTheme();
  const { showToast } = useToast();
  const { favoriteIds } = useFavorites();
  const { addresses, defaultAddress, addAddress, setAsDefault } = useAddresses();
  const {
    totalItemsCount,
    totalAmount,
    business: cartBiz,
    deliveryAddress,
    setDeliveryAddress,
  } = useCart();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [featuredBusinesses, setFeaturedBusinesses] = useState<Business[]>([]);
  const [selectedPromo, setSelectedPromo] = useState<Promotion | null>(null);
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [draftAddress, setDraftAddress] = useState(deliveryAddress);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsCoords, setGpsCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);

  useEffect(() => {
    if (defaultAddress?.addressLine) {
      setDeliveryAddress(defaultAddress.addressLine);
    }
  }, [defaultAddress?.addressLine, setDeliveryAddress]);
  const [searchResults, setSearchResults] = useState<{
    businesses: Business[];
    items: Array<
      CatalogItem & { businessName: string; businessType: BusinessType }
    >;
  } | null>(null);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [homeRes, ordersRes] = await Promise.all([
        api.getHomeFeed(),
        user
          ? api.getMyOrders().catch(() => ({ orders: [] as Order[] }))
          : Promise.resolve({ orders: [] as Order[] }),
      ]);
      setPromotions(homeRes.promotions);
      setFeaturedBusinesses(homeRes.featuredBusinesses);
      const ongoing =
        ordersRes.orders.find(
          (o) => o.status !== 'COMPLETED' && o.status !== 'CANCELLED'
        ) ?? null;
      setActiveOrder(ongoing);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
      if (searchQuery.trim().length > 0) return undefined;
      const timer = setInterval(() => {
        void loadData();
      }, 12000);
      return () => clearInterval(timer);
    }, [loadData, searchQuery])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void loadData();
      }
    });
    return () => sub.remove();
  }, [loadData]);

  const handleDebouncedSearch = useCallback(async (text: string) => {
    setSearchQuery(text);
    const trimmed = text.trim();
    if (!trimmed) {
      setSearchResults(null);
      return;
    }
    try {
      const res = await api.searchPlatform(trimmed);
      setSearchResults(res);
    } catch {
      // Keep UI responsive on transient error
    }
  }, []);

  const openBusiness = useCallback(
    (biz: Business) => {
      navigation.navigate('BusinessDetail', { businessId: biz.id });
    },
    [navigation]
  );

  const openList = useCallback(
    (type?: BusinessType, title?: string) => {
      navigation.navigate('BusinessList', {
        type,
        title,
      });
    },
    [navigation]
  );

  const handlePromoPress = useCallback(
    (promo: Promotion) => {
      if (promo.businessId) {
        navigation.navigate('BusinessDetail', { businessId: promo.businessId });
      } else {
        setSelectedPromo(promo);
      }
    },
    [navigation]
  );

  const getToneColors = useCallback(
    (tone: PromotionTone) => {
      switch (tone) {
        case 'emerald':
          return { bg: colors.successSoft, fg: colors.success };
        case 'amber':
          return { bg: colors.warningSoft, fg: colors.warning };
        case 'slate':
          return { bg: colors.surfaceSubtle, fg: colors.textPrimary };
        case 'cobalt':
        default:
          return { bg: colors.primarySoft, fg: colors.primary };
      }
    },
    [colors]
  );

  const displayBusinesses = useMemo(() => {
    if (searchResults) return searchResults.businesses;
    return featuredBusinesses;
  }, [searchResults, featuredBusinesses]);

  const tiles = [
    {
      key: 'SHOP',
      title: t.home.shops,
      icon: 'bag-handle' as const,
      tintFg: colors.primary,
      tintBg: colors.primarySoft,
      onPress: () => openList('SHOP', t.home.shops),
    },
    {
      key: 'CAFE',
      title: t.home.cafes,
      icon: 'restaurant' as const,
      tintFg: colors.warning,
      tintBg: colors.warningSoft,
      onPress: () => openList('CAFE', t.home.cafes),
    },
    {
      key: 'SERVICE',
      title: t.home.services,
      icon: 'cut' as const,
      tintFg: colors.success,
      tintBg: colors.successSoft,
      onPress: () => openList('SERVICE', t.home.services),
    },
    {
      key: 'CATALOG',
      title: 'Katalog',
      icon: 'grid' as const,
      tintFg: colors.info,
      tintBg: colors.infoSoft,
      onPress: () => navigation.navigate('CatalogTab'),
    },
  ];

  const renderHeader = () => (
    <View style={styles.headerBlock}>
      {/* Apple Top Action Bar */}
      <View style={styles.topHeader}>
        <Pressable
          onPress={() => navigation.navigate('ProfileMenu')}
          hitSlop={10}
        >
          <GlassSurface
            variant="clear"
            interactive
            style={styles.topIconBtn}
          >
            <Ionicons
              name="person-outline"
              size={18}
              color={colors.textPrimary}
            />
          </GlassSurface>
        </Pressable>

        {totalItemsCount > 0 && cartBiz ? (
          <Pressable
            onPress={() => navigation.navigate('CartCheckout')}
            style={[styles.topPill, { backgroundColor: colors.primary }]}
          >
            <Ionicons name="bag-handle" size={14} color="#FFFFFF" />
            <Text style={styles.topPillText}>{totalItemsCount}</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => navigation.navigate('OrdersTab')}
            hitSlop={8}
          >
            <GlassSurface
              variant="clear"
              interactive
              style={styles.topIconBtn}
            >
              <Ionicons
                name="receipt-outline"
                size={18}
                color={colors.textPrimary}
              />
            </GlassSurface>
          </Pressable>
        )}
      </View>

      {/* Apple Large Title */}
      <Text style={[styles.largeBrandTitle, { color: colors.textPrimary }]}>
        ZaraMarket
      </Text>

      {/* Apple Inset Location Row */}
      <Pressable
        onPress={() => {
          setDraftAddress(deliveryAddress);
          setAddressModalOpen(true);
        }}
        style={({ pressed }) => [
          styles.locRow,
          { backgroundColor: colors.surface },
          platformShadow(1, isDark),
          pressed && Platform.OS === 'ios' && { opacity: 0.85 },
        ]}
      >
        <View style={[styles.locIconBox, { backgroundColor: colors.primarySoft }]}>
          <Ionicons name="location" size={17} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text
            style={[styles.locTitle, { color: colors.textPrimary }]}
            numberOfLines={1}
          >
            {deliveryAddress || t.home.deliveryAddress}
          </Text>
          <Text style={[styles.locSub, { color: colors.textSecondary }]}>
            Yetkazish manzilini tanlash
          </Text>
        </View>
        <Ionicons
          name="chevron-forward"
          size={16}
          color={colors.textTertiary}
        />
      </Pressable>

      {/* Native iOS Search Bar */}
      <SearchInput
        value={searchQuery}
        onDebouncedChange={handleDebouncedSearch}
        placeholder={t.home.searchPlaceholder}
      />

      {/* 2×2 Apple Bento Category Tiles */}
      {!searchResults ? (
        <View style={styles.gridWrap}>
          {tiles.map((item) => (
            <Pressable
              key={item.key}
              onPress={item.onPress}
              style={({ pressed }) => [
                styles.gridTile,
                { backgroundColor: colors.surface },
                platformShadow(1, isDark),
                pressed && Platform.OS === 'ios' && { opacity: 0.84 },
              ]}
            >
              <View
                style={[styles.gridIconCircle, { backgroundColor: item.tintBg }]}
              >
                <Ionicons name={item.icon} size={22} color={item.tintFg} />
              </View>
              <Text style={[styles.gridTitle, { color: colors.textPrimary }]}>
                {item.title}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {activeOrder ? (
        <Pressable
          onPress={() =>
            navigation.navigate('OrderDetail', { orderId: activeOrder.id })
          }
          style={[
            styles.activeOrderCard,
            { backgroundColor: colors.ledgerBg },
          ]}
        >
          <View
            style={[styles.activeDot, { backgroundColor: colors.success }]}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.activeTitle}>
              {activeOrder.businessName} · #{activeOrder.orderNumber}
            </Text>
            <Text style={[styles.activeStatus, { color: colors.ledgerAccent }]}>
              {t.orderStatus[activeOrder.status]}
            </Text>
          </View>
          <Ionicons
            name="chevron-forward"
            size={18}
            color={colors.ledgerMuted}
          />
        </Pressable>
      ) : null}

      {!searchResults ? (
        <>
          {/* Yangiliklar va Aksiyalar */}
          {promotions.length > 0 ? (
            <View style={styles.sectionBlock}>
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                Yangiliklar va aksiyalar
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.promoScroll}
              >
                {promotions.map((promo) => {
                  const tone = getToneColors(promo.accentTone);
                  return (
                    <Pressable
                      key={promo.id}
                      onPress={() => handlePromoPress(promo)}
                      style={({ pressed }) => [
                        styles.promoCard,
                        { backgroundColor: colors.surface },
                        platformShadow(1, isDark),
                        pressed && Platform.OS === 'ios' && { opacity: 0.88 },
                      ]}
                    >
                      <View style={styles.promoTop}>
                        <View
                          style={[
                            styles.promoBadge,
                            { backgroundColor: tone.bg },
                          ]}
                        >
                          <Text
                            style={[styles.promoBadgeText, { color: tone.fg }]}
                          >
                            {promo.badgeText ||
                              (promo.kind === 'PROMO' ? 'AKSIYA' : 'YANGILIK')}
                          </Text>
                        </View>
                        {promo.businessName ? (
                          <Ionicons
                            name="arrow-forward"
                            size={15}
                            color={colors.textTertiary}
                          />
                        ) : null}
                      </View>
                      <Text
                        style={[
                          styles.promoTitle,
                          { color: colors.textPrimary },
                        ]}
                        numberOfLines={2}
                      >
                        {promo.title}
                      </Text>
                      {promo.subtitle ? (
                        <Text
                          style={[
                            styles.promoSub,
                            { color: colors.textSecondary },
                          ]}
                          numberOfLines={2}
                        >
                          {promo.subtitle}
                        </Text>
                      ) : null}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {/* Admin belgilagan do'konlar */}
          <View style={styles.featuredHeader}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {t.home.popularTitle}
            </Text>
            <View style={styles.featuredActions}>
              {favoriteIds.length > 0 ? (
                <Pressable
                  onPress={() =>
                    navigation.navigate('BusinessList', {
                      favoritesOnly: true,
                      title: 'Sevimlilar',
                    })
                  }
                  style={[
                    styles.favHeaderPill,
                    { backgroundColor: colors.dangerSoft },
                  ]}
                  hitSlop={8}
                >
                  <Ionicons name="heart" size={13} color={colors.danger} />
                  <Text
                    style={[
                      styles.favHeaderText,
                      { color: colors.textPrimary },
                    ]}
                  >
                    {favoriteIds.length}
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => navigation.navigate('CatalogTab')}
                style={styles.seeAllBtn}
                hitSlop={8}
              >
                <Text style={[styles.seeAllText, { color: colors.primary }]}>
                  Barchasi
                </Text>
                <Ionicons
                  name="chevron-forward"
                  size={15}
                  color={colors.primary}
                />
              </Pressable>
            </View>
          </View>
        </>
      ) : (
        <View style={styles.sectionBlock}>
          {searchResults.items.length > 0 ? (
            <>
              <Text
                style={[styles.sectionTitle, { color: colors.textPrimary }]}
              >
                Mahsulot va xizmatlar
              </Text>
              {searchResults.items.slice(0, 6).map((itm) => (
                <Pressable
                  key={itm.id}
                  onPress={() =>
                    navigation.navigate('BusinessDetail', {
                      businessId: itm.businessId,
                    })
                  }
                  style={[
                    styles.searchItemRow,
                    { backgroundColor: colors.tileBg },
                  ]}
                >
                  <RemoteImage
                    uri={itm.imageUrl}
                    style={styles.searchItemThumb}
                  />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.searchItemName,
                        { color: colors.textPrimary },
                      ]}
                    >
                      {itm.name}
                    </Text>
                    <Text
                      style={[
                        styles.searchItemBiz,
                        { color: colors.textSecondary },
                      ]}
                    >
                      {itm.businessName}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.searchItemPrice,
                      { color: colors.textPrimary },
                    ]}
                  >
                    {formatSom(itm.price)}
                  </Text>
                </Pressable>
              ))}
            </>
          ) : null}
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Topilgan bizneslar
          </Text>
        </View>
      )}
    </View>
  );

  return (
    <ScreenWrapper>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={displayBusinesses}
          keyExtractor={(item) => item.id}
          renderItem={({ item, index }) => (
            <View
              style={[
                styles.featuredItemWrap,
                { backgroundColor: colors.surface },
                index === 0 && styles.featuredFirst,
                index === displayBusinesses.length - 1 && styles.featuredLast,
                platformShadow(1, isDark),
              ]}
            >
              <BusinessCard
                business={item}
                onPress={openBusiness}
                showDivider={index < displayBusinesses.length - 1}
              />
            </View>
          )}
          ListHeaderComponent={renderHeader}
          ListEmptyComponent={
            <EmptyState
              icon={searchResults ? 'search-outline' : 'storefront-outline'}
              title={
                searchResults
                  ? 'Hech narsa topilmadi'
                  : 'Asosiy sahifada tanlangan do‘konlar yo‘q'
              }
              subtitle={
                searchResults
                  ? 'Boshqa kalit so‘z bilan qidirib ko‘ring'
                  : 'Barcha do‘kon, kafe va xizmatlarni Katalog bo‘limida ko‘ring'
              }
            />
          }
          contentContainerStyle={styles.listContent}
          removeClippedSubviews
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={5}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadData();
              }}
            />
          }
        />
      )}

      {/* Delivery Address Picker Modal */}
      <Modal visible={addressModalOpen} animationType="slide" transparent>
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
                Yetkazish manzili
              </Text>
              <Pressable
                onPress={() => setAddressModalOpen(false)}
                hitSlop={10}
              >
                <Ionicons name="close" size={22} color={colors.textPrimary} />
              </Pressable>
            </View>

            {addresses.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.savedAddrRow}
              >
                {addresses.map((addr) => {
                  const active = deliveryAddress === addr.addressLine;
                  return (
                    <Pressable
                      key={addr.id}
                      onPress={() => {
                        setDeliveryAddress(addr.addressLine);
                        setDraftAddress(addr.addressLine);
                        void setAsDefault(addr.id);
                        setAddressModalOpen(false);
                      }}
                      style={[
                        styles.savedAddrChip,
                        {
                          backgroundColor: active
                            ? colors.activeChipBg
                            : colors.tileBg,
                          borderColor: active
                            ? colors.activeChipBg
                            : colors.border,
                        },
                      ]}
                    >
                      <Ionicons
                        name={
                          addr.label === 'Uy'
                            ? 'home-outline'
                            : addr.label === 'Ish'
                              ? 'briefcase-outline'
                              : 'location-outline'
                        }
                        size={14}
                        color={
                          active ? colors.activeChipText : colors.textPrimary
                        }
                      />
                      <Text
                        style={[
                          styles.savedAddrText,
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

            <PrimaryButton
              title={
                gpsLoading
                  ? 'Joylashuv aniqlanmoqda...'
                  : 'Joriy joylashuvim (GPS)'
              }
              variant="outline"
              icon="navigate-outline"
              loading={gpsLoading}
              onPress={async () => {
                setGpsLoading(true);
                try {
                  const res = await detectCurrentAddress();
                  if (!res.ok) {
                    showToast(res.error, 'error');
                    return;
                  }
                  setDraftAddress(res.addressLine);
                  setGpsCoords({
                    latitude: res.latitude,
                    longitude: res.longitude,
                  });
                  showToast('Joriy joylashuv aniqlandi', 'success');
                } finally {
                  setGpsLoading(false);
                }
              }}
            />

            <TextInput
              value={draftAddress}
              onChangeText={(txt) => {
                setDraftAddress(txt);
                setGpsCoords(null);
              }}
              placeholder="Masalan: Zarafshon sh., 3-mikrorayon"
              placeholderTextColor={colors.textTertiary}
              style={[
                styles.addrInput,
                {
                  backgroundColor: colors.surfaceSubtle,
                  color: colors.textPrimary,
                },
              ]}
            />

            <Pressable
              onPress={() => {
                setAddressModalOpen(false);
                navigation.navigate('Addresses');
              }}
              style={styles.manageAddrLink}
            >
              <Ionicons
                name="bookmark-outline"
                size={15}
                color={colors.primary}
              />
              <Text style={[styles.manageAddrText, { color: colors.primary }]}>
                Saqlangan manzillarni boshqarish
              </Text>
            </Pressable>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <PrimaryButton
                title="Bekor qilish"
                variant="outline"
                onPress={() => setAddressModalOpen(false)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                title="Saqlash"
                onPress={async () => {
                  const clean = draftAddress.trim();
                  if (clean.length >= 3) {
                    setDeliveryAddress(clean);
                    if (addresses.length === 0 || gpsCoords) {
                      try {
                        await addAddress({
                          label: addresses.length === 0 ? 'Uy' : 'GPS manzil',
                          addressLine: clean,
                          latitude: gpsCoords?.latitude ?? null,
                          longitude: gpsCoords?.longitude ?? null,
                          isDefault: true,
                        });
                      } catch {
                        // Local cart address already updated
                      }
                    }
                  }
                  setAddressModalOpen(false);
                }}
                style={{ flex: 1 }}
              />
            </View>
          </GlassSurface>
        </View>
      </Modal>

      {/* General News / Promotion Detail Modal */}
      <Modal visible={!!selectedPromo} animationType="slide" transparent>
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
            {selectedPromo ? (
              <>
                <View style={styles.modalHeader}>
                  <View
                    style={[
                      styles.promoBadge,
                      {
                        backgroundColor: getToneColors(
                          selectedPromo.accentTone
                        ).bg,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.promoBadgeText,
                        {
                          color: getToneColors(selectedPromo.accentTone).fg,
                        },
                      ]}
                    >
                      {selectedPromo.badgeText ||
                        (selectedPromo.kind === 'PROMO'
                          ? 'AKSIYA'
                          : 'YANGILIK')}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => setSelectedPromo(null)}
                    hitSlop={10}
                  >
                    <Ionicons
                      name="close"
                      size={22}
                      color={colors.textPrimary}
                    />
                  </Pressable>
                </View>
                <Text
                  style={[styles.modalTitle, { color: colors.textPrimary }]}
                >
                  {selectedPromo.title}
                </Text>
                {selectedPromo.subtitle ? (
                  <Text
                    style={[
                      styles.promoModalBody,
                      { color: colors.textSecondary },
                    ]}
                  >
                    {selectedPromo.subtitle}
                  </Text>
                ) : null}
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <PrimaryButton
                    title="Yopish"
                    variant="outline"
                    onPress={() => setSelectedPromo(null)}
                    style={{ flex: 1 }}
                  />
                  <PrimaryButton
                    title="Katalogga o‘tish"
                    onPress={() => {
                      setSelectedPromo(null);
                      navigation.navigate('CatalogTab');
                    }}
                    style={{ flex: 1 }}
                  />
                </View>
              </>
            ) : null}
          </GlassSurface>
        </View>
      </Modal>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { paddingHorizontal: 16, paddingBottom: 32 },
  headerBlock: { gap: 14, paddingTop: 6, paddingBottom: 12 },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 38,
  },
  largeBrandTitle: {
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -0.9,
    lineHeight: 40,
  },
  topPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 32,
    borderRadius: radius.pill,
    gap: 5,
  },
  topPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
    ...typography.tabular,
  },
  topIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    borderCurve: 'continuous',
    padding: 12,
  },
  locIconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  locTitle: { fontSize: 15, fontWeight: '600', letterSpacing: -0.2 },
  locSub: { fontSize: 12, marginTop: 1 },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  gridTile: {
    width: '48.4%',
    borderRadius: 18,
    borderCurve: 'continuous',
    paddingVertical: 16,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  gridIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridTitle: { fontSize: 15, fontWeight: '600', letterSpacing: -0.2, flex: 1 },
  activeOrderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderCurve: 'continuous',
    padding: 14,
    gap: 10,
  },
  activeDot: { width: 8, height: 8, borderRadius: 4 },
  activeTitle: { fontWeight: '600', fontSize: 14, color: '#FFFFFF' },
  activeStatus: { fontWeight: '500', fontSize: 12, marginTop: 2 },
  sectionBlock: { gap: 10 },
  sectionTitle: { fontSize: 20, fontWeight: '700', letterSpacing: -0.4 },
  promoScroll: { gap: 10, paddingVertical: 2 },
  promoCard: {
    width: 248,
    borderRadius: 18,
    borderCurve: 'continuous',
    padding: 16,
    gap: 8,
  },
  promoTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  promoBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  promoBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  promoTitle: { fontSize: 15, fontWeight: '700', letterSpacing: -0.2, lineHeight: 20 },
  promoSub: { fontSize: 13, lineHeight: 18 },
  featuredHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  featuredItemWrap: {
    paddingHorizontal: 14,
  },
  featuredFirst: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  },
  featuredLast: {
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
  },
  featuredActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  favHeaderPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  favHeaderText: { fontSize: 12, fontWeight: '600', ...typography.tabular },
  seeAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  seeAllText: { fontSize: 14, fontWeight: '600' },
  searchItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderCurve: 'continuous',
    padding: 12,
    gap: 10,
  },
  searchItemThumb: {
    width: 42,
    height: 42,
    borderRadius: 10,
    borderCurve: 'continuous',
  },
  searchItemName: { fontSize: 15, fontWeight: '600' },
  searchItemBiz: { fontSize: 12 },
  searchItemPrice: { fontSize: 14, fontWeight: '700', ...typography.tabular },
  modalOverlay: { flex: 1, justifyContent: 'flex-end' },
  modalCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    paddingTop: 10,
    paddingBottom: 32,
    gap: 14,
  },
  grabber: {
    width: 36,
    height: 5,
    borderRadius: 2.5,
    alignSelf: 'center',
    marginBottom: 4,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: { fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  promoModalBody: { fontSize: 15, lineHeight: 22 },
  addrInput: {
    height: 46,
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingHorizontal: 14,
    fontSize: 15,
  },
  savedAddrRow: { gap: 8 },
  savedAddrChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
  },
  savedAddrText: { fontSize: 12, fontWeight: '600' },
  manageAddrLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  manageAddrText: { fontSize: 14, fontWeight: '600' },
});
