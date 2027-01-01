import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { setNewPassword } from '@/features/auth/api';
import { useSession } from '@/features/auth/AuthProvider';
import { fr } from '@/i18n/fr';
import { authProblem, PASSWORD_MIN, passwordProblem } from '@/lib/credentials';
import { toUserMessage } from '@/lib/errors';
import { spacing } from '@/theme/theme';
import { EmptyState, PillButton, Screen, Text, TextField } from '@/ui';

/** After the « mot de passe oublié » link: the person is signed in by it, and chooses the password to use from now on. */
export default function NewPasswordScreen() {
  const router = useRouter();
  const { session, initializing } = useSession();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    const problem = passwordProblem(password);
    if (problem) {
      setError(problem === 'short' ? fr.auth.passwordHint(PASSWORD_MIN) : fr.auth.passwordSpaces);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await setNewPassword(password);
      router.replace('/');
    } catch (e) {
      const known = authProblem(e);
      setError(known === 'unknown' ? toUserMessage(e) : fr.auth.problems[known]);
      setBusy(false);
    }
  };

  // reached without the link (no session): nothing can be changed from here
  if (!initializing && !session) {
    return (
      <Screen>
        <View style={styles.form}>
          <EmptyState title={fr.auth.link.failedTitle} description={fr.auth.problems.link_expired} actionLabel={fr.auth.link.home} onAction={() => router.replace('/')} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.form} testID="auth-new-password">
        <Text variant="h1">{fr.auth.newPassword.title}</Text>
        <Text tone="secondary">{fr.auth.newPassword.body}</Text>
        <TextField
          label={fr.auth.password}
          value={password}
          onChangeText={(t) => {
            setPassword(t);
            setError(null);
          }}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={() => void save()}
          hint={fr.auth.passwordHint(PASSWORD_MIN)}
          error={error}
          testID="new-password-input"
        />
        <PillButton label={fr.auth.newPassword.save} variant="accent" size="lg" fullWidth loading={busy} onPress={() => void save()} testID="new-password-save" />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg, marginTop: spacing.xxl },
});
