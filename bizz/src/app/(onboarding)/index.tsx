import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';

import { fr } from '@/i18n/fr';
import { colors, radius, shadows, sizes, spacing } from '@/theme/theme';
import { CutShape, PillButton, Screen, StatusBadge, Text, Wordmark } from '@/ui';
import { ArrowRight, BizzMark, Heart } from '@/ui/icons';
import { useOnboardingStore } from '@/store/onboarding';

/** 1. Accueil : cartes produit flottantes, « Ton bizz, ta vitrine. », « C'est parti ». */
export default function WelcomeScreen() {
  const router = useRouter();
  const setIntent = useOnboardingStore((s) => s.setIntent);
  // the orange card shrinks on short phones so the pitch stays above the button
  const { height } = useWindowDimensions();
  const heroHeight = Math.max(190, Math.min(330, height - 450));
  const short = heroHeight < 300;

  return (
    <Screen
      footer={
        <>
          <PillButton
            label={fr.welcome.cta}
            variant="accent"
            size="lg"
            fullWidth
            iconRight={<ArrowRight color={colors.textOnAccent} size={20} strokeWidth={2.6} />}
            onPress={() => router.push('/(onboarding)/role')}
            testID="welcome-cta"
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setIntent(null);
              router.push('/(onboarding)/phone');
            }}
            style={styles.link}
            testID="welcome-login"
          >
            <Text variant="button" style={styles.underline}>
              {fr.welcome.haveAccount}
            </Text>
          </Pressable>
        </>
      }
    >
      <Wordmark />

      <View style={[styles.hero, { height: heroHeight }, short ? styles.heroShort : null]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <CutShape color={colors.accent} cut="xl" radius={radius.md} />
        <Animated.View entering={ZoomIn.springify().damping(11)}>
          <BizzMark size={Math.round(heroHeight * 0.53)} color={colors.text} />
        </Animated.View>
        <View style={[styles.float, styles.floatSold]}>
          <StatusBadge kind="available" label={fr.welcome.cardSold} solid />
        </View>
        <Animated.View entering={FadeInDown.delay(250).duration(350)} style={[styles.float, styles.floatPrice, styles.tag]}>
          <CutShape color={colors.highlight} cut={999} />
          <Text variant="price">35 €</Text>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(400).duration(350)} style={[styles.float, styles.floatLike, styles.tag]}>
          <CutShape color={colors.surface} cut={999} />
          <Heart color={colors.accent} size={16} fill={colors.accent} />
          <Text variant="label">248</Text>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(550).duration(350)} style={[styles.float, styles.floatAsk, styles.tag]}>
          <CutShape color={colors.primary} cut={999} />
          <Text variant="button" tone="onPrimary">
            {fr.welcome.cardAsk}
          </Text>
        </Animated.View>
      </View>

      <Text variant="display">{fr.welcome.titleLine1}</Text>
      <Text variant="display" tone="accent">
        {fr.welcome.titleLine2}
      </Text>
      <Text variant="bodyLg" tone="secondary" style={styles.body}>
        {fr.welcome.body}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { marginVertical: spacing.xl, alignItems: 'center', justifyContent: 'center' },
  heroShort: { marginVertical: spacing.md },
  float: { position: 'absolute' },
  // floating pills over the orange card, each with its own soft shadow
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: spacing.lg, paddingRight: spacing.lg, minHeight: 40, borderRadius: 999, ...shadows.button },
  floatSold: { top: 16, left: 16 },
  // no rotation: a rotated cut shape shows hairlines between its pieces
  floatPrice: { left: 18, bottom: 56 },
  floatLike: { right: 40, top: 56 },
  floatAsk: { right: 16, bottom: 18 },
  body: { marginTop: spacing.md },
  underline: { textDecorationLine: 'underline' },
  link: { minHeight: sizes.touchMin, alignItems: 'center', justifyContent: 'center' },
});
