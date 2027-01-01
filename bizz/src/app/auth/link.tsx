import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { completeEmailLink } from '@/features/auth/api';
import { fr } from '@/i18n/fr';
import { authProblem } from '@/lib/credentials';
import { toUserMessage } from '@/lib/errors';
import { colors, spacing } from '@/theme/theme';
import { EmptyState, Screen, Text } from '@/ui';

/**
 * Where the links of our e-mails land (« confirme ton adresse », « nouveau mot de passe »). The link carries a
 * `code`: it is exchanged for a session, then the person goes on to the app, or to the screen where a new password
 * is chosen. A link that is too old, already used, or opened on another phone says so and offers the way back.
 */
export default function AuthLinkScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ code?: string; error_code?: string; error_description?: string }>();
  const [failure, setFailure] = useState<string | null>(null);
  const code = typeof params.code === 'string' && params.code.length > 0 ? params.code : null;
  // a link without its code (refused by the server, or cut by the mail app) can only be asked again
  const error = code === null ? fr.auth.problems.link_expired : failure;
  // a code works once: the exchange must not run twice
  const started = useRef(false);

  useEffect(() => {
    if (code === null || started.current) return;
    started.current = true;
    completeEmailLink(code)
      .then((kind) => router.replace(kind === 'recovery' ? '/auth/new-password' : '/'))
      .catch((e: unknown) => setFailure(authProblem(e) === 'unknown' ? toUserMessage(e) : fr.auth.problems[authProblem(e) as keyof typeof fr.auth.problems]));
  }, [code, router]);

  return (
    <Screen>
      {error ? (
        <View style={styles.center} testID="auth-link-failed">
          <EmptyState title={fr.auth.link.failedTitle} description={error} actionLabel={fr.auth.link.home} onAction={() => router.replace('/')} />
        </View>
      ) : (
        <View style={styles.center} testID="auth-link-working">
          <ActivityIndicator color={colors.primary} />
          <Text tone="secondary">{fr.auth.link.working}</Text>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, marginTop: spacing.xxxl },
});
