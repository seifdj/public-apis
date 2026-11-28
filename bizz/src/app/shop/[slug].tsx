import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ellipsis, MapPin, Pencil } from '@/ui/icons';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { formatCity } from '@/features/account/CityPicker';
import { useCity } from '@/features/account/hooks';
import { useUserId } from '@/features/auth/AuthProvider';
import { useShopBySlug, useShopPosts } from '@/features/posts/hooks';
import { PostTile } from '@/features/posts/PostTile';
import { ContentMenu } from '@/features/social/ContentMenu';
import { useIsFollowing, useSocialActions } from '@/features/social/hooks';
import { fr } from '@/i18n/fr';
import { colors, spacing } from '@/theme/theme';
import { Avatar, Chip, EmptyState, IconButton, PillButton, Screen, ScreenHeader, StatusBadge, Text } from '@/ui';

function Counter({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.counter}>
      <Text variant="h3">{value}</Text>
      <Text variant="caption" tone="secondary">
        {label}
      </Text>
    </View>
  );
}

/** 6. Profil boutique : identité, compteurs, liens, grille des publications, onglet Avis. */
export default function ShopScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const userId = useUserId();
  const shopQuery = useShopBySlug(slug);
  const shop = shopQuery.data;
  const city = useCity(shop?.city_id).data;
  const posts = useShopPosts(shop?.id);
  const [tab, setTab] = useState<'posts' | 'reviews'>('posts');
  const [menuOpen, setMenuOpen] = useState(false);
  const following = useIsFollowing(shop?.id).data ?? false;
  const { follow } = useSocialActions();

  if (shopQuery.isPending) {
    return (
      <Screen>
        <ScreenHeader />
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      </Screen>
    );
  }
  if (!shop) {
    return (
      <Screen>
        <ScreenHeader />
        <EmptyState title={fr.shop.notFound} />
      </Screen>
    );
  }

  const isOwner = shop.owner_id === userId;
  const links = [
    shop.instagram ? `${fr.openShop.instagram} @${shop.instagram}` : null,
    shop.snapchat ? `${fr.openShop.snapchat} @${shop.snapchat}` : null,
    shop.tiktok ? `${fr.openShop.tiktok} @${shop.tiktok}` : null,
    shop.whatsapp ? fr.openShop.whatsapp : null,
  ].filter((l): l is string => l !== null);
  const list = posts.data ?? [];
  const rows: (typeof list)[] = [];
  for (let i = 0; i < list.length; i += 3) rows.push(list.slice(i, i + 3));

  return (
    <Screen>
      <ScreenHeader right={isOwner ? undefined : <IconButton label={fr.feed.more} icon={<Ellipsis color={colors.primary} size={20} />} onPress={() => setMenuOpen(true)} testID="shop-more" />} />
      <View style={styles.identity}>
        <Avatar name={shop.name} uri={shop.avatar_url} size={72} />
        <View style={styles.counters}>
          <Counter value={String(shop.posts_count)} label={fr.shop.posts} />
          <Counter value={String(shop.followers_count)} label={fr.shop.followers} />
          <Counter value={shop.rating_count > 0 && shop.rating_avg !== null ? shop.rating_avg.toFixed(1).replace('.', ',') : fr.shop.noRating} label={fr.shop.rating} />
        </View>
      </View>

      <View style={styles.nameRow}>
        <Text variant="title" style={styles.name} numberOfLines={2}>
          {shop.name}
        </Text>
        {shop.is_founder ? <StatusBadge kind="founder" /> : null}
      </View>
      <View style={styles.city}>
        <Text variant="caption" tone="secondary">
          @{shop.slug}
        </Text>
        {city ? (
          <>
            <MapPin color={colors.textSecondary} size={13} />
            <Text variant="caption" tone="secondary">
              {formatCity(city)}
            </Text>
          </>
        ) : null}
      </View>
      {shop.bio ? <Text style={styles.bio}>{shop.bio}</Text> : null}
      {links.length > 0 ? (
        <Text variant="caption" tone="secondary" style={styles.links}>
          {links.join('  ·  ')}
        </Text>
      ) : null}

      <View style={styles.actions}>
        {isOwner ? (
          <PillButton label={fr.shop.edit} variant="secondary" icon={<Pencil color={colors.primary} size={16} />} onPress={() => router.push('/shop-edit')} style={styles.flex} testID="shop-edit" />
        ) : (
          <>
            <PillButton
              label={following ? fr.feed.following : fr.shop.follow}
              variant={following ? 'secondary' : 'primary'}
              onPress={() => follow.mutate({ shopId: shop.id, following: !following })}
              style={styles.flex}
              testID="shop-follow"
            />
            <PillButton label={fr.shop.message} variant="secondary" disabled style={styles.flex} />
          </>
        )}
      </View>

      <View style={styles.tabs}>
        <Chip label={fr.shop.tabPosts} selected={tab === 'posts'} onPress={() => setTab('posts')} />
        <Chip label={fr.shop.tabReviews} selected={tab === 'reviews'} onPress={() => setTab('reviews')} />
      </View>

      {tab === 'reviews' ? (
        <EmptyState title={fr.shop.reviewsSoon} />
      ) : posts.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : list.length === 0 ? (
        <EmptyState title={fr.shop.empty} />
      ) : (
        <View style={styles.grid} testID="shop-grid">
          {rows.map((row, i) => (
            <View key={i} style={styles.gridRow}>
              {row.map((post) => (
                <PostTile key={post.id} post={post} onPress={() => router.push({ pathname: '/post/[id]', params: { id: post.id } })} />
              ))}
              {Array.from({ length: 3 - row.length }, (_, k) => (
                <View key={`pad-${k}`} style={styles.flex} />
              ))}
            </View>
          ))}
        </View>
      )}
      {!isOwner ? (
        <ContentMenu
          visible={menuOpen}
          onClose={() => setMenuOpen(false)}
          target={{ type: 'shop', id: shop.id }}
          seller={{ userId: shop.owner_id, name: shop.name }}
          onBlocked={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: spacing.xxxl },
  flex: { flex: 1 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  counters: { flex: 1, flexDirection: 'row' },
  counter: { flex: 1, alignItems: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  name: { flexShrink: 1, fontSize: 18, lineHeight: 23 },
  city: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  bio: { marginTop: spacing.sm },
  links: { marginTop: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  tabs: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xl, marginBottom: spacing.md },
  grid: { gap: spacing.sm },
  gridRow: { flexDirection: 'row', gap: spacing.sm },
});
