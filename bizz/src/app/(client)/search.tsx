import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { CategoryIcon } from '@/features/posts/CategoryPicker';
import { useCategories } from '@/features/posts/hooks';
import { useShops } from '@/features/search/hooks';
import { PlaceChip } from '@/features/search/PlaceChip';
import { ShopRow } from '@/features/search/ShopRow';
import { fr } from '@/i18n/fr';
import { useSearchStore } from '@/store/search';
import { colors, radius, spacing, tintAt } from '@/theme/theme';
import { Appear, Chip, CutShape, EmptyState, GlassCard, IconButton, PressableScale, Screen, Skeleton, Text, TextField } from '@/ui';
import { ArrowRight, Search, Store } from '@/ui/icons';

/** 5. Recherche et annuaire : grande barre de recherche, tendances, lieu et rayon, catégories en tuiles de couleur, vendeurs près de toi. */
export default function SearchScreen() {
  const router = useRouter();
  const start = useSearchStore((s) => s.start);
  const categories = useCategories().data ?? [];
  const shops = useShops({ limit: 12 });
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
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.catRow}>
          {categories.map((category, index) => (
            <PressableScale
              key={category.id}
              accessibilityRole="button"
              accessibilityLabel={category.label}
              onPress={() => go({ categoryId: category.id })}
              pressedScale={0.94}
              style={styles.cell}
              testID={`search-category-${category.slug}`}
            >
              <CutShape color={tintAt(index)} cut="lg" radius={radius.md} />
              <View style={styles.cellIcon}>
                <CategoryIcon name={category.icon} size={22} />
              </View>
              <Text variant="label" numberOfLines={2} style={styles.cellLabel}>
                {category.label}
              </Text>
            </PressableScale>
          ))}
        </ScrollView>
      </Appear>

      <Appear index={2}>
        <Text variant="h3" style={styles.section}>
          {fr.search.nearbyShops}
        </Text>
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
  input: { fontSize: 16, minHeight: 52 },
  // rows that scroll sideways run to the edges of the screen
  bleed: { marginHorizontal: -spacing.screen, flexGrow: 0 },
  trends: { paddingHorizontal: spacing.screen, gap: spacing.sm, paddingTop: spacing.md },
  section: { marginTop: spacing.xl, marginBottom: spacing.md },
  catRow: { paddingHorizontal: spacing.screen, gap: spacing.sm },
  cell: { width: 112, height: 116, padding: spacing.md, justifyContent: 'space-between' },
  cellIcon: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: 'rgba(255, 255, 255, 0.72)', alignItems: 'center', justifyContent: 'center' },
  cellLabel: { fontSize: 11, lineHeight: 14, letterSpacing: 0.4 },
  skeletons: { gap: spacing.lg, paddingVertical: spacing.sm },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  skeletonText: { flex: 1, gap: spacing.sm },
});
