import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useReviewStatus } from '@/features/reviews/hooks';
import { ReviewSheet } from '@/features/reviews/ReviewsTab';
import { StarPicker, Stars } from '@/features/reviews/Stars';
import { fr } from '@/i18n/fr';
import { useUiStore } from '@/store/ui';
import { colors, spacing } from '@/theme/theme';
import { GlassCard, IconButton, PillButton, Text } from '@/ui';
import { Check, X } from '@/ui/icons';

export interface RateInConversationProps {
  shopId: string;
  shopName: string;
  /** The client wrote and the shop answered: from the second message of the exchange. */
  exchanged: boolean;
  /** Opened from the reminder notification: the card shows even if it was put off with "Plus tard". */
  fromReminder?: boolean;
}

/**
 * In a conversation, on the client side: as soon as the shop has answered (the second message of the
 * exchange), a card invites the client to rate the shop. A tap on a star opens the review sheet with
 * that note. The card leaves once the review is written, or for good with "Plus tard". The server
 * checks the same rule again when the review is saved (`save_review`).
 */
export function RateInConversation({ shopId, shopName, exchanged, fromReminder = false }: RateInConversationProps) {
  // asked only once the exchange exists, so the status is fetched right after the shop's reply
  const status = useReviewStatus(exchanged ? shopId : undefined).data;
  const dismissed = useUiStore((s) => s.reviewPromptsDismissed.includes(shopId));
  const dismiss = useUiStore((s) => s.dismissReviewPrompt);
  const [picked, setPicked] = useState(0);
  const [saved, setSaved] = useState<number | null>(null);

  if (saved !== null) {
    return (
      <GlassCard padding={spacing.lg} style={styles.card} testID="rate-thanks">
        <View style={styles.thanks}>
          <View style={styles.check}>
            <Check color={colors.text} size={18} strokeWidth={2.6} />
          </View>
          <View style={styles.flex}>
            <Text variant="bodyStrong">{fr.reviews.prompt.thanks}</Text>
            <Text variant="caption" tone="secondary">
              {fr.reviews.prompt.thanksBody}
            </Text>
          </View>
          <Stars value={saved} size={14} />
        </View>
      </GlassCard>
    );
  }
  if (!exchanged || (dismissed && !fromReminder) || !status?.can_review || status.review) return null;

  return (
    <GlassCard padding={spacing.lg} style={styles.card} testID="rate-prompt">
      <View style={styles.head}>
        <Text variant="h3" style={styles.flex}>
          {fr.reviews.prompt.title(shopName)}
        </Text>
        <IconButton label={fr.reviews.prompt.close} variant="plain" size={32} icon={<X color={colors.textSecondary} size={18} />} onPress={() => dismiss(shopId)} testID="rate-close" />
      </View>
      <Text variant="caption" tone="secondary" style={styles.body}>
        {fr.reviews.prompt.body}
      </Text>
      <View style={styles.stars}>
        <StarPicker value={picked} onChange={setPicked} size={34} testIDPrefix="rate-star" />
      </View>
      <PillButton label={fr.reviews.prompt.later} variant="ghost" size="sm" onPress={() => dismiss(shopId)} style={styles.later} testID="rate-later" />
      {picked > 0 ? <ReviewSheet shopId={shopId} initialRating={picked} initialBody="" onClose={() => setPicked(0)} onSaved={() => setSaved(picked)} /> : null}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  card: { marginVertical: spacing.md },
  flex: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  body: { marginTop: spacing.xs },
  stars: { marginTop: spacing.lg },
  later: { alignSelf: 'center', marginTop: spacing.sm },
  thanks: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  check: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.highlight },
});
