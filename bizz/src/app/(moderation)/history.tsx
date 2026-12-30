import { StyleSheet } from 'react-native';

import { useMyProfile } from '@/features/account/hooks';
import { HistoryCard } from '@/features/moderation/HistoryCard';
import { HistoryTable } from '@/features/moderation/HistoryTable';
import { useModerationHistory } from '@/features/moderation/hooks';
import { ModerationHeader } from '@/features/moderation/ModerationHeader';
import { useHistoryActions } from '@/features/moderation/useHistoryActions';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';
import { colors, spacing } from '@/theme/theme';
import { EmptyState, LoadingShapes, Screen, Text } from '@/ui';
import { Clock } from '@/ui/icons';
import { useDesktop } from '@/ui/useDesktop';

/** Journal des décisions de ma zone. Les contestations à lire sont en tête ; un admin les tranche ici. */
export default function HistoryScreen() {
  const query = useModerationHistory();
  const isAdmin = useMyProfile().data?.is_admin ?? false;
  const actions = useHistoryActions();
  const desktop = useDesktop();
  const all = query.data ?? [];
  const appealed = all.filter((a) => a.appeal_status === 'appealed');
  const items = [...appealed, ...all.filter((a) => a.appeal_status !== 'appealed')];

  return (
    <Screen withTabBar>
      <ModerationHeader title={fr.moderation.historyTitle} />
      {query.isPending ? (
        <LoadingShapes kind="cards" />
      ) : query.isError ? (
        <EmptyState title={fr.moderation.notAllowed.title} description={toUserMessage(query.error)} />
      ) : items.length === 0 ? (
        <EmptyState icon={<Clock color={colors.primary} size={28} />} title={fr.moderation.historyEmpty.title} description={fr.moderation.historyEmpty.body} />
      ) : (
        <>
          {appealed.length > 0 ? (
            <Text variant="bodyStrong" tone="accent" style={styles.appeals} testID="appeals-count">
              {fr.moderation.appealsToRead(appealed.length)}
            </Text>
          ) : null}
          {desktop ? (
            <HistoryTable items={items} isAdmin={isAdmin} onLift={actions.lift} onDecideAppeal={actions.decideAppeal} />
          ) : (
            items.map((item) => <HistoryCard key={item.id} item={item} isAdmin={isAdmin} onLift={() => actions.lift(item)} onDecideAppeal={(verdict) => actions.decideAppeal(item, verdict)} />)
          )}
        </>
      )}
      {actions.sheet}
    </Screen>
  );
}

const styles = StyleSheet.create({
  appeals: { marginBottom: spacing.md },
});
