import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { DeliveryTag } from '@/features/delivery/DeliveryTag';
import { type Rating, ShopRating } from '@/features/reviews/ShopRating';
import type { FeedItem } from '@/features/social/api';
import { fr } from '@/i18n/fr';
import { VideoBadge } from '@/features/video/VideoBadge';
import { isVideo, mediaCover } from '@/lib/media';
import { colors, fontScale, media, radius, spacing } from '@/theme/theme';
import { formatPrice, PressableScale, PriceOnPhoto, Text } from '@/ui';

/** Search result: cover photo with its price, then shop and place, title and rating. Two per row, like the tiles of the home. */
export function ResultTile({ item, rating, onPress }: { item: FeedItem; rating?: Rating; onPress?: () => void }) {
  const cover = item.media[0];
  const uri = mediaCover(cover);
  const price = formatPrice(item.price_cents, item.price_mode);
  const where = item.distance_km !== null && item.distance_km > 0 ? `${item.city_name} · ${fr.feed.kmAway(item.distance_km)}` : item.city_name;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`${item.title}, ${price}, ${item.shop_name}, ${where}`} onPress={onPress} haptic="none" pressedScale={0.97} style={styles.root} testID="result-tile">
      <View style={styles.photo}>
        {uri ? <Image source={{ uri }} style={styles.image} contentFit="cover" transition={150} /> : null}
        {isVideo(cover) ? <VideoBadge durationS={cover?.duration_s} /> : null}
        <DeliveryTag kind={item.delivery} free={item.delivery_free} onPhoto />
        <PriceOnPhoto label={price} size="sm" testID="result-price" />
      </View>
      <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.shop}>
        {item.shop_name} · {where}
      </Text>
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
  photo: { aspectRatio: media.aspect, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.tile, borderWidth: 1, borderColor: colors.hairline },
  image: { width: '100%', height: '100%' },
  shop: { marginTop: spacing.sm, ...fontScale.s12 },
  title: { ...fontScale.s14, marginTop: 2 },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 2 },
});
