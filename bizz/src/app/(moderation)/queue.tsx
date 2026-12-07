import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import type { LinkQueueItem } from '@/features/links/api';
import { useLinkQueue, useReviewShopLink } from '@/features/links/hooks';
import { LinkReviewCard } from '@/features/links/LinkReviewCard';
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

type ReportTab = ReportTargetKind;
type Tab = 'validate' | 'links' | ReportTab;
// 'validate' = posts waiting to go online; 'links' = shop websites to look at; the four others are the kinds of reported content
const TABS: Tab[] = ['validate', 'links', 'post', 'shop', 'message', 'review'];

/**
 * 11. Modération : compteur « à traiter », puis cinq onglets. « À valider » : les publications qui attendent
 * d'être mises en ligne (Valider / Refuser). Publications / Comptes / Messages / Avis : les signalements (Ignorer / Masquer / Suspendre).
 */
export default function QueueScreen() {
  const router = useRouter();
  const reports = useModerationQueue();
  const reviews = useReviewQueue();
  const act = useModerate();
  const review = useReviewPost();
  const links = useLinkQueue();
  const reviewLink = useReviewShopLink();
  const [blocking, setBlocking] = useState<LinkQueueItem | null>(null);
  const [picked, setPicked] = useState<Tab | null>(null);
  const [pending, setPending] = useState<{ item: QueueItem; decision: Decision } | null>(null);
  const [refusing, setRefusing] = useState<ReviewItem | null>(null);
  const allReports = reports.data ?? [];
  const toValidate = reviews.data ?? [];
  const toCheck = links.data ?? [];
  const count = (t: Tab) => (t === 'validate' ? toValidate.length : t === 'links' ? toCheck.length : allReports.filter((i) => i.target_type === t).length);
  const label = (t: Tab) => (t === 'validate' ? fr.review.tab : t === 'links' ? fr.siteLink.tab : fr.moderation.tabs[t]);
  // until the moderator picks a tab, open the first one that has work
  const tab = picked ?? TABS.find((t) => count(t) > 0) ?? 'validate';
  const shown = tab === 'validate' || tab === 'links' ? [] : allReports.filter((i) => i.target_type === tab);
  const query = tab === 'validate' ? reviews : tab === 'links' ? links : reports;
  // every list is needed to choose the opening tab
  const loading = picked === null ? reviews.isPending || reports.isPending || links.isPending : query.isPending;

  return (
    <Screen withTabBar>
      <ModerationHeader title={fr.moderation.toHandle(allReports.length + toValidate.length + toCheck.length)} />
      <View style={styles.tabs}>
        {TABS.map((t) => (
          <Chip key={t} label={count(t) > 0 ? `${label(t)} ${count(t)}` : label(t)} selected={tab === t} onPress={() => setPicked(t)} onBackground testID={`queue-tab-${t}`} />
        ))}
      </View>

      {loading ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : query.isError ? (
        <EmptyState title={fr.moderation.notAllowed.title} description={toUserMessage(query.error)} />
      ) : tab === 'validate' ? (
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
      ) : tab === 'links' ? (
        toCheck.length === 0 ? (
          <EmptyState icon={<CircleCheck color={colors.success} size={28} />} title={fr.siteLink.empty.title} description={fr.siteLink.empty.body} />
        ) : (
          toCheck.map((item) => (
            <LinkReviewCard
              key={item.shop_id}
              item={item}
              busy={reviewLink.isPending && reviewLink.variables?.shopId === item.shop_id}
              onApprove={() => reviewLink.mutate({ shopId: item.shop_id, approve: true }, { onError: (e) => Alert.alert(toUserMessage(e)) })}
              onBlock={() => setBlocking(item)}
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
        regulatedReasons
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
      <NoteSheet
        visible={blocking !== null}
        title={fr.siteLink.blockTitle}
        hint={fr.siteLink.blockHint}
        label={fr.moderation.reason}
        placeholder={fr.moderation.reasonPlaceholder}
        minLength={5}
        tooShort={fr.moderation.reasonTooShort}
        confirmLabel={fr.siteLink.block}
        danger
        onClose={() => setBlocking(null)}
        onConfirm={async (reason) => {
          if (!blocking) return;
          try {
            await reviewLink.mutateAsync({ shopId: blocking.shop_id, approve: false, reason });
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
