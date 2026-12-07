import { ActivityIndicator, StyleSheet } from 'react-native';

import { useMyProfile } from '@/features/account/hooks';
import { HistoryCard } from '@/features/moderation/HistoryCard';
import { useModerationHistory } from '@/features/moderation/hooks';
import { ModerationHeader } from '@/features/moderation/ModerationHeader';
import { useHistoryActions } from '@/features/moderation/useHistoryActions';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';
import { colors, spacing } from '@/theme/theme';
import { EmptyState, Screen, Text } from '@/ui';
import { CircleCheck } from '@/ui/icons';

/** What is in force in my zone right now: suspended accounts and hidden contents, each with "Lever". */
export default function AccountsScreen() {
  const query = useModerationHistory();
  const isAdmin = useMyProfile().data?.is_admin ?? false;
  const actions = useHistoryActions();
  const active = (query.data ?? []).filter((a) => a.active);
  const suspended = active.filter((a) => a.action === 'suspend_shop');
  const hidden = active.filter((a) => a.action !== 'suspend_shop');

  return (
    <Screen withTabBar>
      <ModerationHeader title={fr.moderation.accountsTitle} />
      {query.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : query.isError ? (
        <EmptyState title={fr.moderation.notAllowed.title} description={toUserMessage(query.error)} />
      ) : active.length === 0 ? (
        <EmptyState icon={<CircleCheck color={colors.success} size={28} />} title={fr.moderation.accountsEmpty.title} description={fr.moderation.accountsEmpty.body} />
      ) : (
        <>
          {suspended.length > 0 ? (
            <Text variant="label" tone="secondary" style={styles.section}>
              {fr.moderation.suspendedSection}
            </Text>
          ) : null}
          {suspended.map((item) => (
            <HistoryCard key={item.id} item={item} isAdmin={isAdmin} onLift={() => actions.lift(item)} onDecideAppeal={(verdict) => actions.decideAppeal(item, verdict)} />
          ))}
          {hidden.length > 0 ? (
            <Text variant="label" tone="secondary" style={styles.section}>
              {fr.moderation.hiddenSection}
            </Text>
          ) : null}
          {hidden.map((item) => (
            <HistoryCard key={item.id} item={item} isAdmin={isAdmin} onLift={() => actions.lift(item)} onDecideAppeal={(verdict) => actions.decideAppeal(item, verdict)} />
          ))}
        </>
      )}
      {actions.sheet}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: spacing.xxxl },
  section: { marginBottom: spacing.sm, marginTop: spacing.xs },
});
