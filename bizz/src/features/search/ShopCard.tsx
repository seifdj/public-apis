import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { ShopRating } from '@/features/reviews/ShopRating';
import type { DirectoryShop } from '@/features/search/api';
import { fr } from '@/i18n/fr';
import { publicUrl } from '@/lib/media';
import { cleanOfferTypes } from '@/lib/offer';
import { cleanNetworks } from '@/lib/shopKinds';
import { colors, cut, fontScale, radius, shadows, spacing } from '@/theme/theme';
import { Avatar, PressableScale, StatusBadge, Text } from '@/ui';

export const SHOP_CARD_WIDTH = 248;

/**
 * A shop in the search results, shown before the publications (0057, « la boutique d'abord »): who it is,
 * what it is known for, where it already sells, and up to three photos of what it has online.
 */
export function ShopCard({ shop, labels, onPress }: { shop: DirectoryShop; labels: Map<number, string>; onPress?: () => void }) {
  const specialties = shop.specialties.map((id) => labels.get(id)).filter((l): l is string => !!l);
  const what =
    specialties.length > 0
      ? specialties.join(' · ')
      : cleanOfferTypes(shop.offer_types)
          .map((t) => fr.offer.types[t])
          .join(' · ');
  const where = shop.distance_km !== null && shop.distance_km > 0 ? `${shop.city_name} · ${fr.feed.kmAway(shop.distance_km)}` : shop.city_name;
  const networks = cleanNetworks(shop.networks).filter((n) => n !== 'whatsapp');
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`${shop.name}, ${what}, ${where}`} onPress={onPress} pressedScale={0.97} style={styles.root} testID="result-shop">
      <View style={styles.head}>
        <Avatar name={shop.name} uri={shop.avatar_url} size={44} />
        <View style={styles.body}>
          <View style={styles.nameRow}>
            <Text variant="bodyStrong" numberOfLines={1} style={styles.shrink}>
              {shop.name}
            </Text>
            {shop.is_founder ? <StatusBadge kind="founder" quiet /> : null}
          </View>
          <View style={styles.meta}>
            <ShopRating rating={{ avg: shop.rating_avg, count: shop.rating_count }} showCount />
            <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.shrink}>
              · {where}
            </Text>
          </View>
        </View>
      </View>
      {what ? (
        <Text variant="caption" numberOfLines={1} style={styles.what} testID="result-shop-what">
          {what}
        </Text>
      ) : null}
      {shop.previews.length > 0 ? (
        <View style={styles.photos}>
          {shop.previews.map((path) => (
            <Image key={path} source={{ uri: publicUrl('post-media', path) }} style={styles.photo} contentFit="cover" transition={150} />
          ))}
        </View>
      ) : null}
      {networks.length > 0 ? (
        <Text variant="caption" tone="secondary" numberOfLines={1} testID="result-shop-networks">
          {fr.shopKinds.sellsOn(networks.map((n) => fr.shopKinds.networks[n]).join(', '))}
        </Text>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  root: { width: SHOP_CARD_WIDTH, padding: spacing.md, gap: spacing.sm, borderRadius: cut.md, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, ...shadows.card },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  body: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  shrink: { flexShrink: 1 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  what: { ...fontScale.s13, color: colors.text },
  photos: { flexDirection: 'row', gap: spacing.xs },
  photo: { flex: 1, aspectRatio: 4 / 5, borderRadius: radius.sm, backgroundColor: colors.tile },
});
