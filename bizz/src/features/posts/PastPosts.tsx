import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import type { PastPost } from '@/features/posts/api';
import { fr } from '@/i18n/fr';
import { publicUrl } from '@/lib/media';
import { colors, fontScale, radius, spacing } from '@/theme/theme';
import { formatPrice, Text } from '@/ui';

const COLUMNS = 3;

/**
 * « Déjà publié » on a shop page (0060): what the shop published lately and is no longer online. A photo, a title and
 * a price, dimmed, three per row. They do not open: the visitor asks the shop, whose « Écrire » stays at the bottom.
 */
export function PastPosts({ posts }: { posts: PastPost[] }) {
  if (posts.length === 0) return null;
  const rows: PastPost[][] = [];
  for (let i = 0; i < posts.length; i += COLUMNS) rows.push(posts.slice(i, i + COLUMNS));
  return (
    <View style={styles.root} testID="shop-past">
      <Text variant="h3">{fr.shop.past.title}</Text>
      <Text variant="caption" tone="secondary">
        {fr.shop.past.hint}
      </Text>
      <View style={styles.grid}>
        {rows.map((row) => (
          <View key={row[0]!.id} style={styles.row}>
            {row.map((post) => (
              <View key={post.id} style={styles.cell} accessible accessibilityLabel={fr.shop.past.label(post.title, formatPrice(post.price_cents, post.price_mode))} testID="shop-past-item">
                <View style={styles.photo}>
                  {post.cover_path ? <Image source={{ uri: publicUrl('post-media', post.cover_path) }} style={styles.image} contentFit="cover" transition={150} /> : null}
                  <View style={styles.dim} />
                </View>
                <Text variant="caption" numberOfLines={1} style={styles.title}>
                  {post.title}
                </Text>
                <Text variant="caption" tone="secondary" numberOfLines={1}>
                  {formatPrice(post.price_cents, post.price_mode)}
                </Text>
              </View>
            ))}
            {Array.from({ length: COLUMNS - row.length }, (_, i) => (
              <View key={`pad-${i}`} style={styles.cell} />
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { paddingHorizontal: spacing.screen, paddingTop: spacing.xxl, gap: 2 },
  grid: { gap: spacing.md, marginTop: spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm },
  cell: { flex: 1, minWidth: 0 },
  photo: { aspectRatio: 1, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.tile, marginBottom: 6 },
  image: { width: '100%', height: '100%' },
  // a veil over the photo: it is a memory of the shop, not something to order
  dim: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: colors.veil },
  title: { ...fontScale.s13, color: colors.text },
});
