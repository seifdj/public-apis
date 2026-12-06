import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { canAppeal, type MyDecision } from '@/features/moderation/api';
import { actionLabel, formatDay, isFuture } from '@/features/moderation/format';
import { useAppeal, useMyDecisions } from '@/features/moderation/hooks';
import { NoteSheet } from '@/features/moderation/NoteSheet';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';
import { colors, radius, spacing } from '@/theme/theme';
import { EmptyState, GlassCard, PillButton, Screen, ScreenHeader, StatusBadge, Text } from '@/ui';
import { ShieldCheck } from '@/ui/icons';

function DecisionCard({ decision, onContest }: { decision: MyDecision; onContest: () => void }) {
  const restoring = decision.action === 'unhide_post' || decision.action === 'unsuspend_shop';
  const suspendedNow = decision.action === 'suspend_shop' && !decision.reverted_at && isFuture(decision.suspended_until);
  return (
    <GlassCard style={styles.card} testID="decision-card">
      <View style={styles.head}>
        <Text variant="bodyStrong" style={styles.flex}>
          {actionLabel(decision)}
        </Text>
        {decision.reverted_at ? (
          <StatusBadge kind="sold" label={fr.moderation.lifted} />
        ) : suspendedNow ? (
          <StatusBadge kind="hidden" label={fr.moderation.inForce} />
        ) : restoring ? (
          <StatusBadge kind="available" label={fr.moderation.lifted} hideText />
        ) : null}
      </View>
      <Text variant="caption" tone="muted">
        {formatDay(decision.created_at)}
        {decision.action === 'suspend_shop' && decision.suspended_until ? ` · ${fr.moderation.until(formatDay(decision.suspended_until))}` : ''}
      </Text>
      {decision.post?.title ? (
        <Text variant="caption" tone="secondary">
          {fr.decisions.about(decision.post.title)}
        </Text>
      ) : null}
      <Text style={styles.reason}>{decision.reason}</Text>

      {decision.appeal_status !== 'none' ? (
        <View style={styles.appeal}>
          <Text variant="label" tone="secondary">
            {decision.appeal_status === 'appealed' ? fr.decisions.pending : fr.moderation.appeal[decision.appeal_status]}
          </Text>
          {decision.appeal_text ? (
            <Text variant="caption" tone="secondary">
              {fr.decisions.yourAppeal} : {decision.appeal_text}
            </Text>
          ) : null}
          {decision.appeal_note ? (
            <Text variant="caption">
              {fr.decisions.answer} : {decision.appeal_note}
            </Text>
          ) : null}
        </View>
      ) : null}

      {canAppeal(decision) ? <PillButton label={fr.decisions.contest} variant="secondary" size="sm" onPress={onContest} style={styles.contest} testID="decision-contest" /> : null}
    </GlassCard>
  );
}

/** Décisions de modération qui me concernent, avec leur motif, et le bouton Contester (une fois par décision). */
export default function DecisionsScreen() {
  const query = useMyDecisions();
  const appeal = useAppeal();
  const [contesting, setContesting] = useState<MyDecision | null>(null);
  const [sent, setSent] = useState(false);
  const decisions = query.data ?? [];

  return (
    <Screen>
      <ScreenHeader title={fr.decisions.title} />
      {query.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : decisions.length === 0 ? (
        <EmptyState icon={<ShieldCheck color={colors.primary} size={28} />} title={fr.decisions.empty.title} description={fr.decisions.empty.body} />
      ) : (
        <>
          <Text tone="secondary" style={styles.intro}>
            {sent ? fr.decisions.sent : fr.decisions.intro}
          </Text>
          {decisions.map((d) => (
            <DecisionCard key={d.id} decision={d} onContest={() => setContesting(d)} />
          ))}
        </>
      )}
      <NoteSheet
        visible={contesting !== null}
        title={fr.decisions.contestTitle}
        hint={fr.decisions.contestHint}
        label={fr.decisions.contestLabel}
        placeholder={fr.decisions.contestPlaceholder}
        minLength={10}
        tooShort={fr.decisions.contestTooShort}
        confirmLabel={fr.decisions.send}
        onClose={() => setContesting(null)}
        onConfirm={async (text) => {
          if (!contesting) return;
          try {
            await appeal.mutateAsync({ actionId: contesting.id, text });
          } catch (e) {
            throw new Error(toUserMessage(e));
          }
          setSent(true);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: spacing.xxxl },
  intro: { marginBottom: spacing.lg },
  card: { marginBottom: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  reason: { marginTop: spacing.sm },
  appeal: { marginTop: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.primarySoft, gap: spacing.xs },
  contest: { marginTop: spacing.md, alignSelf: 'flex-start' },
});
