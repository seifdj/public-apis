import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { effectiveStatus, type PostWithMedia } from '@/features/posts/api';
import { useMyPosts, useRenewPost, useShowcaseAllowance } from '@/features/posts/hooks';
import { PostRow } from '@/features/posts/PostRow';
import { coverUrl } from '@/features/posts/PostTile';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';
import { colors, radius, spacing } from '@/theme/theme';
import { Chip, EmptyState, GlassCard, PillButton, Screen, Text } from '@/ui';
import { LayoutGrid, Plus } from '@/ui/icons';

type Filter = keyof typeof fr.myPosts.filters;
const FILTERS: Filter[] = ['all', 'pending', 'available', 'reserved', 'sold', 'expired'];
const TILE = 76;

/** « Ma vitrine » at the top of the tab: the articles that stay on the shop, then a tile to add one. */
function ShowcaseStrip({ articles, onOpen, onAdd }: { articles: PostWithMedia[]; onOpen: (id: string) => void; onAdd: () => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tiles} style={styles.tileRow} testID="my-showcase">
      {articles.map((post) => {
        const uri = coverUrl(post);
        return (
          <Pressable key={post.id} accessibilityRole="button" accessibilityLabel={post.title} onPress={() => onOpen(post.id)} testID="my-showcase-item">
            {uri ? <Image source={{ uri }} style={styles.tile} contentFit="cover" transition={150} /> : <View style={styles.tile} />}
          </Pressable>
        );
      })}
      <Pressable accessibilityRole="button" accessibilityLabel={fr.showcase.addShort} onPress={onAdd} style={[styles.tile, styles.addTile]} testID="my-showcase-add">
        <Plus color={colors.text} size={22} strokeWidth={2.4} />
      </Pressable>
    </ScrollView>
  );
}

/**
 * « Mes publications » : la vitrine d'abord (les articles qui restent sur la boutique, sans quota), puis les
 * publications du fil avec leur statut. Les filtres ne trient que le fil. Une publication expirée se remet
 * en ligne d'ici (« Remettre »), contre une publication du quota.
 */
export default function PostsScreen() {
  const router = useRouter();
  const query = useMyPosts();
  const allowance = useShowcaseAllowance().data;
  const renew = useRenewPost();
  const [filter, setFilter] = useState<Filter>('all');
  const all = query.data ?? [];
  const showcase = all.filter((p) => p.is_showcase);
  const feed = all.filter((p) => !p.is_showcase);
  const posts = feed.filter((p) => filter === 'all' || effectiveStatus(p) === filter);

  const open = (id: string) => router.push({ pathname: '/post/[id]', params: { id } });
  const addToShowcase = () => router.push({ pathname: '/publish', params: { to: 'showcase' } });
  const confirmRenew = (id: string) =>
    Alert.alert(fr.myPosts.renewTitle, fr.myPosts.renewBody, [
      { text: fr.common.cancel, style: 'cancel' },
      { text: fr.myPosts.renewLong, onPress: () => renew.mutate(id, { onError: (e) => Alert.alert(toUserMessage(e)) }) },
    ]);

  return (
    <Screen withTabBar>
      <View style={styles.head}>
        <Text variant="h1" style={styles.flex}>
          {fr.myPosts.title}
        </Text>
        {all.length > 0 ? (
          <Text variant="caption" tone="secondary" testID="my-posts-total">
            {fr.myPosts.total(all.length)}
          </Text>
        ) : null}
      </View>

      <View style={styles.sectionHead}>
        <Text variant="label" tone="secondary" style={styles.flex}>
          {fr.showcase.mine}
        </Text>
        {allowance ? (
          <Text variant="caption" tone="secondary" testID="my-showcase-count">
            {fr.showcase.count(allowance.used, allowance.max)}
          </Text>
        ) : null}
      </View>
      <ShowcaseStrip articles={showcase} onOpen={open} onAdd={addToShowcase} />
      <Text variant="caption" tone="secondary">
        {fr.showcase.explain}
      </Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters} style={styles.filterBar}>
        {FILTERS.map((f) => (
          <Chip key={f} label={fr.myPosts.filters[f]} selected={filter === f} onPress={() => setFilter(f)} testID={`posts-filter-${f}`} />
        ))}
      </ScrollView>
      <Text variant="label" tone="secondary" style={styles.feedLabel}>
        {fr.myPosts.feed}
      </Text>
      {/* same empty state as everywhere: centred on the background, no card */}
      {query.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : posts.length === 0 ? (
        feed.length === 0 ? (
          <EmptyState icon={<LayoutGrid color={colors.primary} size={28} />} title={fr.myPosts.emptyTitle} description={fr.myPosts.emptyBody} actionLabel={fr.nav.publish} onAction={() => router.push('/publish')} />
        ) : (
          <EmptyState icon={<LayoutGrid color={colors.primary} size={28} />} title={fr.myPosts.emptyFilter} />
        )
      ) : (
        <GlassCard padding={spacing.lg} testID="my-feed-posts">
          {posts.map((post, i) => (
            <PostRow
              key={post.id}
              post={post}
              first={i === 0}
              onPress={() => open(post.id)}
              action={
                effectiveStatus(post) === 'expired' ? (
                  <PillButton
                    label={fr.myPosts.renew}
                    variant="secondary"
                    size="sm"
                    loading={renew.isPending && renew.variables === post.id}
                    disabled={renew.isPending}
                    onPress={() => confirmRenew(post.id)}
                    accessibilityLabel={`${fr.myPosts.renewLong} ${post.title}`}
                    testID="post-renew"
                  />
                ) : undefined
              }
            />
          ))}
        </GlassCard>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.md },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.md, marginTop: spacing.lg },
  tileRow: { flexGrow: 0, marginVertical: spacing.sm },
  tiles: { gap: spacing.sm },
  // 4:5 tiles, shorter than the 9:16 covers so the strip stays a strip
  tile: { width: TILE, height: TILE * 1.25, borderRadius: radius.sm + 4, backgroundColor: colors.mutedSoft },
  addTile: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.fieldBorder },
  filterBar: { marginTop: spacing.lg, flexGrow: 0 },
  filters: { gap: spacing.sm },
  feedLabel: { marginTop: spacing.lg, marginBottom: spacing.sm },
  loader: { marginVertical: spacing.xxl },
});
