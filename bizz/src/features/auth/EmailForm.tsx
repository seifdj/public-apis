import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { requestPasswordReset, resendConfirmation, signInWithEmail, signUpWithEmail } from '@/features/auth/api';
import { fr } from '@/i18n/fr';
import { authProblem, cleanEmail, isValidEmail, PASSWORD_MIN, passwordProblem } from '@/lib/credentials';
import { toUserMessage } from '@/lib/errors';
import { colors, spacing } from '@/theme/theme';
import { PillButton, Segmented, Text, TextField } from '@/ui';
import { BadgeCheck } from '@/ui/icons';
import { useOnboardingStore } from '@/store/onboarding';

type Mode = 'signin' | 'signup';
/** The form itself, « vérifie ta boîte mail » after a sign-up, « mot de passe oublié », and its « regarde tes e-mails ». */
type View_ = 'form' | 'confirm' | 'reset' | 'resetSent';

const MODES = [
  { value: 'signin' as const, label: fr.auth.modes.signin, testID: 'auth-mode-signin' },
  { value: 'signup' as const, label: fr.auth.modes.signup, testID: 'auth-mode-signup' },
];
const RESEND_AFTER_S = 60;

/** What the server answered, in French: the answers the form knows, else the app's general wording. */
function explain(error: unknown): string {
  if (error instanceof Error && error.message === 'notConfigured') return fr.errors.notConfigured;
  const problem = authProblem(error);
  return problem === 'unknown' ? toUserMessage(error) : fr.auth.problems[problem];
}

/**
 * The classic way in: an e-mail address and a password. One form for « Connexion » and « Créer un compte »;
 * after a sign-up the address must be confirmed from the e-mail we send; a forgotten password is chosen again
 * from a link sent the same way. Signing in itself is noticed by the app (the session changes): nothing to do here.
 */
export function EmailForm() {
  // someone who just chose « Je cherche » or « Je propose » is new: the form opens on « Créer un compte ».
  // « J'ai déjà un compte » sets no intent: it opens on « Connexion ».
  const isNew = useOnboardingStore((st) => st.intent !== null);
  const [mode, setMode] = useState<Mode>(isNew ? 'signup' : 'signin');
  const [view, setView] = useState<View_>('form');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [notice, setNotice] = useState<string | null>(null);
  // seconds before « Renvoyer l'e-mail » can be pressed again
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const reset = () => {
    setError(null);
    setNotice(null);
    setFieldErrors({});
  };
  const go = (next: View_) => {
    reset();
    setView(next);
  };

  const checkEmail = (): boolean => {
    if (isValidEmail(email)) return true;
    setFieldErrors({ email: fr.auth.emailInvalid });
    return false;
  };

  /** `notOpen`: what to say when the server cannot send its e-mail, where the general wording (about sign-up) would be wrong. */
  const run = async (work: () => Promise<void>, notOpen?: string) => {
    reset();
    setBusy(true);
    try {
      await work();
    } catch (e) {
      // an address not confirmed yet is not an error to read: it is the « vérifie ta boîte mail » step
      if (authProblem(e) === 'email_not_confirmed') setView('confirm');
      setError(notOpen && authProblem(e) === 'email_not_open' ? notOpen : explain(e));
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    if (!checkEmail()) return;
    if (mode === 'signup') {
      const problem = passwordProblem(password);
      if (problem) {
        setFieldErrors({ password: problem === 'short' ? fr.auth.passwordHint(PASSWORD_MIN) : fr.auth.passwordSpaces });
        return;
      }
      void run(async () => {
        const result = await signUpWithEmail(email, password);
        if (result === 'confirm') {
          setWait(RESEND_AFTER_S);
          setView('confirm');
        } else if (result === 'exists') {
          setMode('signin');
          setError(fr.auth.problems.email_exists);
        }
      });
      return;
    }
    if (password.length === 0) {
      setFieldErrors({ password: fr.auth.passwordMissing });
      return;
    }
    void run(() => signInWithEmail(email, password));
  };

  if (view === 'confirm') {
    return (
      <View style={styles.root} testID="auth-confirm">
        <View style={styles.badge}>
          <BadgeCheck color={colors.text} size={26} />
        </View>
        <Text variant="h2">{fr.auth.confirm.title}</Text>
        <Text tone="secondary">{fr.auth.confirm.body(cleanEmail(email))}</Text>
        <Text variant="caption" tone="secondary">
          {fr.auth.confirm.spam}
        </Text>
        <Message error={error} notice={notice} />
        <PillButton label={fr.auth.confirm.done} variant="accent" size="lg" fullWidth loading={busy} onPress={() => void run(() => signInWithEmail(email, password))} testID="auth-confirm-done" />
        <PillButton
          label={wait > 0 ? fr.auth.confirm.resendIn(wait) : fr.auth.confirm.resend}
          variant="secondary"
          fullWidth
          disabled={busy || wait > 0}
          onPress={() =>
            void run(async () => {
              await resendConfirmation(email);
              setWait(RESEND_AFTER_S);
              setNotice(fr.auth.confirm.resent);
            })
          }
          testID="auth-confirm-resend"
        />
        <PillButton label={fr.auth.confirm.change} variant="ghost" fullWidth disabled={busy} onPress={() => go('form')} testID="auth-confirm-change" />
      </View>
    );
  }

  if (view === 'resetSent') {
    return (
      <View style={styles.root} testID="auth-reset-sent">
        <Text variant="h2">{fr.auth.reset.sentTitle}</Text>
        <Text tone="secondary">{fr.auth.reset.sent(cleanEmail(email))}</Text>
        <Text variant="caption" tone="secondary">
          {fr.auth.confirm.spam}
        </Text>
        <PillButton label={fr.auth.reset.back} variant="secondary" fullWidth onPress={() => go('form')} testID="auth-reset-back" />
      </View>
    );
  }

  if (view === 'reset') {
    return (
      <View style={styles.root} testID="auth-reset">
        <Text variant="h2">{fr.auth.reset.title}</Text>
        <Text tone="secondary">{fr.auth.reset.body}</Text>
        <EmailField value={email} onChange={setEmail} error={fieldErrors.email} onSubmit={() => undefined} />
        <Message error={error} notice={null} />
        <PillButton
          label={fr.auth.reset.send}
          variant="accent"
          size="lg"
          fullWidth
          loading={busy}
          onPress={() => {
            if (!checkEmail()) return;
            void run(async () => {
              await requestPasswordReset(email);
              setView('resetSent');
            }, fr.auth.reset.notOpen);
          }}
          testID="auth-reset-send"
        />
        <PillButton label={fr.auth.reset.back} variant="ghost" fullWidth disabled={busy} onPress={() => go('form')} testID="auth-reset-back" />
      </View>
    );
  }

  return (
    <View style={styles.root} testID="auth-email">
      <Segmented
        label={fr.auth.modeLabel}
        options={MODES}
        value={mode}
        onChange={(next) => {
          reset();
          setMode(next);
        }}
        testID="auth-mode"
      />
      <EmailField value={email} onChange={setEmail} error={fieldErrors.email} onSubmit={submit} />
      <TextField
        label={fr.auth.password}
        value={password}
        onChangeText={(t) => {
          setPassword(t);
          if (fieldErrors.password) setFieldErrors({});
        }}
        secureTextEntry={!shown}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
        textContentType={mode === 'signup' ? 'newPassword' : 'password'}
        returnKeyType="go"
        onSubmitEditing={submit}
        hint={mode === 'signup' ? fr.auth.passwordHint(PASSWORD_MIN) : undefined}
        error={fieldErrors.password}
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${shown ? fr.auth.hidePassword : fr.auth.showPassword} ${fr.auth.password.toLowerCase()}`}
            onPress={() => setShown((v) => !v)}
            hitSlop={10}
            testID="auth-password-show"
          >
            <Text variant="label" tone="secondary">
              {shown ? fr.auth.hidePassword : fr.auth.showPassword}
            </Text>
          </Pressable>
        }
        testID="auth-password"
      />
      <Message error={error} notice={null} />
      <PillButton label={mode === 'signup' ? fr.auth.signUp : fr.auth.signIn} variant="accent" size="lg" fullWidth loading={busy} onPress={submit} testID="auth-submit" />
      {mode === 'signin' ? (
        <Pressable accessibilityRole="button" onPress={() => go('reset')} hitSlop={10} style={styles.forgot} testID="auth-forgot">
          <Text variant="label" style={styles.link}>
            {fr.auth.forgot}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function EmailField({ value, onChange, error, onSubmit }: { value: string; onChange: (text: string) => void; error?: string; onSubmit: () => void }) {
  return (
    <TextField
      label={fr.auth.email}
      value={value}
      onChangeText={onChange}
      placeholder={fr.auth.emailPlaceholder}
      keyboardType="email-address"
      inputMode="email"
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete="email"
      textContentType="username"
      returnKeyType="next"
      onSubmitEditing={onSubmit}
      error={error}
      testID="auth-email-input"
    />
  );
}

function Message({ error, notice }: { error: string | null; notice: string | null }) {
  if (!error && !notice) return null;
  return (
    <Text variant="caption" tone={error ? 'danger' : 'secondary'} align="center" accessibilityLiveRegion="polite" testID={error ? 'auth-error' : 'auth-notice'}>
      {error ?? notice}
    </Text>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md, marginTop: spacing.xl },
  badge: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.highlight, alignItems: 'center', justifyContent: 'center' },
  forgot: { alignSelf: 'center', minHeight: 32, justifyContent: 'center' },
  link: { textDecorationLine: 'underline', color: colors.text },
});
