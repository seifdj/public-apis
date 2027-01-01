import { StyleSheet, View } from 'react-native';

import { fr } from '@/i18n/fr';
import { colors, fonts } from '@/theme/theme';
import { Text } from '@/ui';
import { Star } from '@/ui/icons';

export interface Rating {
  avg: number | null;
  count: number;
}

/** "4,8" as the app writes an average everywhere. */
export const formatRating = (avg: number): string => avg.toFixed(1).replace('.', ',');

/**
 * The star rating of a shop, shown next to its name wherever a shop appears: an orange star, the
 * average, and the number of reviews when there is room. A shop without a review yet shows an empty
 * star and "Nouveau", so the place of the rating never moves.
 */
export function ShopRating({
  rating,
  showCount = false,
  color = colors.text,
  mutedColor = colors.textSecondary,
  starColor = colors.accent,
  size = 13,
}: {
  rating: Rating | undefined;
  showCount?: boolean;
  color?: string;
  mutedColor?: string;
  /** Orange by default; ink on a coloured block, where orange would not show. */
  starColor?: string;
  size?: number;
}) {
  const rated = !!rating && rating.count > 0 && rating.avg !== null;
  const label = rated ? `${fr.reviews.average(formatRating(rating.avg!))}, ${fr.reviews.count(rating.count)}` : fr.reviews.notRatedYet;
  return (
    <View style={styles.root} accessible accessibilityLabel={label} testID="shop-rating">
      <Star color={rated ? starColor : mutedColor} fill={rated ? starColor : 'transparent'} size={size} strokeWidth={rated ? 1 : 1.8} />
      {rated ? (
        <Text style={[styles.value, { color, fontSize: size, lineHeight: size + 5 }]}>
          {formatRating(rating.avg!)}
          {showCount ? <Text style={[styles.count, { color: mutedColor, fontSize: size }]}> ({rating.count})</Text> : null}
        </Text>
      ) : (
        <Text style={[styles.count, { color: mutedColor, fontSize: size, lineHeight: size + 5 }]}>{fr.shop.noRating}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  value: { fontFamily: fonts.bodySemibold },
  count: { fontFamily: fonts.body },
});
