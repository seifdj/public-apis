import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { EmailForm } from '@/features/auth/EmailForm';
import { PhoneStep } from '@/features/auth/PhoneStep';
import { SocialButtons } from '@/features/auth/SocialButtons';
import { fr } from '@/i18n/fr';
import { formatE164ForDisplay } from '@/lib/phone';
import { useOnboardingStore } from '@/store/onboarding';
import { colors, fonts, spacing } from '@/theme/theme';
import { Screen, ScreenHeader, Text, Wordmark } from '@/ui';

/**
 * 3a. Inscription / connexion : une adresse e-mail et un mot de passe, puis Apple ou Google en dessous. Without
 * SMS (see 0052), the phone number form is only for the team (test numbers, their own accounts): a long press on
 * the logo shows it.
 */
export default function PhoneScreen() {
  const router = useRouter();
  const pendingPhone = useOnboardingStore((s) => s.pendingPhone);
  const setPendingPhone = useOnboardingStore((s) => s.setPendingPhone);
  const [phoneForm, setPhoneForm] = useState(pendingPhone !== null);

  return (
    <Screen>
      <ScreenHeader
        right={
          <Pressable onLongPress={() => setPhoneForm((v) => !v)} delayLongPress={800} accessible={false} testID="auth-team-access">
            <Wordmark size={22} />
          </Pressable>
        }
      />
      <View style={styles.intro}>
        <Text variant="h1">{fr.auth.welcomeTitle}</Text>
        <Text tone="secondary">{fr.auth.welcomeSubtitle}</Text>
      </View>
      <EmailForm />
      <SocialButtons />
      {phoneForm ? (
        <View style={styles.phone}>
          <PhoneStep
            flow="signin"
            initialPhone={pendingPhone ? formatE164ForDisplay(pendingPhone) : ''}
            onCodeSent={(phone) => {
              setPendingPhone(phone);
              router.push('/(onboarding)/otp');
            }}
          />
        </View>
      ) : null}
      <Text variant="caption" tone="secondary" align="center" style={styles.legal}>
        {fr.auth.legalPrefix}
        <Link href="/legal/terms" style={styles.link}>
          {fr.auth.terms}
        </Link>
        {fr.auth.legalAnd}
        <Link href="/legal/privacy" style={styles.link}>
          {fr.auth.privacy}
        </Link>
        .
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: spacing.sm },
  phone: { marginTop: spacing.xxxl },
  legal: { marginTop: spacing.xl },
  link: { color: colors.primary, fontFamily: fonts.bodySemibold, textDecorationLine: 'underline' },
});
