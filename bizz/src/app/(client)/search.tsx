import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useCategories } from '@/features/posts/hooks';
import { useShops } from '@/features/search/hooks';
import { PlaceChip } from '@/features/search/PlaceChip';
import { ShopRow } from '@/features/search/ShopRow';
import { fr } from '@/i18n/fr';
import type { PostType } from '@/lib/database.types';
import { OFFER_TYPES } from '@/lib/offer';
import { useSearchStore } from '@/store/search';
import { colors, fontScale, spacing } from '@/theme/theme';
import { Appear, Chip, EmptyState, GlassCard, IconButton, Screen, Skeleton, Text, TextField } from '@/ui';
import { ArrowRight, Search, Store } from '@/ui/icons';

/** 5. Recherche et annuaire : barre de recherche, lieu et rayon, tendances, catégories en simples pastilles de texte, vendeurs près de toi. */
export default function SearchScreen() {
  const router = useRouter();
  const start = useSearchStore((s) => s.start);
  const categories = useCategories().data ?? [];
  const [shopType, setShopType] = useState<PostType | null>(null);
  const shops = useShops({ type: shopType, limit: 12 });
  const [query, setQuery] = useState('');

  const go = (patch: Parameters<typeof start>[0]) => {
    start(patch);
    router.push('/search-results');
  };
  const submit = () => {
    if (query.trim()) go({ query: query.trim() });
  };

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
});
