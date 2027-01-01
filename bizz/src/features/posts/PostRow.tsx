import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { effectiveStatus, type PostWithMedia } from '@/features/posts/api';
import { coverUrl } from '@/features/posts/PostTile';
import { postStatusLabel } from '@/features/posts/statusLabel';
import { fr } from '@/i18n/fr';
import { colors, media, radius, spacing } from '@/theme/theme';
import { formatPrice, StatusBadge, Text } from '@/ui';

const dayFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' });

/** Third line of a row: how long the post stays online, when it expired, or what it is waiting for. */
export function postLifeLine(post: Pick<PostWithMedia, 'status' | 'expires_at' | 'visibility' | 'is_showcase'>, now = Date.now()): string | null {
  const status = effectiveStatus(post);
  if (status === 'pending') return fr.myPosts.pendingHint;
  if (post.is_showcase) return null;
  if (status === 'expired') return fr.myPosts.expiredOn(dayFormat.format(new Date(post.expires_at)));
  if (status === 'available' || status === 'reserved') return fr.myPosts.daysLeft(Math.ceil((new Date(post.expires_at).getTime() - now) / 86_400_000));
  return null;
}

/** List row of "Mes publications": thumbnail, title, price and views, how long it stays online, and its status (or `action`, e.g. « Remettre » on an expired post). */
export function PostRow({ post, onPress, first = false, action }: { post: PostWithMedia; onPress: () => void; first?: boolean; action?: ReactNode }) {
  const uri = coverUrl(post);
  const life = postLifeLine(post);
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.root, !first && styles.divider, pressed && styles.pressed]} testID="post-row">
      {uri ? <Image source={{ uri }} style={styles.thumb} contentFit="cover" transition={150} /> : <View style={styles.thumb} />}
      <View style={styles.body}>
        <Text variant="bodyStrong" numberOfLines={2}>
          {post.title}
        </Text>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {formatPrice(post.price_cents, post.price_mode)}
          {post.views_count > 0 ? ` · ${fr.seller.views(post.views_count)}` : ''}
        </Text>
        {life ? (
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {life}
          </Text>
        ) : null}
      </View>
      {action ?? <StatusBadge kind={effectiveStatus(post)} label={postStatusLabel(effectiveStatus(post), post.type)} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pressed: { opacity: 0.6 },
  thumb: { width: 54, height: 54 / media.aspect, borderRadius: radius.sm + 2, backgroundColor: colors.mutedSoft },
  body: { flex: 1, gap: 2 },
});
