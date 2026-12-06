import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { DeliveryTag } from '@/features/delivery/DeliveryTag';
import { type Rating, ShopRating } from '@/features/reviews/ShopRating';
import type { FeedItem } from '@/features/social/api';
import { VideoBadge } from '@/features/video/VideoBadge';
import { fr } from '@/i18n/fr';
import { listingDate } from '@/lib/listingDate';
import { isVideo, mediaCover } from '@/lib/media';
import { colors, fontScale, radius, spacing } from '@/theme/theme';
import { formatPrice, PressableScale, Text } from '@/ui';

const PHOTO = 112;

/**
 * Search result as a row, like the lists of classifieds sites: square photo on the left; title, price,
 * category, place and date on the right, then the shop and how the item can reach me.
 */
export function ResultRow({ item, categoryLabel, rating, onPress }: { item: FeedItem; categoryLabel?: string; rating?: Rating; onPress: () => void }) {
  const cover = item.media[0];
  const uri = mediaCover(cover);
  const price = formatPrice(item.price_cents, item.price_mode);
  const place = item.distance_km !== null && item.distance_km > 0 ? `${item.city_name} · ${fr.feed.kmAway(item.distance_km)}` : item.city_name;
  const when = listingDate(item.rank_ts, { today: fr.messages.today, yesterday: fr.messages.yesterday });
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${price}, ${place}, ${when}, ${item.shop_name}`}
      onPress={onPress}
      haptic="none"
      pressedScale={0.98}
      style={styles.root}
      testID="result-row"
    >
      <View style={styles.photo}>
        {uri ? <Image source={{ uri }} style={styles.image} contentFit="cover" transition={150} /> : null}
        {isVideo(cover) ? <VideoBadge durationS={cover?.duration_s} /> : null}
      </View>
      <View style={styles.body}>
        <Text variant="bodyStrong" numberOfLines={2} style={styles.title}>
          {item.title}
        </Text>
        <Text variant="bodyStrong" style={styles.price} testID="result-row-price">
          {price}
        </Text>
        <View style={styles.meta}>
          {categoryLabel ? (
            <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.small}>
              {categoryLabel}
            </Text>
          ) : null}
          <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.small}>
            {place}
          </Text>
          <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.small} testID="result-row-date">
            {when}
          </Text>
        </View>
        <View style={styles.bottom}>
          <Text variant="caption" numberOfLines={1} style={[styles.small, styles.shop]}>
            {item.shop_name}
          </Text>
          <ShopRating rating={rating} />
        </View>
        <DeliveryTag kind={item.delivery} free={item.delivery_free} />
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  photo: { width: PHOTO, height: PHOTO, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.tile, borderWidth: 1, borderColor: colors.hairline },
  image: { width: '100%', height: '100%' },
  body: { flex: 1, gap: 2, alignItems: 'flex-start' },
  title: { ...fontScale.s15, alignSelf: 'stretch' },
  price: { ...fontScale.s16, marginTop: 2 },
  meta: { marginTop: spacing.xs, alignSelf: 'stretch' },
  small: { ...fontScale.s12 },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, alignSelf: 'stretch', marginTop: spacing.xs },
  shop: { flexShrink: 1 },
});
