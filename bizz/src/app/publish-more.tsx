import { Check, Sparkles } from '@/ui/icons';
import { StyleSheet, View } from 'react-native';

import { useAllowance } from '@/features/posts/hooks';
import { resetCountdown } from '@/features/posts/QuotaCard';
import { fr } from '@/i18n/fr';
import { colors, spacing } from '@/theme/theme';
import { EmptyState, GlassCard, Screen, ScreenHeader, Text } from '@/ui';

/** 10. Publier plus : packs, Bizz+ and boosts arrive with step 9 (in-app purchases). */
export default function PublishMoreScreen() {
  const allowance = useAllowance().data;
  return (
    <Screen>
      <ScreenHeader />
      <Text variant="h1">{fr.quota.publishMoreTitle}</Text>
      <GlassCard style={styles.card}>
        <EmptyState icon={<Sparkles color={colors.primary} size={28} />} title={fr.common.soon} description={fr.quota.publishMoreBody} />
      </GlassCard>
      <GlassCard style={styles.card} testID="plus-perks">
        <Text variant="h3">{fr.studio.perksTitle}</Text>
        {fr.studio.perks.map((line) => (
          <View key={line} style={styles.perk}>
            <Check color={colors.primary} size={16} strokeWidth={2.6} />
            <Text style={styles.flex}>{line}</Text>
          </View>
        ))}
        <Text variant="caption" tone="secondary" style={styles.soon}>
          {fr.studio.perksSoon}
        </Text>
      </GlassCard>
      {allowance && !allowance.canPost ? (
        <Text tone="secondary" align="center" style={styles.card}>
          {resetCountdown(allowance.nextReset)}
        </Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: spacing.lg },
  flex: { flex: 1 },
  perk: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  soon: { marginTop: spacing.md },
});
