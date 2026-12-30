import { StyleSheet, View } from 'react-native';

import type { HistoryItem } from '@/features/moderation/api';
import { actionLabel, formatDay, formatMoment } from '@/features/moderation/format';
import { fr } from '@/i18n/fr';
import { spacing } from '@/theme/theme';
import { type Column, DataTable, PillButton, StatusBadge, Text } from '@/ui';

/**
 * The journal of decisions as a table, on a computer screen: when, what, about whom, why, by whom, and what can
 * still be done (lift it, or answer its appeal). The phone shows the same lines as cards (`HistoryCard`).
 */
export function HistoryTable({
  items,
  isAdmin,
  onLift,
  onDecideAppeal,
  title,
}: {
  items: readonly HistoryItem[];
  isAdmin: boolean;
  onLift: (item: HistoryItem) => void;
  onDecideAppeal: (item: HistoryItem, verdict: 'upheld' | 'overturned') => void;
  title?: string;
}) {
  const columns: Column<HistoryItem>[] = [
    { key: 'when', title: fr.moderation.columns.when, width: 130, render: (i) => <Text tone="secondary">{formatMoment(i.created_at)}</Text> },
    {
      key: 'decision',
      title: fr.moderation.columns.decision,
      flex: 2,
      render: (i) => (
        <View style={styles.stack}>
          <Text variant="bodyStrong" numberOfLines={2}>
            {actionLabel(i)}
          </Text>
          <View style={styles.badges}>
            {i.active ? <StatusBadge kind="hidden" label={fr.moderation.inForce} /> : i.reverted_at ? <StatusBadge kind="sold" label={fr.moderation.lifted} /> : null}
            {i.action === 'suspend_shop' && i.suspended_until ? (
              <Text variant="caption" tone="secondary">
                {fr.moderation.until(formatDay(i.suspended_until))}
              </Text>
            ) : null}
          </View>
        </View>
      ),
    },
    {
      key: 'about',
      title: fr.moderation.columns.about,
      flex: 2,
      render: (i) => {
        // a message decision is about its sender, who may be the client of the conversation, not the shop
        const who = i.target_type === 'message' ? (i.user_name ?? i.shop?.name) : (i.shop?.name ?? i.user_name);
        return (
          <View style={styles.stack}>
            <Text numberOfLines={1}>{who ?? '–'}</Text>
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {[i.post_title, i.city ? `${i.city} (${i.department})` : null].filter(Boolean).join(' · ')}
            </Text>
          </View>
        );
      },
    },
    {
      key: 'reason',
      title: fr.moderation.columns.reason,
      flex: 3,
      render: (i) => (
        <View style={styles.stack}>
          <Text numberOfLines={2}>{i.reason}</Text>
          {i.appeal_status !== 'none' ? (
            <Text variant="caption" tone={i.appeal_status === 'appealed' ? 'accent' : 'secondary'} numberOfLines={3} testID="history-appeal">
              {fr.moderation.appeal[i.appeal_status]}
              {i.appeal_text ? ` : ${i.appeal_text}` : ''}
              {i.appeal_note ? ` · ${fr.moderation.appealAnswer} : ${i.appeal_note}` : ''}
            </Text>
          ) : null}
        </View>
      ),
    },
    {
      key: 'by',
      title: fr.moderation.columns.by,
      width: 120,
      render: (i) => (
        <Text tone="secondary" numberOfLines={1}>
          {i.moderator}
        </Text>
      ),
    },
    {
      key: 'actions',
      title: '',
      width: 230,
      align: 'right',
      render: (i) =>
        i.appeal_status === 'appealed' ? (
          isAdmin ? (
            <View style={styles.actions}>
              <PillButton label={fr.moderation.uphold} variant="secondary" size="sm" onPress={() => onDecideAppeal(i, 'upheld')} testID="appeal-uphold" />
              <PillButton label={fr.moderation.overturn} size="sm" onPress={() => onDecideAppeal(i, 'overturned')} testID="appeal-overturn" />
            </View>
          ) : (
            <Text variant="caption" tone="secondary">
              {fr.moderation.adminOnly}
            </Text>
          )
        ) : i.active ? (
          <PillButton label={fr.moderation.lift} variant="secondary" size="sm" onPress={() => onLift(i)} testID="history-lift" />
        ) : null,
    },
  ];
  return <DataTable title={title} columns={columns} rows={items} rowKey={(i) => i.id} rowHeight={64} rowTestID="history-card" testID="history-table" />;
}

const styles = StyleSheet.create({
  stack: { gap: 2 },
  badges: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
