import { useRouter } from 'expo-router';
import { BadgeCheck } from '@/ui/icons';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { type CityLite, openShop } from '@/features/account/api';
import { CityPicker } from '@/features/account/CityPicker';
import { OfferTypesField } from '@/features/account/OfferTypesField';
import { useCity, useGate, useInvalidateAccount } from '@/features/account/hooks';
import { fr } from '@/i18n/fr';
import type { PostType } from '@/lib/database.types';
import { toUserMessage } from '@/lib/errors';
import { useOnboardingStore } from '@/store/onboarding';
import { colors, spacing } from '@/theme/theme';
import { GlassCard, PillButton, Screen, ScreenHeader, Text, TextField, Wordmark } from '@/ui';

const FOUNDER_LIMIT = 500;

/**
 * 3d. « Ouvre ta boutique » : passe le compte en prestataire. Reached from sign-up, the profile, or the + button.
 * Two things to fill (name, activities; the city comes from the profile): the rest (photo, bio, delivery, payment, links) is
 * done later from the Boutique tab, whose completion bar says what is missing. The shop opens with pickup on.
 */
export default function OpenShopScreen() {
  const router = useRouter();
  const { state, profile } = useGate();
  const invalidate = useInvalidateAccount();
  const dismissShopPrompt = useOnboardingStore((s) => s.dismissShopPrompt);
  const profileCity = useCity(profile?.city_id).data;

  const [name, setName] = useState(profile?.display_name ?? '');
  // Defaults to the profile city until the seller picks another one.
  const [pickedCity, setCity] = useState<CityLite | null>(null);
  const city = pickedCity ?? profileCity ?? null;
  const [offerTypes, setOfferTypes] = useState<PostType[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fromSignUp = state === 'needsShop';
  const canSubmit = name.trim().length >= 2 && !!city && offerTypes.length > 0 && !submitting;

  const submit = async () => {
    if (!canSubmit || !city) return;
    setSubmitting(true);
    setError(null);
    try {
      await openShop({ name: name.trim(), cityId: city.id, offerTypes });
      dismissShopPrompt();
      await invalidate();
      router.replace('/(seller)/dashboard');
    } catch (e) {
      setError(toUserMessage(e));
      setSubmitting(false);
    }
  };

  const later = () => {
    dismissShopPrompt();
    router.replace('/(client)/feed');
  };

  return (
    <Screen
      footer={
        <>
          {error ? (
            <Text variant="caption" tone="danger" align="center" accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : offerTypes.length === 0 ? (
            <Text variant="caption" tone="secondary" align="center" testID="offer-missing">
              {fr.offer.needOne}
            </Text>
          ) : null}
          <PillButton label={fr.openShop.submit} variant="accent" size="lg" fullWidth loading={submitting} disabled={!canSubmit} onPress={submit} testID="shop-submit" />
          {fromSignUp ? <PillButton label={fr.common.later} variant="secondary" fullWidth onPress={later} testID="shop-later" /> : null}
        </>
      }
    >
      <ScreenHeader onBack={fromSignUp ? null : undefined} right={fromSignUp ? <Wordmark size={22} /> : undefined} />
      <Text variant="h1">{fr.openShop.title}</Text>
      <Text tone="secondary" style={styles.subtitle}>
        {fr.openShop.subtitle}
      </Text>

      <View style={styles.form}>
        <GlassCard padding={spacing.md}>
          <View style={styles.founder}>
            <BadgeCheck color={colors.accentText} size={22} />
            <Text variant="caption" style={styles.flex}>
              {fr.openShop.founderNote(FOUNDER_LIMIT)}
            </Text>
          </View>
        </GlassCard>
        <TextField
          label={fr.openShop.name}
          value={name}
          onChangeText={setName}
          placeholder={fr.openShop.namePlaceholder}
          maxLength={40}
          autoCapitalize="words"
          hint={profile ? fr.openShop.slug(profile.username) : undefined}
          testID="shop-name"
        />
        <OfferTypesField value={offerTypes} onChange={setOfferTypes} />
        <CityPicker label={fr.openShop.city} value={city} onChange={setCity} />
        <Text variant="caption" tone="secondary" testID="shop-later-note">
          {fr.openShop.laterNote}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  subtitle: { marginTop: spacing.xs },
  form: { gap: spacing.lg, marginTop: spacing.xl },
  founder: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
