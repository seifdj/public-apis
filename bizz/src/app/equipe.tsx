import { Redirect, useRouter } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useGate } from '@/features/account/hooks';
import { signOut } from '@/features/auth/api';
import { EmailForm } from '@/features/auth/EmailForm';
import { fr } from '@/i18n/fr';
import { colors, radius, spacing, washes } from '@/theme/theme';
import { GlassCard, PillButton, PressableScale, Screen, Text, Wordmark } from '@/ui';
import { ChevronRight, LayoutDashboard, ShieldCheck } from '@/ui/icons';

/** One way into a team space: what it is for, in one line. */
function Door({ icon, tint, title, hint, onPress, testID }: { icon: React.ReactNode; tint: string; title: string; hint: string; onPress: () => void; testID: string }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`${title}, ${hint}`} onPress={onPress} haptic="none" pressedScale={0.98} testID={testID}>
      <GlassCard>
        <View style={styles.door}>
          <View style={[styles.doorIcon, { backgroundColor: tint }]}>{icon}</View>
          <View style={styles.flex}>
            <Text variant="h3">{title}</Text>
            <Text variant="caption" tone="secondary">
              {hint}
            </Text>
          </View>
          <ChevronRight color={colors.muted} size={20} />
        </View>
      </GlassCard>
    </PressableScale>
  );
}

/**
 * The team's entrance (the home of the team site, and `/equipe` anywhere else). Signed out: the e-mail sign-in.
 * Signed in: the spaces this account may enter (administration, moderation), or a plain word when it has none.
 * This screen only shows doors: the server checks the rights again on every admin or moderation call.
 */
export default function TeamScreen() {
  const router = useRouter();
  const { state, profile } = useGate();

  if (state === 'needsProfile') return <Redirect href="/profile-setup" />;
  if (state === 'deleted') return <Redirect href="/account-deleted" />;

  const signedIn = state === 'client' || state === 'seller' || state === 'needsShop';
  const admin = signedIn && !!profile?.is_admin;
  const moderator = signedIn && !!profile && (profile.is_moderator || profile.is_admin);

  return (
    <Screen style={styles.screen}>
      <View style={styles.column}>
        <Wordmark size={28} />
        <Text variant="h1" style={styles.title}>
          {fr.team.title}
        </Text>
        <Text tone="secondary">{signedIn ? fr.team.signedIn(profile?.username ?? '') : fr.team.intro}</Text>

        {state === 'loading' ? (
          <ActivityIndicator color={colors.primary} style={styles.block} />
        ) : !signedIn ? (
          <View style={styles.block} testID="team-signin">
            <EmailForm />
            <Text variant="caption" tone="secondary" align="center" style={styles.note}>
              {fr.team.appNote}
            </Text>
          </View>
        ) : (
          <View style={styles.block} testID="team-doors">
            {admin ? (
              <Door
                icon={<LayoutDashboard color={colors.text} size={22} />}
                tint={washes.peach}
                title={fr.team.admin.title}
                hint={fr.team.admin.hint}
                onPress={() => router.push('/(admin)/overview')}
                testID="team-admin"
              />
            ) : null}
            {moderator ? (
              <Door
                icon={<ShieldCheck color={colors.text} size={22} />}
                tint={washes.lilac}
                title={fr.team.moderation.title}
                hint={fr.team.moderation.hint}
                onPress={() => router.push('/(moderation)/queue')}
                testID="team-moderation"
              />
            ) : null}
            {!moderator ? (
              <GlassCard testID="team-none">
                <View style={styles.none}>
                  <Text variant="bodyStrong">{fr.team.none.title}</Text>
                  <Text variant="caption" tone="secondary">
                    {fr.team.none.body}
                  </Text>
                </View>
              </GlassCard>
            ) : null}
            <PillButton label={fr.auth.signOut} variant="ghost" onPress={() => void signOut()} style={styles.signOut} testID="team-signout" />
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { alignItems: 'center' },
  // a sign-in form reads badly when it is as wide as a list: it keeps the width of a phone
  column: { width: '100%', maxWidth: 440, paddingTop: spacing.xxl },
  title: { marginTop: spacing.xl, marginBottom: spacing.xs },
  block: { marginTop: spacing.xxl, gap: spacing.md },
  note: { marginTop: spacing.lg },
  door: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  doorIcon: { width: 48, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  none: { gap: spacing.xs },
  signOut: { alignSelf: 'center', marginTop: spacing.md },
});
