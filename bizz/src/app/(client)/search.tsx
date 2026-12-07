import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { CategoryIcon } from '@/features/posts/CategoryPicker';
import { useCategories } from '@/features/posts/hooks';
import { useCategoryCounts, useCategorySuggestions, useSearchTrends, useShops } from '@/features/search/hooks';
import { PlaceChip } from '@/features/search/PlaceChip';
import { ShopRow } from '@/features/search/ShopRow';
import { fr } from '@/i18n/fr';
import type { Category, PostType } from '@/lib/database.types';
import { OFFER_GROUPS, OFFER_TYPES, type OfferGroup } from '@/lib/offer';
import { useDebounced } from '@/lib/useDebounced';
import { type SearchFilters, useSearchStore } from '@/store/search';
import { type RecentSearch, useSearchHistory } from '@/store/searchHistory';
import { categoryTint, colors, fonts, fontScale, radius, shadows, spacing } from '@/theme/theme';
import { Appear, Chip, EmptyState, GlassCard, IconButton, PressableScale, Screen, Segmented, Skeleton, Text, TextField } from '@/ui';
import { ArrowRight, ChevronDown, ChevronRight, Clock, LayoutGrid, Search, Store, X } from '@/ui/icons';

/** Lower case without accents, to compare what is typed with category names. */
function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function SuggestionRow({ icon, title, detail, onPress, first, testID, trailing }: { icon: ReactNode; title: string; detail?: string; onPress: () => void; first?: boolean; testID?: string; trailing?: ReactNode }) {
  return (
    <View style={[styles.suggestion, !first && styles.separated]}>
      <PressableScale accessibilityRole="button" accessibilityLabel={detail ? `${title}, ${detail}` : title} onPress={onPress} haptic="none" pressedScale={0.99} style={styles.suggestionMain} testID={testID}>
        <View style={styles.suggestionIcon}>{icon}</View>
        <View style={styles.flex}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {title}
          </Text>
          {detail ? (
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
        </View>
      </PressableScale>
      {trailing}
    </View>
  );
}

function recentTitle(r: RecentSearch): string {
  return r.query || r.categoryLabel || '';
}

/** Categories shown before « Voir les N catégories ». Two rows of three. */
const FIRST_CATEGORIES = 6;
const COLUMNS = 3;

type GroupChoice = OfferGroup | 'all';
const GROUP_OPTIONS: { value: GroupChoice; label: string; testID: string }[] = [
  { value: 'all', label: fr.search.groups.all, testID: 'search-group-all' },
  { value: 'objects', label: fr.search.groups.objects, testID: 'search-group-objects' },
  { value: 'services', label: fr.search.groups.services, testID: 'search-group-services' },
];

function rowsOf<T>(items: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += size) rows.push(items.slice(i, i + size));
  return rows;
}

/** A word too wide for a third of the screen at 13 px (« Déménagement »): the label drops to 11 px rather than breaking the word. */
const longWord = (label: string) => label.split(/\s+/).some((w) => w.length > 11);

/** A tinted category tile: icon on a white disc, name, and how many posts there are around the place. */
/** `count`: a number, 'loading' while it is fetched, or null when it could not be fetched (the tile then shows no count). */
function CategoryTile({ category, count, onPress }: { category: Category; count: number | 'loading' | null; onPress: () => void }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={typeof count === 'number' ? fr.search.categoryLabel(category.label, count) : category.label}
      onPress={onPress}
      pressedScale={0.96}
      style={[styles.tile, { backgroundColor: categoryTint(category.slug) }]}
      testID={`search-category-${category.slug}`}
    >
      <View style={styles.tileIcon}>
        <CategoryIcon name={category.icon} color={colors.text} size={18} />
      </View>
      <View style={styles.tileText}>
        <Text variant="label" style={[styles.tileLabel, longWord(category.label) && styles.tileLabelSmall]} numberOfLines={2}>
          {category.label}
        </Text>
        {count === 'loading' ? <Skeleton width={52} height={10} /> : count !== null ? <Text style={styles.tileCount}>{fr.search.categoryCount(count)}</Text> : null}
      </View>
    </PressableScale>
  );
}

/** 5. Recherche (maquettes B et D, 2026-12-06) : barre de recherche, « Tout / Objets / Prestations » et lieu, puis les catégories en tuiles avec le nombre d'annonces autour, les recherches récentes, les tendances près de toi, les vendeurs près de toi. */
export default function SearchScreen() {
  const router = useRouter();
  const start = useSearchStore((s) => s.start);
  const categories = useCategories().data ?? [];
  const group = useSearchStore((s) => s.homeGroup);
  const setGroup = useSearchStore((s) => s.setHomeGroup);
  const counts = useCategoryCounts(group);
  const trends = useSearchTrends(group);
  const [allCategories, setAllCategories] = useState(false);
  const [shopType, setShopType] = useState<PostType | null>(null);
  const shops = useShops({ type: shopType, group: shopType ? null : group, limit: 12 });
  const [query, setQuery] = useState('');
  const recent = useSearchHistory((s) => s.recent);
  const addRecent = useSearchHistory((s) => s.add);
  const removeRecent = useSearchHistory((s) => s.remove);
  const clearRecent = useSearchHistory((s) => s.clear);
  const typed = query.trim();
  const suggestions = useCategorySuggestions(useDebounced(typed, 250), group);

  const go = (patch: Partial<SearchFilters>) => {
    const categoryId = patch.categoryId ?? null;
    addRecent({ query: patch.query ?? '', categoryId, categoryLabel: categories.find((c) => c.id === categoryId)?.label ?? null });
    start({ ...patch, group });
    setQuery('');
    router.push('/search-results');
  };
  const submit = () => {
    if (typed) go({ query: typed });
  };

  const folded = fold(typed);
  const categoryMatches = folded ? categories.filter((c) => fold(c.label).includes(folded)).slice(0, 3) : [];
  const recentMatches = folded ? recent.filter((r) => fold(recentTitle(r)).startsWith(folded) && fold(r.query) !== folded).slice(0, 3) : [];
  const inCategories = typed.length >= 2 ? (suggestions.data ?? []) : [];

  const chooseGroup = (choice: GroupChoice) => {
    const next = choice === 'all' ? null : choice;
    setGroup(next);
    setAllCategories(false);
    if (shopType && next && !OFFER_GROUPS[next].includes(shopType)) setShopType(null);
  };
  const shopTypes = group ? OFFER_GROUPS[group] : OFFER_TYPES;
  // on one side, only the categories that have something there; until the counts arrive, placeholders
  const sideCategories = !group || counts.isError ? categories : counts.data ? categories.filter((c) => (counts.data.get(c.id) ?? 0) > 0) : null;
  const shownCategories = sideCategories ? (allCategories ? sideCategories : sideCategories.slice(0, FIRST_CATEGORIES)) : [];
  const categoryRows = rowsOf(shownCategories, COLUMNS);
  const countOf = (id: number): number | 'loading' | null => (counts.data ? (counts.data.get(id) ?? 0) : counts.isError ? null : 'loading');
  const trendList = trends.data ?? [];

  return (
    <Screen withTabBar>
      <Appear>
        <Text variant="h1">{fr.search.title}</Text>
        <View style={styles.block}>
          <TextField
            label={fr.search.title}
            hideLabel
            value={query}
            onChangeText={setQuery}
            placeholder={fr.search.groupPlaceholders[group ?? 'all']}
            returnKeyType="search"
            autoCorrect={false}
            onSubmitEditing={submit}
            left={<Search color={colors.text} size={20} strokeWidth={2.4} />}
            right={
              query.trim() ? <IconButton label={fr.search.go} variant="primary" size={34} icon={<ArrowRight color={colors.textOnPrimary} size={18} strokeWidth={2.6} />} onPress={submit} testID="search-go" /> : undefined
            }
            style={styles.input}
            testID="search-input"
          />
        </View>
        <View style={styles.groups}>
          <Segmented label={fr.search.groupLabel} options={GROUP_OPTIONS} value={group ?? 'all'} onChange={chooseGroup} testID="search-groups" />
          {group ? (
            <Text variant="caption" tone="secondary" style={styles.groupHint}>
              {fr.search.groupHints[group]}
            </Text>
          ) : null}
        </View>
        <View style={styles.placeRow}>
          <PlaceChip />
        </View>
      </Appear>

      {typed ? (
        <GlassCard style={styles.suggestions} testID="search-suggestions">
          <SuggestionRow first icon={<Search color={colors.text} size={18} />} title={typed} detail={fr.search.everywhere} onPress={() => go({ query: typed })} testID="suggestion-query" />
          {inCategories.map((c) => (
            <SuggestionRow
              key={`cat-${c.categoryId}`}
              icon={<Search color={colors.textSecondary} size={18} />}
              title={`${typed} ${fr.search.inCategory(c.label)}`}
              detail={fr.search.suggestionCount(c.count)}
              onPress={() => go({ query: typed, categoryId: c.categoryId })}
              testID="suggestion-in-category"
            />
          ))}
          {categoryMatches.map((c) => (
            <SuggestionRow
              key={`match-${c.id}`}
              icon={<LayoutGrid color={colors.textSecondary} size={18} />}
              title={c.label}
              detail={fr.search.categoryMatch}
              onPress={() => go({ categoryId: c.id })}
              testID="suggestion-category"
            />
          ))}
          {recentMatches.map((r) => (
            <SuggestionRow
              key={`recent-${r.query}-${r.categoryId ?? 0}`}
              icon={<Clock color={colors.textSecondary} size={18} />}
              title={recentTitle(r)}
              detail={r.query && r.categoryLabel ? fr.search.inCategory(r.categoryLabel) : undefined}
              onPress={() => go({ query: r.query, categoryId: r.categoryId })}
              testID="suggestion-recent"
            />
          ))}
        </GlassCard>
      ) : (
        <>
          <Appear index={1}>
            <Text variant="h3" style={styles.section}>
              {fr.search.categories}
            </Text>
            {sideCategories === null ? (
              <View style={styles.grid}>
                {[0, 1].map((r) => (
                  <View key={r} style={styles.gridRow}>
                    {[0, 1, 2].map((i) => (
                      <View key={i} style={styles.tileSkeleton}>
                        <Skeleton height={104} />
                      </View>
                    ))}
                  </View>
                ))}
              </View>
            ) : sideCategories.length === 0 ? (
              <Text tone="secondary" testID="search-group-empty">
                {fr.search.groupEmpty}
              </Text>
            ) : null}
            <View style={styles.grid} testID="search-categories">
              {categoryRows.map((row) => (
                <View key={row.map((c) => c.id).join('-')} style={styles.gridRow}>
                  {row.map((category) => (
                    <CategoryTile key={category.id} category={category} count={countOf(category.id)} onPress={() => go({ categoryId: category.id, nearbyOnly: true })} />
                  ))}
                  {Array.from({ length: COLUMNS - row.length }, (_, i) => (
                    <View key={`gap-${i}`} style={styles.tileGap} />
                  ))}
                </View>
              ))}
            </View>
            {sideCategories && sideCategories.length > FIRST_CATEGORIES ? (
              <PressableScale
                accessibilityRole="button"
                accessibilityState={{ expanded: allCategories }}
                onPress={() => setAllCategories((v) => !v)}
                haptic="none"
                pressedScale={0.98}
                style={styles.more}
                testID="search-categories-toggle"
              >
                <Text variant="button">{allCategories ? fr.search.lessCategories : fr.search.moreCategories(sideCategories.length)}</Text>
                <View style={allCategories ? styles.flipped : undefined}>
                  <ChevronDown color={colors.text} size={18} strokeWidth={2.4} />
                </View>
              </PressableScale>
            ) : null}
          </Appear>

          {recent.length > 0 ? (
            <Appear index={2}>
              <View style={styles.sectionRow}>
                <Text variant="h3" style={styles.flex}>
                  {fr.search.recent}
                </Text>
                <PressableScale accessibilityRole="button" onPress={clearRecent} haptic="none" hitSlop={8} style={styles.textButton} testID="recent-clear">
                  <Text variant="label" tone="secondary">
                    {fr.search.clearRecent}
                  </Text>
                </PressableScale>
              </View>
              <View style={styles.recents} testID="recent-searches">
                {recent.map((r) => {
                  const title = recentTitle(r);
                  const detail = r.query && r.categoryLabel ? fr.search.inCategory(r.categoryLabel) : undefined;
                  return (
                    <View key={`${r.query}-${r.categoryId ?? 0}`} style={styles.recent}>
                      <PressableScale
                        accessibilityRole="button"
                        accessibilityLabel={detail ? `${title}, ${detail}` : title}
                        onPress={() => go({ query: r.query, categoryId: r.categoryId })}
                        haptic="none"
                        pressedScale={0.97}
                        style={styles.recentMain}
                        testID="recent-search"
                      >
                        <Clock color={colors.textSecondary} size={14} strokeWidth={2.2} />
                        <Text variant="bodyStrong" style={styles.recentLabel} numberOfLines={1}>
                          {title}
                        </Text>
                      </PressableScale>
                      <PressableScale
                        accessibilityRole="button"
                        accessibilityLabel={fr.search.removeRecent(title)}
                        onPress={() => removeRecent(r)}
                        haptic="none"
                        hitSlop={6}
                        style={styles.recentRemove}
                        testID="recent-remove"
                      >
                        <X color={colors.textSecondary} size={14} strokeWidth={2.4} />
                      </PressableScale>
                    </View>
                  );
                })}
              </View>
            </Appear>
          ) : null}

          {trends.isPending || trendList.length > 0 ? (
            <Appear index={3}>
              <Text variant="h3" style={styles.section}>
                {fr.search.trendsNearby}
              </Text>
              <View testID="search-trends">
                {trends.isPending
                  ? [0, 1, 2].map((i) => (
                      <View key={i} style={[styles.trend, i > 0 && styles.separated]}>
                        <Skeleton width={16} height={16} />
                        <Skeleton width="45%" height={14} />
                      </View>
                    ))
                  : trendList.map((t, i) => (
                      <PressableScale
                        key={t.tag}
                        accessibilityRole="button"
                        accessibilityLabel={fr.search.trendLabel(t.tag)}
                        onPress={() => go({ query: t.tag, nearbyOnly: true })}
                        haptic="none"
                        pressedScale={0.99}
                        style={[styles.trend, i > 0 && styles.separated]}
                        testID="search-trend"
                      >
                        <Text style={styles.rank}>{i + 1}</Text>
                        <Text variant="bodyStrong" style={styles.flex} numberOfLines={1}>
                          #{t.tag}
                        </Text>
                        <ChevronRight color={colors.muted} size={18} />
                      </PressableScale>
                    ))}
              </View>
            </Appear>
          ) : null}

          <Appear index={4}>
            <Text variant="h3" style={styles.section}>
              {fr.search.nearbyShops}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.typeChips}>
              <Chip label={fr.offer.all} selected={shopType === null} onPress={() => setShopType(null)} testID="shops-type-all" />
              {shopTypes.map((t) => (
                <Chip key={t} label={fr.offer.types[t]} selected={shopType === t} onPress={() => setShopType(t)} testID={`shops-type-${t}`} />
              ))}
            </ScrollView>
            <GlassCard testID="nearby-shops">
              {shops.isPending ? (
                <View style={styles.skeletons}>
                  {[0, 1, 2, 3].map((i) => (
                    <View key={i} style={styles.skeletonRow}>
                      <Skeleton width={44} height={44} />
                      <View style={styles.skeletonText}>
                        <Skeleton width="55%" height={14} />
                        <Skeleton width="80%" height={12} />
                      </View>
                    </View>
                  ))}
                </View>
              ) : (shops.data ?? []).length === 0 ? (
                <EmptyState icon={<Store color={colors.primary} size={28} />} title={shops.isError ? fr.errors.network : fr.search.noShops.title} description={shops.isError ? undefined : fr.search.noShops.body} />
              ) : (
                (shops.data ?? []).map((shop, i) => <ShopRow key={shop.id} shop={shop} first={i === 0} onPress={() => router.push({ pathname: '/shop/[slug]', params: { slug: shop.slug } })} />)
              )}
            </GlassCard>
          </Appear>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { marginTop: spacing.lg },
  input: { fontSize: fontScale.s16.fontSize, minHeight: 52 },
  groups: { marginTop: spacing.md },
  groupHint: { marginTop: spacing.sm, marginHorizontal: 2 },
  placeRow: { flexDirection: 'row', paddingTop: spacing.md },
  // rows that scroll sideways run to the edges of the screen
  bleed: { marginHorizontal: -spacing.screen, flexGrow: 0 },
  section: { marginTop: spacing.xxl, marginBottom: spacing.md },
  grid: { gap: 10 },
  gridRow: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, minHeight: 104, borderRadius: radius.lg, padding: spacing.md, justifyContent: 'space-between', gap: spacing.sm },
  // same horizontal padding as a tile, so an incomplete last row keeps the tiles at a third each
  tileGap: { flex: 1, paddingHorizontal: spacing.md },
  tileSkeleton: { flex: 1, borderRadius: radius.lg, overflow: 'hidden' },
  tileIcon: { width: 34, height: 34, borderRadius: radius.pill, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...shadows.card },
  tileText: { gap: 2 },
  tileLabel: { fontFamily: fonts.bodyBold, color: colors.text },
  tileLabelSmall: { ...fontScale.s11 },
  tileCount: { ...fontScale.s12, fontFamily: fonts.bodyMedium, color: colors.text, opacity: 0.72 },
  more: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, minHeight: 46, marginTop: 10, borderRadius: radius.pill, backgroundColor: colors.soft },
  flipped: { transform: [{ rotate: '180deg' }] },
  typeChips: { paddingHorizontal: spacing.screen, gap: spacing.sm, paddingBottom: spacing.md },
  skeletons: { gap: spacing.lg, paddingVertical: spacing.sm },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  skeletonText: { flex: 1, gap: spacing.sm },
  flex: { flex: 1 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.xxl, marginBottom: spacing.md },
  textButton: { minHeight: 32, justifyContent: 'center' },
  recents: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  recent: { flexDirection: 'row', alignItems: 'center', maxWidth: '100%', borderRadius: radius.pill, backgroundColor: colors.soft },
  recentMain: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingLeft: 14, paddingRight: spacing.xs },
  recentLabel: { flexShrink: 1, ...fontScale.s14 },
  recentRemove: { width: 32, height: 40, alignItems: 'center', justifyContent: 'center', marginRight: spacing.xs },
  trend: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52 },
  rank: { width: 22, fontFamily: fonts.display, ...fontScale.s17, color: colors.accentText },
  suggestions: { marginTop: spacing.lg },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  separated: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  suggestionMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, paddingVertical: spacing.sm },
  suggestionIcon: { width: 24, alignItems: 'center' },
});
