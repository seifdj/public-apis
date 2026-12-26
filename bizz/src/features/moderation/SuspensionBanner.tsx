import { useRouter } from 'expo-router';
import { StyleSheet, type ViewStyle } from 'react-native';

import { useMyProfile } from '@/features/account/hooks';
import { formatDay, isFuture } from '@/features/moderation/format';
import { fr } from '@/i18n/fr';
import { colors, spacing } from '@/theme/theme';
import { GlassCard, PillButton, Text } from '@/ui';

/** Is my account suspended right now? */
export function useSuspendedUntil(): string | null {
  const until = useMyProfile().data?.suspended_until ?? null;
  return isFuture(until) ? until : null;
}

/** Shown wherever a suspended account would otherwise act: until when, what it means, and the way to the decision (and to contesting it). */
export function SuspensionBanner({ style }: { style?: ViewStyle }) {
  const router = useRouter();
  const until = useSuspendedUntil();
  if (!until) return null;
  return (
    <GlassCard color={colors.danger} style={style} testID="suspension-banner">
      <Text variant="h3" tone="onPrimary">
        {fr.decisions.suspendedTitle(formatDay(until))}
      </Text>
      <Text style={styles.body}>{fr.decisions.suspendedBody}</Text>
      <PillButton label={fr.decisions.seeDecision} variant="light" size="sm" onPress={() => router.push('/decisions')} style={styles.action} testID="suspension-see" />
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  body: { color: colors.textOnPrimary, marginTop: spacing.xs },
  action: { marginTop: spacing.md, alignSelf: 'flex-start' },
});
