import { Image } from 'expo-image';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { PostWithMedia } from '@/features/posts/api';
import { fr } from '@/i18n/fr';
import { coverUrl } from '@/features/posts/PostTile';
import { colors, radius, spacing } from '@/theme/theme';
import { formatPrice, PressableScale, Text } from '@/ui';
import { Star } from '@/ui/icons';

/** "À la une": the articles the seller pinned, in large cards above the tabs. */
export function PinnedRow({ posts, color, onOpen }: { posts: PostWithMedia[]; color: string; onOpen: (id: string) => void }) {
  const { width } = useWindowDimensions();
  if (posts.length === 0) return null;
  // one article: a wide card across the page; several: a row of portrait cards
  const single = posts.length === 1;
  return (
    <View style={styles.root} testID="shop-pinned">
      <View style={styles.head}>
        <Star color={colors.text} fill={color} size={15} />
        <Text variant="h3">{fr.studio.pinnedTitle}</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.list}>
        {posts.map((p) => {
          const uri = coverUrl(p);
          return (
            <PressableScale
              key={p.id}
              accessibilityRole="button"
              accessibilityLabel={p.title}
              onPress={() => onOpen(p.id)}
              style={single ? { width: Math.min(width, 560) - spacing.screen * 2 } : styles.card}
              testID="shop-pinned-card"
            >
              {uri ? (
                <Image source={{ uri }} style={[styles.photo, single && styles.photoWide]} contentFit="cover" transition={150} />
              ) : (
                <View style={[styles.photo, single && styles.photoWide, { backgroundColor: color }]} />
              )}
              <View style={[styles.price, { backgroundColor: color }]}>
                <Text variant="label" style={styles.priceText}>
                  {formatPrice(p.price_cents, p.price_mode)}
                </Text>
              </View>
              <Text variant="bodyStrong" numberOfLines={1} style={styles.title}>
                {p.title}
              </Text>
            </PressableScale>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { marginTop: spacing.lg, gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.screen },
  list: { gap: spacing.sm, paddingHorizontal: spacing.screen },
  card: { width: 180 },
  photo: { width: '100%', aspectRatio: 4 / 5, borderRadius: radius.lg, backgroundColor: colors.tile },
  photoWide: { aspectRatio: 16 / 10 },
  price: { position: 'absolute', left: 8, top: 8, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 3 },
  priceText: { color: '#0A0A0A' },
  title: { marginTop: 6 },
});
