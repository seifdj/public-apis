import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { LinkQueueItem } from '@/features/links/api';
import { useLinkQueue, useReviewShopLink } from '@/features/links/hooks';
import { LinkReviewCard } from '@/features/links/LinkReviewCard';
import { linkReasonText } from '@/features/links/reasonText';
import type { Decision, QueueItem, ReportTargetKind, ReviewItem } from '@/features/moderation/api';
import { DecisionSheet } from '@/features/moderation/DecisionSheet';
import { useModerate, useModerationQueue, useReviewPost, useReviewQueue } from '@/features/moderation/hooks';
import { ModerationHeader } from '@/features/moderation/ModerationHeader';
import { NoteSheet } from '@/features/moderation/NoteSheet';
import { formatMoment } from '@/features/moderation/format';
import { QueueCard, QueueTags, QueueThumb, queueTitle } from '@/features/moderation/QueueCard';
import { ReviewCard } from '@/features/moderation/ReviewCard';
import { fr } from '@/i18n/fr';
import { say } from '@/lib/dialog';
import { toUserMessage } from '@/lib/errors';
import { displayLink } from '@/lib/links';
import { colors, spacing } from '@/theme/theme';
import { Avatar, Chip, type Column, DataTable, EmptyState, LoadingShapes, PillButton, Screen, StatusBadge, Text } from '@/ui';
import { CircleCheck } from '@/ui/icons';
import { useDesktop } from '@/ui/useDesktop';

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
  const desktop = useDesktop();
  const openReport = (item: QueueItem) => router.push({ pathname: '/moderation-report/[id]', params: { id: item.report_id } });
  // a computer screen: the reports and the links to check as tables; a line of the reports opens its detail
  const reportColumns: Column<QueueItem>[] = [
    {
      key: 'content',
      title: fr.moderation.columns.content,
      flex: 3,
      render: (item) => (
        <View style={styles.content}>
          <QueueThumb item={item} size={40} />
          <View style={styles.flex}>
            <Text variant="bodyStrong" numberOfLines={1}>
              {queueTitle(item)}
            </Text>
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {item.target_type === 'message' && item.user ? fr.moderation.sentBy(item.user.name) : (item.shop?.name ?? '')}
            </Text>
            <QueueTags item={item} />
          </View>
        </View>
      ),
    },
    { key: 'reasons', title: fr.moderation.columns.reasons, flex: 2, render: (item) => <Text numberOfLines={2}>{item.reasons.map((r) => fr.report.reasons[r]).join(' · ')}</Text> },
    { key: 'count', title: fr.moderation.columns.reports, width: 120, render: (item) => String(item.count) },
    { key: 'place', title: fr.moderation.columns.place, flex: 1, render: (item) => (item.city ? `${item.city} (${item.department})` : item.department) },
    { key: 'last', title: fr.moderation.columns.last, width: 150, render: (item) => <Text tone="secondary">{formatMoment(item.last_at)}</Text> },
    { key: 'open', title: '', width: 110, align: 'right', render: (item) => <PillButton label={fr.moderation.openReport} variant="secondary" size="sm" onPress={() => openReport(item)} testID="queue-open" /> },
  ];
  const linkColumns: Column<LinkQueueItem>[] = [
    {
      key: 'shop',
      title: fr.moderation.columns.shop,
      flex: 2,
      render: (item) => (
        <View style={styles.content}>
          <Avatar name={item.shop.name} uri={item.shop.avatar_url} size={36} />
          <View style={styles.flex}>
            <Text variant="bodyStrong" numberOfLines={1}>
              {item.shop.name}
            </Text>
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              @{item.shop.slug} · {item.city}
            </Text>
          </View>
        </View>
      ),
    },
    {
      key: 'link',
      title: fr.moderation.columns.link,
      flex: 3,
      render: (item) => {
        const reason = linkReasonText(item.reason);
        return (
          <View>
            <Text numberOfLines={1} selectable testID="link-review-url">
              {displayLink(item.url)}
            </Text>
            {reason ? (
              <Text variant="caption" tone="danger" numberOfLines={2}>
                {reason}
              </Text>
            ) : null}
          </View>
        );
      },
    },
    {
      key: 'state',
      title: fr.moderation.columns.state,
      width: 130,
      render: (item) => <StatusBadge kind={item.status === 'review' ? 'hidden' : 'available'} label={item.status === 'review' ? fr.siteLink.hiddenNow : fr.siteLink.visibleNow} />,
    },
    { key: 'reports', title: fr.moderation.columns.reports, width: 120, render: (item) => String(item.reports) },
    {
      key: 'actions',
      title: '',
      width: 230,
      align: 'right',
      render: (item) => (
        <View style={styles.rowActions}>
          <PillButton label={fr.siteLink.block} variant="secondary" size="sm" onPress={() => setBlocking(item)} testID="link-block" />
          <PillButton
            label={fr.siteLink.approve}
            variant="accent"
            size="sm"
            loading={reviewLink.isPending && reviewLink.variables?.shopId === item.shop_id}
            onPress={() => reviewLink.mutate({ shopId: item.shop_id, approve: true }, { onError: (e) => say(toUserMessage(e)) })}
            testID="link-approve"
          />
        </View>
      ),
    },
  ];

  return (
    <Screen withTabBar>
      <ModerationHeader title={fr.moderation.toHandle(allReports.length + toValidate.length + toCheck.length)} />
      <View style={styles.tabs}>
        {TABS.map((t) => (
          <Chip key={t} label={count(t) > 0 ? `${label(t)} ${count(t)}` : label(t)} selected={tab === t} onPress={() => setPicked(t)} onBackground testID={`queue-tab-${t}`} />
        ))}
      </View>

      {loading ? (
        <LoadingShapes kind="cards" />
      ) : query.isError ? (
        <EmptyState title={fr.moderation.notAllowed.title} description={toUserMessage(query.error)} />
      ) : tab === 'validate' ? (
        toValidate.length === 0 ? (
          <EmptyState icon={<CircleCheck color={colors.success} size={28} />} title={fr.review.empty.title} description={fr.review.empty.body} />
        ) : (
          <View style={desktop ? styles.grid : undefined}>
            {toValidate.map((item) => (
              <View key={item.id} style={desktop ? styles.gridCell : undefined}>
                <ReviewCard
                  item={item}
                  busy={review.isPending && review.variables?.postId === item.id}
                  onValidate={() => review.mutate({ postId: item.id, approve: true }, { onError: (e) => say(toUserMessage(e)) })}
                  onRefuse={() => setRefusing(item)}
                />
              </View>
            ))}
          </View>
        )
      ) : tab === 'links' ? (
        toCheck.length === 0 ? (
          <EmptyState icon={<CircleCheck color={colors.success} size={28} />} title={fr.siteLink.empty.title} description={fr.siteLink.empty.body} />
        ) : desktop ? (
          <DataTable columns={linkColumns} rows={toCheck} rowKey={(i) => i.shop_id} rowHeight={64} rowTestID="link-review-card" testID="links-table" />
        ) : (
          toCheck.map((item) => (
            <LinkReviewCard
              key={item.shop_id}
              item={item}
              busy={reviewLink.isPending && reviewLink.variables?.shopId === item.shop_id}
              onApprove={() => reviewLink.mutate({ shopId: item.shop_id, approve: true }, { onError: (e) => say(toUserMessage(e)) })}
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
      ) : desktop ? (
        <DataTable columns={reportColumns} rows={shown} rowKey={(i) => i.report_id} onRowPress={openReport} rowHeight={68} rowTestID="queue-card" testID="reports-table" />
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
  flex: { flex: 1, minWidth: 0 },
  content: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg },
  gridCell: { width: '48.5%' },
});
