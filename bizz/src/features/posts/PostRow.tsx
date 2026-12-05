import { Image } from 'expo-image';
import { ChevronRight, Eye } from '@/ui/icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { effectiveStatus, type PostWithMedia } from '@/features/posts/api';
import { coverUrl } from '@/features/posts/PostTile';
import { colors, fonts, media, radius, spacing } from '@/theme/theme';
import { formatPrice, StatusBadge, Text } from '@/ui';

/** List row of "Mes publications": thumbnail, title, price, status, and a tag when the article is in the showcase. */
export function PostRow({ post, onPress, first = false }: { post: PostWithMedia; onPress: () => void; first?: boolean }) {
  const uri = coverUrl(post);
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.root, !first && styles.divider, pressed && styles.pressed]} testID="post-row">
      {uri ? <Image source={{ uri }} style={styles.thumb} contentFit="cover" transition={150} /> : <View style={styles.thumb} />}
      <View style={styles.body}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {post.title}
        </Text>
        <View style={styles.meta}>
          <Text variant="caption" tone="accent" style={styles.price}>
            {formatPrice(post.price_cents, post.price_mode)}
          </Text>
          {post.is_showcase ? <StatusBadge kind="showcase" /> : null}
          <StatusBadge kind={effectiveStatus(post)} />
          {post.views_count > 0 ? (
            <View style={styles.views}>
              <Eye color={colors.textSecondary} size={14} />
              <Text variant="caption" tone="secondary">
                {post.views_count}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      <ChevronRight color={colors.muted} size={18} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pressed: { opacity: 0.6 },
  thumb: { width: 54, height: 54 / media.aspect, borderRadius: radius.sm + 2, backgroundColor: colors.mutedSoft },
  body: { flex: 1, gap: 6 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  price: { fontFamily: fonts.bodyBold },
  views: { flexDirection: 'row', alignItems: 'center', gap: 3 },
});
