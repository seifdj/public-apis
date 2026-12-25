import { useRouter } from 'expo-router';
import { ActivityIndicator, StyleSheet } from 'react-native';

import { ShopPreviewLink } from '@/features/preview/PreviewLinks';
import { useFollowedShops } from '@/features/social/hooks';
import { fr } from '@/i18n/fr';
import { colors, spacing } from '@/theme/theme';
import { Avatar, EmptyState, GlassCard, ListRow } from '@/ui';
import { Store } from '@/ui/icons';

/** The shops I follow. */
export function FollowedShops() {
  const router = useRouter();
  const query = useFollowedShops();
  const shops = query.data ?? [];

  if (query.isPending) return <ActivityIndicator color={colors.primary} style={styles.loader} />;
  if (shops.length === 0)
    return (
      <EmptyState
        icon={<Store color={colors.primary} size={28} />}
        title={fr.library.followingEmpty.title}
        description={fr.library.followingEmpty.body}
        actionLabel={fr.library.exploreShops}
        onAction={() => router.push('/(client)/top')}
      />
    );
  return (
    <GlassCard testID="following-list">
      {shops.map((shop, i) => (
        <ShopPreviewLink key={shop.id} slug={shop.slug} name={shop.name}>
          <ListRow first={i === 0} icon={<Avatar name={shop.name} uri={shop.avatar_url} size={36} />} label={shop.name} value={fr.library.postsCount(shop.posts_count)} />
        </ShopPreviewLink>
      ))}
    </GlassCard>
  );
}

const styles = StyleSheet.create({ loader: { marginTop: spacing.xxxl } });
