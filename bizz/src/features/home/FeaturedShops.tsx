import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { type NativeScrollEvent, type NativeSyntheticEvent, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { FeaturedCover, FeaturedShop } from '@/features/home/api';
import { ShopRating } from '@/features/reviews/ShopRating';
import { fr } from '@/i18n/fr';
import { mediaCover } from '@/lib/media';
import { colors, fonts, fontScale, gradients, radius, shadows, sizes, spacing } from '@/theme/theme';
import { Avatar, PillButton, PressableScale, Skeleton, Text } from '@/ui';
import { Check, ChevronRight } from '@/ui/icons';

const GAP = 10;
// the white line between the pictures of a card
const SEAM = 3;

const where = (shop: FeaturedShop) => (shop.distance_km !== null && shop.distance_km > 0 ? `${shop.city_name} · ${fr.feed.kmShort(shop.distance_km)}` : shop.city_name);

function Picture({ cover, width, style }: { cover: FeaturedCover | undefined; width: number; style: object }) {
  const uri = mediaCover(cover, width);
  return <View style={[styles.picture, style]}>{uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : null}</View>;
}

/** The pictures of a card: one, two side by side, or a large one with two smaller ones stacked on its right. */
function Mosaic({ covers }: { covers: FeaturedCover[] }) {
  const [first, second, third] = covers;
  if (!second) return <Picture cover={first} width={960} style={styles.fill} />;
  return (
    <View style={styles.mosaic}>
      <Picture cover={first} width={640} style={styles.large} />
      {third ? (
        <View style={styles.side}>
          <Picture cover={second} width={320} style={styles.fill} />
          <Picture cover={third} width={320} style={styles.fill} />
        </View>
      ) : (
        <Picture cover={second} width={480} style={styles.half} />
      )}
    </View>
  );
}

function FeaturedCard({ shop, width, following, onOpen, onFollow }: { shop: FeaturedShop; width: number; following: boolean; onOpen: () => void; onFollow: () => void }) {
  // my own tap counts at once, before the list is read again
  const followers = Math.max(0, shop.followers_count + (following === shop.following ? 0 : following ? 1 : -1));
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={fr.feed.featuredLabel(shop.name, shop.rank, where(shop))}
      onPress={onOpen}
      haptic="none"
      pressedScale={0.98}
      style={[styles.card, { width }]}
      testID={`featured-card-${shop.slug}`}
    >
      <Mosaic covers={shop.covers} />
      <LinearGradient pointerEvents="none" colors={gradients.featured} locations={[0.28, 0.6, 1]} style={StyleSheet.absoluteFill} />

      <View pointerEvents="none" style={styles.badges}>
        <View style={styles.rank}>
          <Text style={styles.rankText}>{fr.feed.featuredRank(shop.rank)}</Text>
        </View>
        <View style={styles.category}>
          <Text numberOfLines={1} style={styles.categoryText}>
            {shop.category_label}
          </Text>
        </View>
      </View>

      <View style={styles.foot}>
        <View style={styles.who}>
          <View style={styles.avatar}>
            <Avatar name={shop.name} uri={shop.avatar_url} size={38} />
          </View>
          <Text variant="h3" numberOfLines={1} style={[styles.onPhoto, styles.name]}>
            {shop.name}
          </Text>
          {following ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={fr.feed.following}
              accessibilityState={{ selected: true }}
              onPress={onFollow}
              hitSlop={6}
              style={styles.followed}
              testID={`featured-follow-${shop.slug}`}
            >
              <Check color={colors.textOnPrimary} size={14} strokeWidth={2.6} />
              <Text style={styles.followedText}>{fr.feed.following}</Text>
            </Pressable>
          ) : (
            <PillButton label={fr.shop.follow} variant="light" size="sm" onPress={onFollow} style={styles.follow} testID={`featured-follow-${shop.slug}`} />
          )}
        </View>
        <View style={styles.meta}>
          <ShopRating rating={{ avg: shop.rating_avg, count: shop.rating_count }} showCount color={colors.textOnPrimary} mutedColor={colors.onInkStrong} />
          <Text variant="caption" numberOfLines={1} style={[styles.onPhotoSoft, styles.place]}>
            · {where(shop)}
          </Text>
          <Text variant="caption" numberOfLines={1} style={styles.onPhotoSoft}>
            {fr.top.followers(followers)}
          </Text>
        </View>
      </View>
    </PressableScale>
  );
}

export interface FeaturedShopsProps {
  shops: FeaturedShop[];
  loading: boolean;
  /** What I just tapped, by shop id: shown at once, before the list is read again. */
  followed: Record<string, boolean>;
  onOpen: (shop: FeaturedShop) => void;
  onFollow: (shop: FeaturedShop, following: boolean) => void;
  onSeeTop: () => void;
}

/**
 * Home, « À la une » (maquette I, 2026-12-06): the most active shops of the week around the place, one
 * large card each (its latest pictures, its place in the ranking, its category, its rating, a follow
 * button), swiped sideways. The same ranking as the Top, which the link opens. Hidden when there is none.
 */
export function FeaturedShops({ shops, loading, followed, onOpen, onFollow, onSeeTop }: FeaturedShopsProps) {
  const window = useWindowDimensions();
  const [measured, setMeasured] = useState<number | null>(null);
  const [index, setIndex] = useState(0);
  const room = (measured ?? window.width) - 2 * spacing.screen;
  // a single card takes the whole width; with several, the next one shows at the edge
  const cardWidth = Math.max(240, shops.length > 1 ? room - sizes.featuredPeek : room);
  const step = cardWidth + GAP;

  if (!loading && shops.length === 0) return null;

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    // the last card cannot reach the left edge: at the end of the row it is the one in view
    const atEnd = contentOffset.x + layoutMeasurement.width >= contentSize.width - 4;
    const next = atEnd ? shops.length - 1 : Math.round(contentOffset.x / step);
    if (next !== index) setIndex(Math.max(0, Math.min(shops.length - 1, next)));
  };

  return (
    <View style={styles.root} onLayout={(e) => setMeasured(e.nativeEvent.layout.width)} testID="home-featured">
      <View style={styles.head}>
        <Text variant="h2" accessibilityRole="header">
          {fr.feed.featured}
        </Text>
        <Pressable accessibilityRole="link" onPress={onSeeTop} hitSlop={10} style={styles.link} testID="featured-see-top">
          <Text variant="label" tone="accent" style={styles.linkText}>
            {fr.feed.seeTop}
          </Text>
          <ChevronRight color={colors.accentText} size={16} />
        </Pressable>
      </View>
      <Text variant="caption" tone="secondary" style={styles.hint}>
        {fr.feed.featuredHint}
      </Text>

      {loading ? (
        <View style={styles.loading}>
          <View style={styles.skeleton}>
            <Skeleton height={sizes.featuredCard} />
          </View>
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          snapToInterval={step}
          snapToAlignment="start"
          onScroll={onScroll}
          scrollEventThrottle={32}
          style={Platform.OS === 'web' ? styles.snapWeb : undefined}
          contentContainerStyle={styles.row}
        >
          {shops.map((shop) => (
            <View key={shop.id} style={Platform.OS === 'web' ? styles.snapItemWeb : undefined}>
              <FeaturedCard shop={shop} width={cardWidth} following={followed[shop.id] ?? shop.following} onOpen={() => onOpen(shop)} onFollow={() => onFollow(shop, !(followed[shop.id] ?? shop.following))} />
            </View>
          ))}
        </ScrollView>
      )}

      {shops.length > 1 ? (
        <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="featured-dots">
          {shops.map((shop, i) => (
            <View key={shop.id} style={[styles.dot, i === index && styles.dotOn]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { marginTop: spacing.sm, marginBottom: spacing.lg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, paddingHorizontal: spacing.screen },
  hint: { paddingHorizontal: spacing.screen, marginTop: 1, marginBottom: spacing.md },
  link: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  linkText: { fontFamily: fonts.bodySemibold },
  row: { paddingHorizontal: spacing.screen, gap: GAP },
  // web: the browser snaps the cards itself, keeping the page gutter on the left
  snapWeb: { scrollSnapType: 'x mandatory', scrollPaddingLeft: spacing.screen } as object,
  snapItemWeb: { scrollSnapAlign: 'start' } as object,
  loading: { paddingHorizontal: spacing.screen },
  skeleton: { borderRadius: radius.xl, overflow: 'hidden' },

  card: { height: sizes.featuredCard, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.surface, ...shadows.card },
  mosaic: { flex: 1, flexDirection: 'row', gap: SEAM },
  picture: { backgroundColor: colors.tile, overflow: 'hidden' },
  fill: { flex: 1 },
  large: { flex: 2 },
  half: { flex: 1.3 },
  side: { flex: 1, gap: SEAM },

  badges: { position: 'absolute', top: 12, left: 12, right: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  rank: { height: 28, paddingHorizontal: 11, borderRadius: 14, backgroundColor: colors.highlight, justifyContent: 'center' },
  rankText: { ...fontScale.s12, fontFamily: fonts.titleStrong, color: colors.text, letterSpacing: 0.1 },
  category: { flexShrink: 1, height: 28, paddingHorizontal: 11, borderRadius: 14, backgroundColor: colors.scrimStrong, justifyContent: 'center' },
  categoryText: { ...fontScale.s12, fontFamily: fonts.bodySemibold, color: colors.textOnPrimary },

  foot: { position: 'absolute', left: 14, right: 14, bottom: 14, gap: 9 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { padding: 2, borderRadius: radius.pill, backgroundColor: colors.surface },
  name: { flex: 1 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  onPhoto: { color: colors.textOnPrimary },
  onPhotoSoft: { color: colors.onInkStrong },
  place: { flex: 1 },
  follow: { height: 38, paddingHorizontal: 16 },
  followed: { height: 38, paddingHorizontal: 13, borderRadius: 19, flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1.5, borderColor: colors.onInkSecondary, backgroundColor: colors.scrim },
  followedText: { ...fontScale.s14, fontFamily: fonts.bodySemibold, color: colors.textOnPrimary },

  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: spacing.md },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.chipBorder },
  dotOn: { width: 18, backgroundColor: colors.text },
});
