import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { ShopRating } from '@/features/reviews/ShopRating';
import type { SponsoredShop } from '@/features/sponsor/api';
import { fr } from '@/i18n/fr';
import { mediaCover } from '@/lib/media';
import { colors, radius, shadows, spacing } from '@/theme/theme';
import { Avatar, PillButton, PressableScale, StatusBadge, Text } from '@/ui';

export interface SponsoredCardProps {
  shop: SponsoredShop;
  /** The shop is mine: I see my card as clients do, without a follow button. */
  mine: boolean;
  following: boolean;
  onOpen: () => void;
  onFollow: () => void;
}

/**
 * Top tab, above the ranking: the shop that is put forward around here. It says « Sponsorisé » and where,
 * so nobody takes it for the first of the ranking, which stays as it is underneath.
 */
export function SponsoredCard({ shop, mine, following, onOpen, onFollow }: SponsoredCardProps) {
  const covers = shop.covers.map((m) => mediaCover(m, 480)).filter((u): u is string => !!u);
  const rating = shop.rating_count > 0 && shop.rating_avg !== null ? { avg: shop.rating_avg, count: shop.rating_count } : undefined;
  const where = shop.distance_km !== null && shop.distance_km > 0 ? `${shop.city_name} · ${fr.feed.kmAway(shop.distance_km)}` : shop.city_name;
  return (
    <View style={styles.root} accessibilityLabel={fr.sponsor.cardLabel(shop.name)} testID="sponsored-card">
      <View style={styles.head}>
        <StatusBadge kind="sponsored" />
        <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.flexShrink}>
          {fr.sponsor.where(shop.city_name)}
        </Text>
      </View>
      <PressableScale accessibilityRole="button" accessibilityLabel={shop.name} onPress={onOpen} haptic="none" pressedScale={0.98} style={styles.identity} testID="sponsored-open">
        <Avatar name={shop.name} uri={shop.avatar_url} size={52} />
        <View style={styles.flex}>
          <Text variant="h3" numberOfLines={1} testID="sponsored-name">
            {shop.name}
          </Text>
          <View style={styles.meta}>
            <ShopRating rating={rating} />
            <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.flexShrink}>
              · {where}
            </Text>
          </View>
        </View>
      </PressableScale>
      {covers.length > 0 ? (
        <View style={styles.covers}>
          {covers.map((uri) => (
            <Image key={uri} source={{ uri }} style={styles.cover} contentFit="cover" transition={150} />
          ))}
        </View>
      ) : null}
      <View style={styles.actions}>
        <PillButton label={fr.sponsor.open} onPress={onOpen} style={styles.flex} testID="sponsored-view" />
        {mine ? null : <PillButton label={following ? fr.feed.following : fr.feed.follow} variant="secondary" onPress={onFollow} testID="sponsored-follow" />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { padding: spacing.md, borderRadius: radius.xl, backgroundColor: colors.surface, gap: spacing.md, ...shadows.glass },
  flex: { flex: 1, minWidth: 0 },
  flexShrink: { flexShrink: 1 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  covers: { flexDirection: 'row', gap: 6 },
  cover: { flex: 1, height: 74, borderRadius: radius.md, backgroundColor: colors.tile },
  actions: { flexDirection: 'row', gap: spacing.sm },
});
