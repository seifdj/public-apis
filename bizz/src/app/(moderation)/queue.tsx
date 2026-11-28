import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import type { Decision, QueueItem, ReportTargetKind } from '@/features/moderation/api';
import { DecisionSheet } from '@/features/moderation/DecisionSheet';
import { useModerate, useModerationQueue } from '@/features/moderation/hooks';
import { ModerationHeader } from '@/features/moderation/ModerationHeader';
import { QueueCard } from '@/features/moderation/QueueCard';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';
import { colors, spacing } from '@/theme/theme';
import { Chip, EmptyState, Screen, Text } from '@/ui';
import { CircleCheck } from '@/ui/icons';

type Tab = Exclude<ReportTargetKind, 'review'>;
const TABS: Tab[] = ['post', 'shop', 'message'];

/** 11. Modération : compteur « à traiter », onglets Publications / Comptes / Messages, cartes de signalement avec Ignorer / Masquer / Suspendre. */
export default function QueueScreen() {
  const router = useRouter();
  const query = useModerationQueue();
  const act = useModerate();
  const [tab, setTab] = useState<Tab>('post');
  const [pending, setPending] = useState<{ item: QueueItem; decision: Decision } | null>(null);
  const all = query.data ?? [];
  const items = all.filter((i) => i.target_type === tab);
  const count = (t: Tab) => all.filter((i) => i.target_type === t).length;

  return (
    <Screen withTabBar>
      <ModerationHeader title={fr.moderation.toHandle(all.length)} />
      <View style={styles.tabs}>
        {TABS.map((t) => (
          <Chip key={t} label={count(t) > 0 ? `${fr.moderation.tabs[t]} ${count(t)}` : fr.moderation.tabs[t]} selected={tab === t} onPress={() => setTab(t)} onBackground testID={`queue-tab-${t}`} />
        ))}
      </View>
      {query.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : query.isError ? (
        <EmptyState title={fr.moderation.notAllowed.title} description={toUserMessage(query.error)} />
      ) : all.length === 0 ? (
        <EmptyState icon={<CircleCheck color={colors.success} size={28} />} title={fr.moderation.emptyQueue.title} description={fr.moderation.emptyQueue.body} />
      ) : items.length === 0 ? (
        <Text tone="secondary" align="center" style={styles.loader}>
          {fr.moderation.emptyTab}
        </Text>
      ) : (
        items.map((item) => (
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.lg },
  loader: { marginTop: spacing.xxxl },
});
