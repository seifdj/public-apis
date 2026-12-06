import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useCategories } from '@/features/posts/hooks';
import { useCategorySuggestions, useShops } from '@/features/search/hooks';
import { PlaceChip } from '@/features/search/PlaceChip';
import { ShopRow } from '@/features/search/ShopRow';
import { fr } from '@/i18n/fr';
import type { PostType } from '@/lib/database.types';
import { OFFER_TYPES } from '@/lib/offer';
import { useDebounced } from '@/lib/useDebounced';
import { type SearchFilters, useSearchStore } from '@/store/search';
import { type RecentSearch, useSearchHistory } from '@/store/searchHistory';
import { colors, fontScale, spacing } from '@/theme/theme';
import { Appear, Chip, EmptyState, GlassCard, IconButton, PressableScale, Screen, Skeleton, Text, TextField } from '@/ui';
import { ArrowRight, Clock, LayoutGrid, Search, Store, X } from '@/ui/icons';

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

/** 5. Recherche et annuaire : barre de recherche, lieu et rayon, tendances, catégories en simples pastilles de texte, vendeurs près de toi. */
export default function SearchScreen() {
  const router = useRouter();
  const start = useSearchStore((s) => s.start);
  const categories = useCategories().data ?? [];
  const [shopType, setShopType] = useState<PostType | null>(null);
  const shops = useShops({ type: shopType, limit: 12 });
  const [query, setQuery] = useState('');
  const recent = useSearchHistory((s) => s.recent);
  const addRecent = useSearchHistory((s) => s.add);
  const removeRecent = useSearchHistory((s) => s.remove);
  const clearRecent = useSearchHistory((s) => s.clear);
  const typed = query.trim();
  const suggestions = useCategorySuggestions(useDebounced(typed, 250));

  const go = (patch: Partial<SearchFilters>) => {
    const categoryId = patch.categoryId ?? null;
    addRecent({ query: patch.query ?? '', categoryId, categoryLabel: categories.find((c) => c.id === categoryId)?.label ?? null });
    start(patch);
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

  return (
    <Screen withTabBar>
      <Appear>
        <Text variant="h1">{fr.search.title}</Text>
        <Text tone="secondary" style={styles.lead}>
          {fr.search.lead}
        </Text>
        <View style={styles.block}>
          <TextField
            label={fr.search.title}
            hideLabel
            value={query}
            onChangeText={setQuery}
            placeholder={fr.search.placeholder}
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
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.trends}>
          <PlaceChip />
          {fr.search.trends.map((t) => (
            <Chip key={t} label={t} onPress={() => go({ query: t })} onBackground testID="search-trend" />
          ))}
        </ScrollView>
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
          {recent.length > 0 ? (
            <Appear index={1}>
              <View style={styles.sectionRow}>
                <Text variant="h3" style={styles.flex}>
                  {fr.search.recent}
                </Text>
                <Chip label={fr.search.clearRecent} onPress={clearRecent} testID="recent-clear" />
              </View>
              <GlassCard testID="recent-searches">
                {recent.map((r, i) => (
                  <SuggestionRow
                    key={`${r.query}-${r.categoryId ?? 0}`}
                    first={i === 0}
                    icon={<Clock color={colors.textSecondary} size={18} />}
                    title={recentTitle(r)}
                    detail={r.query && r.categoryLabel ? fr.search.inCategory(r.categoryLabel) : undefined}
                    onPress={() => go({ query: r.query, categoryId: r.categoryId })}
                    testID="recent-search"
                    trailing={<IconButton label={fr.search.removeRecent(recentTitle(r))} size={34} icon={<X color={colors.textSecondary} size={16} />} onPress={() => removeRecent(r)} testID="recent-remove" />}
                  />
                ))}
              </GlassCard>
            </Appear>
          ) : null}

          <Appear index={1}>
            <Text variant="h3" style={styles.section}>
              {fr.search.categories}
            </Text>
            <View style={styles.cats}>
              {categories.map((category) => (
                <Chip key={category.id} label={category.label} onPress={() => go({ categoryId: category.id })} testID={`search-category-${category.slug}`} />
              ))}
            </View>
          </Appear>

          <Appear index={2}>
            <Text variant="h3" style={styles.section}>
              {fr.search.nearbyShops}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.typeChips}>
              <Chip label={fr.offer.all} selected={shopType === null} onPress={() => setShopType(null)} testID="shops-type-all" />
              {OFFER_TYPES.map((t) => (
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
  lead: { marginTop: 2 },
  block: { marginTop: spacing.lg },
  input: { fontSize: fontScale.s16.fontSize, minHeight: 52 },
  // rows that scroll sideways run to the edges of the screen
  bleed: { marginHorizontal: -spacing.screen, flexGrow: 0 },
  trends: { paddingHorizontal: spacing.screen, gap: spacing.sm, paddingTop: spacing.md },
  section: { marginTop: spacing.xl, marginBottom: spacing.md },
  typeChips: { paddingHorizontal: spacing.screen, gap: spacing.sm, paddingBottom: spacing.md },
  cats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  skeletons: { gap: spacing.lg, paddingVertical: spacing.sm },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  skeletonText: { flex: 1, gap: spacing.sm },
  flex: { flex: 1 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.xl, marginBottom: spacing.md },
  suggestions: { marginTop: spacing.lg },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  separated: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  suggestionMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, paddingVertical: spacing.sm },
  suggestionIcon: { width: 24, alignItems: 'center' },
});
