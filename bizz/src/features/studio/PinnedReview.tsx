import { StyleSheet, View } from 'react-native';

import type { ShopReview } from '@/features/reviews/api';
import { Stars } from '@/features/reviews/Stars';
import { useShopInk } from '@/features/studio/ink';
import { fr } from '@/i18n/fr';
import { colors, radius, spacing } from '@/theme/theme';
import { PressableScale, Text } from '@/ui';

/** The review a shop chose to show at the top of its page (Bizz+): the stars, a few lines, who wrote it. Opens the reviews. */
export function PinnedReview({ review, onPress }: { review: ShopReview | undefined; onPress: () => void }) {
  const ink = useShopInk();
  if (!review?.body) return null;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={fr.studio.reviewOpen}
      onPress={onPress}
      haptic="none"
      pressedScale={0.98}
      style={[styles.root, { backgroundColor: ink.surface, borderColor: ink.border }]}
      testID="shop-pinned-review"
    >
      <View style={styles.head}>
        <Stars value={review.rating} size={13} />
        <Text variant="caption" numberOfLines={1} style={[styles.author, { color: ink.secondary }]}>
          {review.author_name}
        </Text>
      </View>
      <Text numberOfLines={3} style={{ color: ink.text }}>{`« ${review.body} »`}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  root: { marginHorizontal: spacing.screen, marginTop: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hairline, gap: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  author: { flexShrink: 1 },
});
