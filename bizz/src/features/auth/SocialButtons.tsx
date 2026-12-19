import { useQuery } from '@tanstack/react-query';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { fetchSocialProviders, isAppleSignInAvailable, signInWithApple, signInWithGoogle } from '@/features/auth/api';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';
import { colors, radius, spacing } from '@/theme/theme';
import { PillButton, Text } from '@/ui';

/**
 * Apple (iOS only, native button required by Apple) + Google, each only when the server accepts it.
 * Under the phone form (`main` false): an "ou" divider first, and nothing at all while neither is
 * switched on. As the main way in (`main`): no divider, a loader while asking the server, and a short
 * message when no button can be shown.
 */
export function SocialButtons({ main = false }: { main?: boolean }) {
  const providersQuery = useQuery({ queryKey: ['auth', 'social-providers'], queryFn: fetchSocialProviders, staleTime: 60 * 60 * 1000 });
  const providers = providersQuery.data;
  const providersError = providersQuery.isError;
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [busy, setBusy] = useState<'apple' | 'google' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS === 'ios') void isAppleSignInAvailable().then(setAppleAvailable);
  }, []);

  const run = async (provider: 'apple' | 'google') => {
    setError(null);
    setBusy(provider);
    try {
      await (provider === 'apple' ? signInWithApple() : signInWithGoogle());
    } catch (e) {
      setError(e instanceof Error && e.message === 'notConfigured' ? fr.errors.notConfigured : toUserMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const showApple = appleAvailable && providers?.apple === true;
  const showGoogle = providers?.google === true;
  if (!showApple && !showGoogle) {
    if (!main) return null;
    return (
      <View style={[styles.root, styles.mainRoot]}>
        {providers === undefined && !providersError ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <Text tone="secondary" align="center" testID="auth-unavailable">
            {fr.auth.socialUnavailable}
          </Text>
        )}
      </View>
    );
  }

  return (
    <View style={[styles.root, main && styles.mainRoot]}>
      {main ? null : (
        <View style={styles.divider}>
          <View style={styles.line} />
          <Text variant="caption" tone="secondary">
            {fr.auth.or}
          </Text>
          <View style={styles.line} />
        </View>
      )}
      {showApple ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={radius.pill}
          style={styles.apple}
          onPress={() => run('apple')}
        />
      ) : null}
      {showGoogle ? (
        <PillButton
          label={fr.auth.google}
          variant={main ? (showApple ? 'secondary' : 'primary') : 'ghost'}
          size="lg"
          fullWidth
          loading={busy === 'google'}
          disabled={busy !== null}
          onPress={() => run('google')}
          testID="auth-google"
        />
      ) : null}
      {error ? (
        <Text variant="caption" tone="danger" align="center" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md, marginTop: spacing.xl },
  mainRoot: { marginTop: spacing.xxl },
  divider: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  line: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  apple: { height: 54, alignSelf: 'stretch' },
});
