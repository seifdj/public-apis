import { StyleSheet, View } from 'react-native';

import type { HistoryItem } from '@/features/moderation/api';
import { actionLabel, formatDay, formatMoment } from '@/features/moderation/format';
import { fr } from '@/i18n/fr';
import { colors, radius, spacing } from '@/theme/theme';
import { GlassCard, PillButton, StatusBadge, Text } from '@/ui';

export interface HistoryCardProps {
  item: HistoryItem;
  /** Only an admin settles an appeal. */
  isAdmin: boolean;
  onLift: () => void;
  onDecideAppeal: (verdict: 'upheld' | 'overturned') => void;
}

/** One decision of the journal: what, about whom, why, by whom, whether it still applies, and its appeal. */
export function HistoryCard({ item, isAdmin, onLift, onDecideAppeal }: HistoryCardProps) {
  // a message decision is about its sender, who may be the client of the conversation, not the shop
  const who = item.target_type === 'message' ? (item.user_name ?? item.shop?.name) : (item.shop?.name ?? item.user_name);
  const about = [who, item.post_title, item.city ? `${item.city} (${item.department})` : null].filter(Boolean).join(' · ');
  return (
    <GlassCard style={styles.card} testID="history-card">
      <View style={styles.head}>
        <Text variant="bodyStrong" style={styles.flex}>
          {actionLabel(item)}
        </Text>
        {item.active ? <StatusBadge kind="hidden" label={fr.moderation.inForce} /> : item.reverted_at ? <StatusBadge kind="sold" label={fr.moderation.lifted} /> : null}
      </View>
      {about ? (
        <Text variant="caption" tone="secondary">
          {about}
        </Text>
      ) : null}
      {item.action !== 'ignore' || item.reason !== 'Signalement non retenu.' ? <Text style={styles.reason}>{item.reason}</Text> : null}
      <Text variant="caption" tone="muted">
        {formatMoment(item.created_at)} · {fr.moderation.by(item.moderator)}
        {item.action === 'suspend_shop' && item.suspended_until ? ` · ${fr.moderation.until(formatDay(item.suspended_until))}` : ''}
      </Text>

      {item.appeal_status !== 'none' ? (
        <View style={styles.appeal} testID="history-appeal">
          <Text variant="label" tone={item.appeal_status === 'appealed' ? 'accent' : 'secondary'}>
            {fr.moderation.appeal[item.appeal_status]}
          </Text>
          {item.appeal_text ? <Text>{item.appeal_text}</Text> : null}
          {item.appeal_note ? (
            <Text variant="caption" tone="secondary">
              {fr.moderation.appealAnswer} : {item.appeal_note}
            </Text>
          ) : null}
          {item.appeal_status === 'appealed' ? (
            isAdmin ? (
              <View style={styles.actions}>
                <PillButton label={fr.moderation.uphold} variant="secondary" size="sm" onPress={() => onDecideAppeal('upheld')} style={styles.flex} testID="appeal-uphold" />
                <PillButton label={fr.moderation.overturn} size="sm" onPress={() => onDecideAppeal('overturned')} style={styles.flex} testID="appeal-overturn" />
              </View>
            ) : (
              <Text variant="caption" tone="secondary">
                {fr.moderation.adminOnly}
              </Text>
            )
          ) : null}
        </View>
      ) : null}

      {item.active && item.appeal_status !== 'appealed' ? <PillButton label={fr.moderation.lift} variant="secondary" size="sm" onPress={onLift} style={styles.lift} testID="history-lift" /> : null}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  reason: { marginVertical: spacing.xs },
  appeal: { marginTop: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.primarySoft, gap: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  lift: { marginTop: spacing.md, alignSelf: 'flex-start' },
});
