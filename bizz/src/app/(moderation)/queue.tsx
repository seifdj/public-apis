import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import type { Decision, QueueItem, ReportTargetKind, ReviewItem } from '@/features/moderation/api';
import { DecisionSheet } from '@/features/moderation/DecisionSheet';
import { useModerate, useModerationQueue, useReviewPost, useReviewQueue } from '@/features/moderation/hooks';
import { ModerationHeader } from '@/features/moderation/ModerationHeader';
import { NoteSheet } from '@/features/moderation/NoteSheet';
import { QueueCard } from '@/features/moderation/QueueCard';
import { ReviewCard } from '@/features/moderation/ReviewCard';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';
import { colors, spacing } from '@/theme/theme';
import { Chip, EmptyState, Screen, Text } from '@/ui';
import { CircleCheck } from '@/ui/icons';

type ReportTab = Exclude<ReportTargetKind, 'review'>;
type Tab = 'review' | ReportTab;
const TABS: Tab[] = ['review', 'post', 'shop', 'message'];

/**
 * 11. Modération : compteur « à traiter », puis quatre onglets. « À valider » : les publications qui attendent
 * d'être mises en ligne (Valider / Refuser). Publications / Comptes / Messages : les signalements (Ignorer / Masquer / Suspendre).
 */
export default function QueueScreen() {
  const router = useRouter();
  const reports = useModerationQueue();
  const reviews = useReviewQueue();
  const act = useModerate();
  const review = useReviewPost();
  const [tab, setTab] = useState<Tab>('review');
  const [pending, setPending] = useState<{ item: QueueItem; decision: Decision } | null>(null);
  const [refusing, setRefusing] = useState<ReviewItem | null>(null);
  const allReports = reports.data ?? [];
  const toValidate = reviews.data ?? [];
  const count = (t: Tab) => (t === 'review' ? toValidate.length : allReports.filter((i) => i.target_type === t).length);
  const label = (t: Tab) => (t === 'review' ? fr.review.tab : fr.moderation.tabs[t]);
  const shown = tab === 'review' ? [] : allReports.filter((i) => i.target_type === tab);
  const query = tab === 'review' ? reviews : reports;

  return (
    <Screen withTabBar>
      <ModerationHeader title={fr.moderation.toHandle(allReports.length + toValidate.length)} />
      <View style={styles.tabs}>
        {TABS.map((t) => (
          <Chip key={t} label={count(t) > 0 ? `${label(t)} ${count(t)}` : label(t)} selected={tab === t} onPress={() => setTab(t)} onBackground testID={`queue-tab-${t}`} />
        ))}
      </View>

      {query.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : query.isError ? (
        <EmptyState title={fr.moderation.notAllowed.title} description={toUserMessage(query.error)} />
      ) : tab === 'review' ? (
        toValidate.length === 0 ? (
          <EmptyState icon={<CircleCheck color={colors.success} size={28} />} title={fr.review.empty.title} description={fr.review.empty.body} />
        ) : (
          toValidate.map((item) => (
            <ReviewCard
              key={item.id}
              item={item}
              busy={review.isPending && review.variables?.postId === item.id}
              onValidate={() => review.mutate({ postId: item.id, approve: true }, { onError: (e) => Alert.alert(toUserMessage(e)) })}
              onRefuse={() => setRefusing(item)}
            />
          ))
        )
      ) : allReports.length === 0 ? (
        <EmptyState icon={<CircleCheck color={colors.success} size={28} />} title={fr.moderation.emptyQueue.title} description={fr.moderation.emptyQueue.body} />
      ) : shown.length === 0 ? (
        <Text tone="secondary" align="center" style={styles.loader}>
          {fr.moderation.emptyTab}
        </Text>
      ) : (
        shown.map((item) => (
          <QueueCard key={item.report_id} item={item} onOpen={() => router.push({ pathname: '/moderation-report/[id]', params: { id: item.report_id } })} onDecide={(decision) => setPending({ item, decision })} />
        ))
      )}

      <DecisionSheet
        decision={pending?.decision ?? null}
        onClose={() => setPending(null)}
        onConfirm={async (reason, days) => {
          if (!pending) return;
          try {
            await act.mutateAsync({ reportId: pending.item.report_id, action: pending.decision, reason, days });
          } catch (e) {
            throw new Error(toUserMessage(e));
          }
        }}
      />
      <NoteSheet
        visible={refusing !== null}
        title={fr.review.refuseTitle}
        hint={fr.review.refuseHint}
        label={fr.moderation.reason}
        placeholder={fr.moderation.reasonPlaceholder}
        minLength={5}
        tooShort={fr.moderation.reasonTooShort}
        confirmLabel={fr.review.refuse}
        danger
        onClose={() => setRefusing(null)}
        onConfirm={async (reason) => {
          if (!refusing) return;
          try {
            await review.mutateAsync({ postId: refusing.id, approve: false, reason });
          } catch (e) {
            throw new Error(toUserMessage(e));
          }
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.lg },
  loader: { marginTop: spacing.xxxl },
});
