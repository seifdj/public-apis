import { Image } from 'expo-image';
import { ScrollView, StyleSheet, View } from 'react-native';

import type { PostWithMedia } from '@/features/posts/api';
import { fr } from '@/i18n/fr';
import { coverUrl } from '@/features/posts/PostTile';
import { cardShape } from '@/features/studio/cardShape';
import { useShopInk } from '@/features/studio/ink';
import type { CardShape } from '@/lib/shopStyle';
import { colors, media, radius, spacing } from '@/theme/theme';
import { formatPrice, PressableScale, Text } from '@/ui';
import { Star } from '@/ui/icons';

/** "À la une": the articles the seller pinned, in large cards above the tabs. */
export function PinnedRow({ posts, color, onOpen, shape = 'rounded' }: { posts: PostWithMedia[]; color: string; onOpen: (id: string) => void; shape?: CardShape }) {
  const ink = useShopInk();
  if (posts.length === 0) return null;
  const look = cardShape(shape, ink.text);
  // one article: a wide card across the page; several: a row of portrait cards
  const single = posts.length === 1;
  return (
    <View style={styles.root} testID="shop-pinned">
      <View style={styles.head}>
        <Star color={ink.text} fill={color} size={15} />
        <Text variant="h3" style={{ color: ink.text }}>
          {fr.studio.pinnedTitle}
        </Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.list}>
        {posts.map((p) => {
          const uri = coverUrl(p);
          return (
            <PressableScale key={p.id} accessibilityRole="button" accessibilityLabel={p.title} onPress={() => onOpen(p.id)} style={[single ? styles.cardSingle : styles.card, look.card]} testID="shop-pinned-card">
              {uri ? <Image source={{ uri }} style={[styles.photo, look.photo]} contentFit="cover" transition={150} /> : <View style={[styles.photo, look.photo, { backgroundColor: color }]} />}
              <View style={[styles.price, { backgroundColor: color }]}>
                <Text variant="label" style={styles.priceText}>
                  {formatPrice(p.price_cents, p.price_mode)}
                </Text>
              </View>
              <Text variant="bodyStrong" numberOfLines={1} style={[styles.title, { color: look.print ? colors.text : ink.text }]}>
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
  // room under the cards for the shadow of a polaroid
  list: { gap: spacing.sm, paddingHorizontal: spacing.screen, paddingBottom: spacing.sm },
  card: { width: 180 },
  // a lone pinned article is a little larger, still in the story format
  cardSingle: { width: 220 },
  photo: { width: '100%', aspectRatio: media.aspect, borderRadius: radius.lg, backgroundColor: colors.tile },
  price: { position: 'absolute', left: 12, top: 12, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 3 },
  priceText: { color: colors.text },
  title: { marginTop: 6 },
});
