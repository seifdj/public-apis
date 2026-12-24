import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { DeliveryTag } from '@/features/delivery/DeliveryTag';
import { type Rating, ShopRating } from '@/features/reviews/ShopRating';
import type { FeedItem } from '@/features/social/api';
import { fr } from '@/i18n/fr';
import { VideoBadge } from '@/features/video/VideoBadge';
import { isVideo, mediaCover } from '@/lib/media';
import { colors, fonts, fontScale, media, radius, shadows, spacing } from '@/theme/theme';
import { Avatar, formatPrice, PressableScale, PriceOnPhoto, Text } from '@/ui';
import { Heart } from '@/ui/icons';

/** Home, grid view: the photo with its price, then the shop in small, the title and the rating. Two per row. */
export function PostGridCard({ item, rating, onOpen }: { item: FeedItem; rating?: Rating; onOpen: () => void }) {
  const cover = item.media[0];
  const uri = mediaCover(cover);
  const price = formatPrice(item.price_cents, item.price_mode);
  const where = item.distance_km !== null && item.distance_km > 0 ? fr.feed.kmShort(item.distance_km) : item.city_name;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`${item.title}, ${price}, ${item.shop_name}, ${where}`} onPress={onOpen} haptic="none" pressedScale={0.97} style={styles.root} testID="feed-card">
      <View style={styles.photo}>
        {uri ? <Image source={{ uri }} style={styles.image} contentFit="cover" transition={150} /> : null}
        {isVideo(cover) ? <VideoBadge durationS={cover?.duration_s} /> : null}
        <DeliveryTag kind={item.delivery} free={item.delivery_free} onPhoto />
        {item.likes_count > 0 ? (
          <View style={styles.likes}>
            <Heart color={colors.text} size={14} fill={item.liked ? colors.text : 'transparent'} />
            <Text variant="label" style={styles.likesText}>
              {item.likes_count}
            </Text>
          </View>
        ) : null}
        <PriceOnPhoto label={price} size="sm" testID="feed-card-price" />
      </View>
      <View style={styles.shop}>
        <Avatar name={item.shop_name} uri={item.shop_avatar_url} size={20} />
        <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.shopText}>
          {item.shop_name} · {where}
        </Text>
      </View>
      <Text variant="bodyStrong" numberOfLines={1} style={styles.title}>
        {item.title}
      </Text>
      {rating && rating.count > 0 ? (
        <View style={styles.bottom}>
          <ShopRating rating={rating} />
        </View>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  // a faint inner line keeps a white photo from melting into the page
  photo: { aspectRatio: media.aspect, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.tile, borderWidth: 1, borderColor: colors.hairline },
  image: { width: '100%', height: '100%' },
  likes: {
    position: 'absolute',
    right: 8,
    top: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: radius.pill,
    backgroundColor: colors.overPhoto,
    ...shadows.button,
  },
  likesText: { ...fontScale.s12, fontFamily: fonts.bodySemibold },
  shop: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.sm },
  shopText: { flex: 1, ...fontScale.s12 },
  title: { ...fontScale.s14, marginTop: 3, letterSpacing: -0.1 },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 2 },
});
