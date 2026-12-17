import { useNavigation, useRoute } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BusinessCard } from '../../components/BusinessCard';
import { EmptyState } from '../../components/EmptyState';
import { ScreenWrapper } from '../../components/ScreenWrapper';
import { SearchInput } from '../../components/SearchInput';
import { useFavorites } from '../../context/FavoritesContext';
import { useTheme } from '../../context/ThemeContext';
import { api } from '../../services/api';
import { platformShadow, radius } from '../../theme/tokens';
import { Business, BusinessType, ServiceCategory } from '../../types/models';

type ListFilterKey = BusinessType | 'ALL' | 'FAVORITES';

const TYPE_FILTERS: Array<{ key: ListFilterKey; label: string }> = [
  { key: 'ALL', label: 'Barchasi' },
  { key: 'FAVORITES', label: 'Sevimlilar' },
  { key: 'SHOP', label: 'Do‘konlar' },
  { key: 'CAFE', label: 'Kafelar' },
  { key: 'SERVICE', label: 'Xizmatlar' },
];

export function BusinessListScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { colors, isDark } = useTheme();
  const { favoriteIds } = useFavorites();
  const initialType: BusinessType | undefined = route.params?.type;
  const initialFavoritesOnly: boolean = Boolean(route.params?.favoritesOnly);
  const initialCatId: string | undefined = route.params?.serviceCategoryId;

  const [selectedType, setSelectedType] = useState<ListFilterKey>(
    initialFavoritesOnly ? 'FAVORITES' : (initialType ?? 'ALL')
  );
  const [selectedCatId, setSelectedCatId] = useState<string | undefined>(
    initialCatId
  );
  const [search, setSearch] = useState('');
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadList = useCallback(async () => {
    try {
      const apiType =
        selectedType === 'ALL' || selectedType === 'FAVORITES'
          ? undefined
          : selectedType;
      const [bizRes, catRes] = await Promise.all([
        api.getBusinesses({
          type: apiType,
          serviceCategoryId:
            selectedType === 'SERVICE' ? selectedCatId : undefined,
          search: search.trim() || undefined,
        }),
        selectedType === 'SERVICE'
          ? api.getHomeFeed().then((r) => r.serviceCategories)
          : Promise.resolve([] as ServiceCategory[]),
      ]);
      setBusinesses(bizRes.businesses);
      setCategories(catRes);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedType, selectedCatId, search]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const displayedBusinesses = useMemo(() => {
    if (selectedType !== 'FAVORITES') return businesses;
    const favSet = new Set(favoriteIds);
    return businesses.filter((b) => favSet.has(b.id));
  }, [businesses, selectedType, favoriteIds]);

  return (
    <ScreenWrapper edges={['left', 'right', 'bottom']}>
      <View style={styles.topControls}>
        <SearchInput
          value={search}
          onDebouncedChange={setSearch}
          placeholder="Do‘kon, kafe yoki xizmat qidirish..."
        />

        {!initialType ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
          >
            {TYPE_FILTERS.map((f) => {
              const active = selectedType === f.key;
              return (
                <Pressable
                  key={f.key}
                  onPress={() => {
                    setSelectedType(f.key);
                    if (f.key !== 'SERVICE') setSelectedCatId(undefined);
                  }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active
                        ? colors.activeChipBg
                        : colors.surfaceSubtle,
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
        ) : null}

        {selectedType === 'SERVICE' && categories.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
          >
            <Pressable
              onPress={() => setSelectedCatId(undefined)}
              style={[
                styles.chip,
                {
                  backgroundColor: !selectedCatId
                    ? colors.activeChipBg
                    : colors.surfaceSubtle,
                },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  {
                    color: !selectedCatId
                      ? colors.activeChipText
                      : colors.textPrimary,
                  },
                ]}
              >
                Barcha xizmatlar
              </Text>
            </Pressable>
            {categories.map((cat) => {
              const active = selectedCatId === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setSelectedCatId(cat.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active
                        ? colors.activeChipBg
                        : colors.surfaceSubtle,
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
                    {cat.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={displayedBusinesses}
          keyExtractor={(item) => item.id}
          renderItem={({ item, index }) => (
            <View
              style={[
                styles.cardItemWrap,
                { backgroundColor: colors.surface },
                index === 0 && styles.cardFirst,
                index === displayedBusinesses.length - 1 && styles.cardLast,
                platformShadow(1, isDark),
              ]}
            >
              <BusinessCard
                business={item}
                onPress={(b) =>
                  navigation.navigate('BusinessDetail', { businessId: b.id })
                }
                showDivider={index < displayedBusinesses.length - 1}
              />
            </View>
          )}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            selectedType === 'FAVORITES' ? (
              <EmptyState
                icon="heart-outline"
                title="Sevimlilar ro‘yxati bo‘sh"
                subtitle="Yoqtirgan do‘kon yoki kafedagi yurakcha belgisini bosing"
              />
            ) : (
              <EmptyState
                icon="storefront-outline"
                title="Hozircha bizneslar topilmadi"
                subtitle="Boshqa kategoriya yoki qidiruv so‘zini tanlang"
              />
            )
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadList();
              }}
            />
          }
          removeClippedSubviews
          initialNumToRender={10}
        />
      )}
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  topControls: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10, gap: 10 },
  pageTitle: { fontSize: 28, fontWeight: '700', letterSpacing: -0.6 },
  chipsRow: { gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.pill,
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 16, paddingTop: 4, paddingBottom: 32 },
  cardItemWrap: {
    paddingHorizontal: 14,
  },
  cardFirst: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  },
  cardLast: {
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
  },
});
