import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { ActivityIndicator, Share, StyleSheet, View } from 'react-native';

import { cleanReferralCode } from '@/features/referral/api';
import { useApplyReferral, useMyReferral } from '@/features/referral/hooks';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';
import { colors, spacing, tintAt } from '@/theme/theme';
import { Appear, CutShape, Ember, GlassCard, PillButton, Screen, ScreenHeader, Text, TextField } from '@/ui';
import { Gift, Share2 } from '@/ui/icons';

function Count({ index, value, label }: { index: number; value: number; label: string }) {
  return (
    <View style={styles.count}>
      <CutShape color={tintAt(index)} cut="md" />
      <Text variant="h1">{value}</Text>
      <Text variant="label" numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

/** Parrainage : mon code à partager, ce qu'il a rapporté, et la saisie du code d'un autre vendeur tant que je n'ai pas publié. */
export default function ReferralScreen() {
  const query = useMyReferral();
  const apply = useApplyReferral();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const referral = query.data;

  const copy = async () => {
    if (!referral) return;
    await Clipboard.setStringAsync(referral.code);
    setCopied(true);
  };
  const share = () => {
    if (referral) void Share.share({ message: fr.referral.shareMessage(referral.code, referral.bonus) }).catch(() => {});
  };
  const submit = () => {
    setError(null);
    apply.mutate(code, { onSuccess: () => setCode(''), onError: (e) => setError(toUserMessage(e)) });
  };

  return (
    <Screen>
      <ScreenHeader title={fr.referral.title} />
      {!referral ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : (
        <>
          <Appear>
            <View style={styles.hero} testID="referral-hero">
              <CutShape color={colors.primary} cut="xl" radius={12} />
              <Ember corner={12} />
              <View style={styles.heroHead}>
                <Gift color={colors.accent} size={22} strokeWidth={2.2} />
                <Text variant="label" style={styles.onInkSoft}>
                  {fr.referral.yourCode}
                </Text>
              </View>
              <Text variant="display" tone="onPrimary" selectable testID="referral-code">
                {referral.code}
              </Text>
              <Text style={styles.onInk}>{fr.referral.how(referral.bonus)}</Text>
              <View style={styles.heroActions}>
                <PillButton label={fr.referral.share} variant="accent" icon={<Share2 color={colors.textOnAccent} size={16} strokeWidth={2.4} />} onPress={share} style={styles.flex} testID="referral-share" />
                <PillButton label={copied ? fr.referral.copied : fr.referral.copy} variant="light" onPress={() => void copy()} testID="referral-copy" />
              </View>
            </View>
            <View style={styles.counts}>
              <Count index={0} value={referral.invited} label={fr.referral.invited} />
              <Count index={2} value={referral.rewarded} label={fr.referral.rewarded} />
              <Count index={1} value={referral.credits_earned} label={fr.referral.earned} />
            </View>
          </Appear>

          <Appear index={1}>
            {referral.referrer ? (
              <GlassCard style={styles.block} testID="referral-referrer">
                <Text variant="bodyStrong">{fr.referral.applied(referral.referrer)}</Text>
                <Text variant="caption" tone="secondary">
                  {referral.referrer_rewarded ? fr.referral.appliedDone : fr.referral.appliedPending}
                </Text>
              </GlassCard>
            ) : referral.can_apply ? (
              <GlassCard style={styles.block} testID="referral-apply">
                <Text variant="h3">{fr.referral.haveCode}</Text>
                <Text variant="caption" tone="secondary" style={styles.hint}>
                  {fr.referral.haveCodeHint}
                </Text>
                <TextField
                  label={fr.referral.codeLabel}
                  value={code}
                  onChangeText={(t) => {
                    setCode(cleanReferralCode(t));
                    if (error) setError(null);
                  }}
                  placeholder={fr.referral.codePlaceholder}
                  error={error}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  testID="referral-input"
                />
                <PillButton label={fr.referral.apply} fullWidth loading={apply.isPending} disabled={code.length < 8} onPress={submit} style={styles.applyButton} testID="referral-submit" />
              </GlassCard>
            ) : null}
          </Appear>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: spacing.xxxl },
  flex: { flex: 1 },
  hero: { padding: spacing.xl, gap: spacing.sm },
  heroHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  onInk: { color: 'rgba(255, 255, 255, 0.86)' },
  onInkSoft: { color: 'rgba(255, 255, 255, 0.7)' },
  heroActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  counts: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  count: { flex: 1, minWidth: 0, padding: spacing.md, gap: 2 },
  block: { marginTop: spacing.lg },
  hint: { marginTop: 2, marginBottom: spacing.md },
  applyButton: { marginTop: spacing.md },
});
