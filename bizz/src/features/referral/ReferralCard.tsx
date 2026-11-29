import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useMyReferral } from '@/features/referral/hooks';
import { fr } from '@/i18n/fr';
import { colors, spacing, tints } from '@/theme/theme';
import { CutShape, PillButton, Text } from '@/ui';
import { Gift } from '@/ui/icons';

/** Seller "Boutique" tab: invitation to share the referral code, with what it earns. */
export function ReferralCard() {
  const router = useRouter();
  const referral = useMyReferral().data;
  if (!referral) return null;
  return (
    <View style={styles.root} testID="referral-card">
      <CutShape color={tints[4]} cut="lg" radius={8} />
      <View style={styles.head}>
        <Gift color={colors.text} size={22} strokeWidth={2.2} />
        <Text variant="h3" style={styles.flex}>
          {fr.referral.cardTitle}
        </Text>
        <Text variant="price" testID="referral-card-code">
          {referral.code}
        </Text>
      </View>
      <Text variant="caption">{fr.referral.cardBody(referral.bonus)}</Text>
      <PillButton label={fr.referral.open} size="sm" onPress={() => router.push('/referral')} style={styles.action} testID="referral-open" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { padding: spacing.lg, gap: spacing.xs },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  action: { marginTop: spacing.sm },
});
