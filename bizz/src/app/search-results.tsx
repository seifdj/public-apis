import { useRouter } from 'expo-router';
import { ArrowUpDown, BellPlus, ChevronLeft, Clock, Search, SearchX, SlidersHorizontal, Truck, X } from '@/ui/icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useMyProfile } from '@/features/account/hooks';
import { SearchViewToggle } from '@/features/feed/ViewToggle';
import { useCategories, useSubcategories } from '@/features/posts/hooks';
import { logSearch } from '@/features/search/api';
import { FiltersSheet, SINCE_CHOICES } from '@/features/search/FiltersSheet';
import { useAlertActions, useSearchResults, useShops } from '@/features/search/hooks';
import { useShopRatings } from '@/features/reviews/hooks';
import { PlaceChip } from '@/features/search/PlaceChip';
import { ResultRow } from '@/features/search/ResultRow';
import { ResultTile } from '@/features/search/ResultTile';
import { SortSheet } from '@/features/search/SortSheet';
import type { FeedItem } from '@/features/social/api';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';
import { subcategoriesOf } from '@/lib/subcategories';
import { usePlaceStore } from '@/store/place';
import { countActiveFilters, emptyFilters, useSearchStore } from '@/store/search';
import { useSearchHistory } from '@/store/searchHistory';
import { useUiStore } from '@/store/ui';
import { colors, fontScale, spacing } from '@/theme/theme';
import { Avatar, Chip, EmptyState, Halos, IconButton, PillButton, Text, TextField } from '@/ui';

/** Résultats de recherche : barre, filtres et tri, boutiques correspondantes, nombre d'annonces, mosaïque ou liste, alerte. */
export default function SearchResultsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { filters, setFilters } = useSearchStore();
  const addRecent = useSearchHistory((s) => s.add);
  const view = useUiStore((s) => s.searchView);
  const setView = useUiStore((s) => s.setSearchView);
  const profile = useMyProfile().data;
  const categoriesData = useCategories().data;
  const categories = useMemo(() => categoriesData ?? [], [categoriesData]);
  const [input, setInput] = useState(filters.query);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const results = useSearchResults(filters);
  // shops come with the words typed, or with the category chosen: the directory side of the search
  const wantsShops = filters.query.trim().length >= 2 || filters.categoryId !== null;
  const shops = useShops({ query: filters.query, categoryId: filters.categoryId, type: filters.type, group: filters.group, limit: 8, enabled: wantsShops });
  const place = usePlaceStore((s) => s.place);
  const { create } = useAlertActions();

  const items = useMemo(() => results.data?.pages.flatMap((p) => p.items) ?? [], [results.data]);
  const total = results.data?.pages[0]?.total ?? 0;
  const ratings = useShopRatings(items.map((i) => i.shop_id)).data ?? {};
  const categoryLabels = useMemo(() => new Map(categories.map((c) => [c.id, c.label])), [categories]);
  const category = categories.find((c) => c.id === filters.categoryId);
  const subcategories = subcategoriesOf(useSubcategories().data ?? [], filters.categoryId);
  const showDetails = !!category && (subcategories.length > 0 || category.audience);
  const since = SINCE_CHOICES.find((c) => c.hours !== null && c.hours === filters.sinceHours);
  const activeCount = countActiveFilters(filters);
  const matchingShops = wantsShops ? (shops.data ?? []) : [];
  const grid = view === 'grid';

  // Each search typed is counted once, with what it found, to know which trades are missing.
  const logged = useRef('');
  const shopsSettled = shops.isSuccess || shops.isError;
  const cityId = place.mode === 'city' ? place.city.id : (profile?.city_id ?? null);
  useEffect(() => {
    const query = filters.query.trim();
    if (query.length < 2 || !results.isSuccess || !shopsSettled) return;
    const key = `${query.toLowerCase()}|${filters.categoryId ?? ''}`;
    if (logged.current === key) return;
    logged.current = key;
    void logSearch(query, filters.categoryId, cityId, total + matchingShops.length).catch(() => {});
  }, [filters.query, filters.categoryId, results.isSuccess, shopsSettled, cityId, total, matchingShops.length]);

  const submit = () => {
    const query = input.trim();
    setNotice(null);
    setFilters({ query, sort: query && filters.sort === 'recent' ? 'relevance' : filters.sort });
    addRecent({ query, categoryId: filters.categoryId, categoryLabel: category?.label ?? null });
  };

  const createAlert = () => {
    if (!filters.query.trim() && filters.categoryId === null) {
      setNotice({ text: fr.search.alertNeedsCriterion, error: true });
      return;
    }
    create.mutate({ filters, profileCityId: profile?.city_id ?? null }, { onSuccess: () => setNotice({ text: fr.search.alertCreated, error: false }), onError: (e) => setNotice({ text: toUserMessage(e), error: true }) });
  };

  const openPost = (item: FeedItem) => router.push({ pathname: '/post/[id]', params: { id: item.id } });

  const header = (
    <View>
      {matchingShops.length > 0 ? (
        <View style={styles.shops}>
          <Text variant="label" tone="secondary">
            {fr.search.shops}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shopsRow}>
            {matchingShops.map((shop) => (
              <Pressable
                key={shop.id}
                accessibilityRole="button"
                accessibilityLabel={shop.name}
                onPress={() => router.push({ pathname: '/shop/[slug]', params: { slug: shop.slug } })}
                style={styles.shop}
                testID="result-shop"
              >
                <Avatar name={shop.name} uri={shop.avatar_url} size={52} />
                <Text variant="label" numberOfLines={1} style={styles.shopName}>
                  {shop.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
      <View style={styles.countRow}>
        <Text variant="h3" style={styles.flex} testID="result-count" accessibilityLiveRegion="polite">
          {results.isPending ? fr.common.loading : fr.search.total(total)}
        </Text>
        <SearchViewToggle view={view} onChange={setView} />
      </View>
      <PillButton
        label={fr.search.createAlert}
        size="sm"
        variant="secondary"
        icon={<BellPlus color={colors.primary} size={16} />}
        loading={create.isPending}
        onPress={createAlert}
        style={styles.alert}
        testID="create-alert"
      />
      {notice ? (
        <Text variant="caption" tone={notice.error ? 'danger' : 'success'} style={styles.notice} accessibilityLiveRegion="polite" testID="alert-notice">
          {notice.text}
        </Text>
      ) : null}
    </View>
  );

  return (
    <View style={styles.root}>
      <Halos />
      <View style={[styles.top, { paddingTop: insets.top + spacing.md }]}>
        <View style={styles.bar}>
          <IconButton label={fr.common.back} icon={<ChevronLeft color={colors.primary} size={22} />} onPress={() => router.back()} />
          <View style={styles.flex}>
            <TextField
              label={fr.search.title}
              hideLabel
              value={input}
              onChangeText={setInput}
              placeholder={fr.search.placeholder}
              returnKeyType="search"
              autoCorrect={false}
              onSubmitEditing={submit}
              left={<Search color={colors.muted} size={18} />}
              right={input ? <IconButton label={fr.search.clearInput} size={30} icon={<X color={colors.textSecondary} size={16} />} onPress={() => setInput('')} testID="results-input-clear" /> : undefined}
              testID="results-input"
            />
          </View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipsBar} keyboardShouldPersistTaps="handled">
          <Chip label={fr.search.filtersCount(activeCount)} selected={activeCount > 0} icon={<SlidersHorizontal color={colors.primary} size={14} />} onPress={() => setFiltersOpen(true)} testID="open-filters" />
          <Chip
            label={fr.search.sortChip(fr.search.sorts[filters.sort])}
            selected={filters.sort !== 'relevance'}
            icon={<ArrowUpDown color={colors.primary} size={14} />}
            onPress={() => setSortOpen(true)}
            testID="open-sort"
          />
          <PlaceChip selected={filters.nearbyOnly} />
          {category ? <Chip label={category.label} selected icon={<X color={colors.primary} size={12} />} onPress={() => setFilters({ categoryId: null })} testID="chip-category" /> : null}
          {filters.group ? <Chip label={fr.search.groups[filters.group]} selected icon={<X color={colors.primary} size={12} />} onPress={() => setFilters({ group: null })} testID="chip-group" /> : null}
          {filters.type ? <Chip label={fr.post.types[filters.type]} selected icon={<X color={colors.primary} size={12} />} onPress={() => setFilters({ type: null })} /> : null}
          {since ? <Chip label={since.label} selected icon={<Clock color={colors.primary} size={14} />} onPress={() => setFilters({ sinceHours: null })} testID="chip-since" /> : null}
          <Chip
            label={fr.delivery.quickFilter}
            selected={filters.deliveryOnly}
            icon={<Truck color={colors.primary} size={14} />}
            onPress={() => setFilters({ deliveryOnly: !filters.deliveryOnly })}
            testID="chip-delivery"
          />
          {activeCount > 0 ? (
            <Chip label={fr.search.clearFilters} onPress={() => setFilters({ ...emptyFilters, query: filters.query, sort: filters.sort === 'distance' ? 'relevance' : filters.sort })} testID="clear-filters" />
          ) : null}
        </ScrollView>
        {showDetails ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
            style={styles.subBar}
            keyboardShouldPersistTaps="handled"
            accessibilityLabel={fr.search.subcategoriesLabel(category.label)}
            testID="subcategory-row"
          >
            {subcategories.length > 0 ? (
              <>
                <Chip label={fr.search.allOfCategory} selected={filters.subcategoryId === null} onPress={() => setFilters({ subcategoryId: null })} testID="sub-all" />
                {subcategories.map((s) => (
                  <Chip key={s.id} label={s.label} selected={filters.subcategoryId === s.id} onPress={() => setFilters({ subcategoryId: filters.subcategoryId === s.id ? null : s.id })} testID={`sub-${s.slug}`} />
                ))}
              </>
            ) : null}
            {category.audience ? (
              <>
                {subcategories.length > 0 ? <View style={styles.subSeparator} /> : null}
                {(['women', 'men'] as const).map((a) => (
                  <Chip key={a} label={fr.post.audiences[a]} selected={filters.audience === a} onPress={() => setFilters({ audience: filters.audience === a ? null : a })} testID={`audience-${a}`} />
                ))}
              </>
            ) : null}
          </ScrollView>
        ) : null}
      </View>

      {results.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : (
        <FlatList<FeedItem>
          // a list cannot change its number of columns once mounted: one list per view
          key={view}
          data={items}
          keyExtractor={(item) => item.id}
          numColumns={grid ? 2 : 1}
          columnWrapperStyle={grid ? styles.row : undefined}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + spacing.xxl }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          ListEmptyComponent={
            <EmptyState icon={<SearchX color={colors.primary} size={28} />} title={results.isError ? fr.errors.network : fr.search.empty.title} description={results.isError ? undefined : fr.search.empty.body} />
          }
          onEndReached={() => results.hasNextPage && !results.isFetchingNextPage && void results.fetchNextPage()}
          onEndReachedThreshold={0.6}
          ListFooterComponent={results.isFetchingNextPage ? <ActivityIndicator color={colors.primary} style={styles.loader} /> : undefined}
          renderItem={({ item, index }) => (
            <Animated.View entering={FadeInDown.delay(Math.min(index, 7) * 45).duration(260)} style={grid ? styles.cell : undefined}>
              {grid ? (
                <ResultTile item={item} rating={ratings[item.shop_id]} onPress={() => openPost(item)} />
              ) : (
                <ResultRow item={item} categoryLabel={categoryLabels.get(item.category_id)} rating={ratings[item.shop_id]} onPress={() => openPost(item)} />
              )}
            </Animated.View>
          )}
        />
      )}

      <FiltersSheet
        visible={filtersOpen}
        filters={filters}
        onClose={() => setFiltersOpen(false)}
        onApply={(next) => {
          setNotice(null);
          setFilters(next);
          setFiltersOpen(false);
        }}
      />
      <SortSheet
        visible={sortOpen}
        sort={filters.sort}
        distanceAvailable
        onClose={() => setSortOpen(false)}
        onChange={(sort) => {
          setFilters({ sort });
          setSortOpen(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  top: { paddingHorizontal: spacing.screen },
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chipsBar: { flexGrow: 0, marginTop: spacing.md, marginHorizontal: -spacing.screen },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.screen, alignItems: 'center' },
  subBar: { flexGrow: 0, marginTop: spacing.sm, marginHorizontal: -spacing.screen },
  subSeparator: { width: 1, height: 20, backgroundColor: colors.border, marginHorizontal: spacing.xs },
  list: { paddingHorizontal: spacing.screen, paddingTop: spacing.md },
  row: { gap: spacing.md },
  cell: { flex: 1, maxWidth: '50%', marginBottom: spacing.lg, paddingRight: 0 },
  loader: { marginVertical: spacing.xxl },
  shops: { marginBottom: spacing.lg, gap: spacing.sm },
  shopsRow: { gap: spacing.lg },
  shop: { alignItems: 'center', width: 72, gap: 4 },
  shopName: { ...fontScale.s11, maxWidth: 72 },
  countRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm, gap: spacing.md },
  alert: { alignSelf: 'flex-start', marginBottom: spacing.md },
  notice: { marginBottom: spacing.md },
});
