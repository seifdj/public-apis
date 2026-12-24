import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { AtSign, Sparkles, Truck } from '@/ui/icons';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AvatarPicker } from '@/features/account/AvatarPicker';
import { type CityLite, isShopSlugAvailable, renameShop, uploadAvatar } from '@/features/account/api';
import { CityPicker } from '@/features/account/CityPicker';
import { OfferTypesField } from '@/features/account/OfferTypesField';
import { SpecialtiesField } from '@/features/account/ShopIdentityFields';
import { useCity, useInvalidateAccount, useMyShop } from '@/features/account/hooks';
import { useUserId } from '@/features/auth/AuthProvider';
import type { ShopLinkRow } from '@/features/links/api';
import { useSetShopLink, useShopLink } from '@/features/links/hooks';
import { linkFieldError, ShopLinkField } from '@/features/links/ShopLinkField';
import { updateShop } from '@/features/posts/api';
import { fr } from '@/i18n/fr';
import { handoverVoice } from '@/lib/delivery';
import type { Shop } from '@/lib/database.types';
import { toUserMessage } from '@/lib/errors';
import { formatDay, parisDateIn } from '@/lib/hours';
import { cleanOfferTypes } from '@/lib/offer';
import { normalizeLink } from '@/lib/shopLink';
import { formatFrenchMobileInput } from '@/lib/phone';
import { useDebounced } from '@/lib/useDebounced';
import { isValidUsernameFormat, sanitizeUsernameInput } from '@/lib/username';
import { colors, spacing } from '@/theme/theme';
import { GlassCard, ListRow, PillButton, Screen, ScreenHeader, Text, TextField } from '@/ui';

function ShopEditForm({ shop, shopCity, savedLink }: { shop: Shop; shopCity: CityLite | null; savedLink: ShopLinkRow | null }) {
  const router = useRouter();
  const userId = useUserId();
  const invalidate = useInvalidateAccount();
  const [name, setName] = useState(shop.name);
  const [bio, setBio] = useState(shop.bio ?? '');
  const [city, setCity] = useState<CityLite | null>(shopCity);
  const [avatarUri, setAvatarUri] = useState<string | null>(shop.avatar_url);
  const [instagram, setInstagram] = useState(shop.instagram ?? '');
  const [snapchat, setSnapchat] = useState(shop.snapchat ?? '');
  const [tiktok, setTiktok] = useState(shop.tiktok ?? '');
  const [whatsapp, setWhatsapp] = useState(shop.whatsapp ? formatFrenchMobileInput(shop.whatsapp) : '');
  const [site, setSite] = useState(savedLink?.url ?? '');
  const setLink = useSetShopLink(shop.id);
  const [offerTypes, setOfferTypes] = useState(() => cleanOfferTypes(shop.offer_types));
  // the identifier (@…): changed at most once every 30 days, checked while it is typed
  const [slug, setSlug] = useState(shop.slug);
  const slugChanged = slug !== shop.slug;
  const slugFormatOk = isValidUsernameFormat(slug);
  const slugCandidate = useDebounced(slug, 350);
  const slugCheck = useQuery({
    queryKey: ['shop-slug-available', slugCandidate],
    queryFn: () => isShopSlugAvailable(slugCandidate),
    enabled: slugCandidate !== shop.slug && isValidUsernameFormat(slugCandidate),
    staleTime: 30_000,
  });
  const slugSettled = slugCandidate === slug && !slugCheck.isFetching;
  const slugFree = slugChanged && slugFormatOk && slugSettled && slugCheck.data === true;
  const slugTaken = slugChanged && slugFormatOk && slugSettled && slugCheck.data === false;
  // counted once, when the form opens
  const [lockedDays] = useState(() => (shop.slug_changed_at ? 30 - Math.floor((Date.now() - new Date(shop.slug_changed_at).getTime()) / 86_400_000) : 0));
  const slugLocked = lockedDays > 0;
  const [specialties, setSpecialties] = useState<number[]>(shop.specialties ?? []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handle = (set: (v: string) => void) => (t: string) => set(t.replace(/\s/g, '').replace(/^@+/, '').slice(0, 30));
  const canSave = name.trim().length >= 2 && !!city && offerTypes.length > 0 && linkFieldError(site) === null && (!slugChanged || slugFree) && !saving;

  const save = async () => {
    if (!canSave || !city || !userId) return;
    setSaving(true);
    setError(null);
    try {
      const isLocalFile = !!avatarUri && !/^https?:/.test(avatarUri);
      const avatarUrl = isLocalFile ? await uploadAvatar(userId, avatarUri) : undefined;
      await updateShop(shop.id, {
        name: name.trim(),
        bio: bio.trim() || null,
        city_id: city.id,
        ...(avatarUrl ? { avatar_url: avatarUrl } : {}),
        instagram: instagram || null,
        snapchat: snapchat || null,
        tiktok: tiktok || null,
        whatsapp: whatsapp.replace(/[^\d+]/g, '') || null,
        offer_types: offerTypes,
        specialties,
      });
      // the link goes through the server, which checks it before showing it
      if (slugChanged) await renameShop(slug);
      const typed = normalizeLink(site);
      const next = 'url' in typed ? typed.url : null;
      if (next !== (savedLink?.url ?? null)) await setLink.mutateAsync(next);
      await invalidate();
      router.back();
    } catch (e) {
      setError(toUserMessage(e));
      setSaving(false);
    }
  };

  return (
    <View style={styles.form}>
      <AvatarPicker name={name} uri={avatarUri} onPicked={setAvatarUri} />
      <TextField label={fr.openShop.name} value={name} onChangeText={setName} maxLength={40} autoCapitalize="words" testID="shop-name" />
      <TextField
        label={fr.openShop.slugField}
        value={slug}
        onChangeText={(t) => setSlug(sanitizeUsernameInput(t))}
        editable={!slugLocked}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={24}
        left={<AtSign color={colors.muted} size={18} />}
        hint={slugLocked ? fr.openShop.slugLocked(formatDay(parisDateIn(lockedDays))) : slugChanged && slugFormatOk && !slugSettled ? fr.openShop.slugChecking : fr.openShop.slugHint}
        success={slugFree ? fr.openShop.slugFree : null}
        error={slugChanged && !slugFormatOk ? fr.openShop.slugFormat : slugTaken ? fr.openShop.slugTaken : null}
        testID="shop-slug"
      />
      <TextField label={fr.openShop.bio} optional={fr.common.optional} value={bio} onChangeText={setBio} placeholder={fr.openShop.bioPlaceholder} maxLength={300} multiline testID="shop-bio" />
      <OfferTypesField value={offerTypes} onChange={setOfferTypes} error />
      <SpecialtiesField value={specialties} onChange={setSpecialties} types={offerTypes} />
      <CityPicker label={fr.openShop.city} value={city} onChange={setCity} />
      <Text variant="h3" style={styles.links}>
        {fr.openShop.links}
      </Text>
      <TextField
        label={fr.openShop.instagram}
        optional={fr.common.optional}
        value={instagram}
        onChangeText={handle(setInstagram)}
        placeholder={fr.openShop.handlePlaceholder}
        autoCapitalize="none"
        autoCorrect={false}
        left={<AtSign color={colors.muted} size={18} />}
      />
      <TextField
        label={fr.openShop.snapchat}
        optional={fr.common.optional}
        value={snapchat}
        onChangeText={handle(setSnapchat)}
        placeholder={fr.openShop.handlePlaceholder}
        autoCapitalize="none"
        autoCorrect={false}
        left={<AtSign color={colors.muted} size={18} />}
      />
      <TextField
        label={fr.openShop.tiktok}
        optional={fr.common.optional}
        value={tiktok}
        onChangeText={handle(setTiktok)}
        placeholder={fr.openShop.handlePlaceholder}
        autoCapitalize="none"
        autoCorrect={false}
        left={<AtSign color={colors.muted} size={18} />}
      />
      <TextField
        label={fr.openShop.whatsapp}
        optional={fr.common.optional}
        value={whatsapp}
        onChangeText={(t) => setWhatsapp(formatFrenchMobileInput(t))}
        placeholder={fr.openShop.whatsappPlaceholder}
        keyboardType="phone-pad"
      />
      <ShopLinkField value={site} onChange={setSite} saved={savedLink} />
      <GlassCard padding={spacing.md}>
        <ListRow
          first
          icon={<Truck color={colors.primary} size={20} />}
          label={handoverVoice(shop.offer_types) === 'service' ? fr.shop.deliveryService.title : fr.shop.deliveryTitle}
          hint={handoverVoice(shop.offer_types) === 'service' ? fr.shop.deliveryService.hint : fr.shop.deliveryHint}
          onPress={() => router.push('/shop-delivery')}
          testID="shop-delivery-entry"
        />
        <ListRow icon={<Sparkles color={colors.primary} size={20} />} label={fr.studio.entry} hint={fr.studio.entryHint} onPress={() => router.push('/shop-studio')} testID="shop-studio-entry" />
      </GlassCard>
      {error ? (
        <Text variant="caption" tone="danger" align="center">
          {error}
        </Text>
      ) : null}
      <PillButton label={fr.common.save} variant="accent" size="lg" fullWidth loading={saving} disabled={!canSave} onPress={save} testID="shop-save" />
    </View>
  );
}

/** Infos et réseaux : nom, photo, bio, ce que la boutique propose, ville, réseaux et site. La remise et le paiement ont leur écran (« Remise et paiement »), la page se personnalise dans le studio. */
export default function ShopEditScreen() {
  const shop = useMyShop();
  const city = useCity(shop.data?.city_id);
  const link = useShopLink(shop.data?.id);
  const ready = !shop.isPending && (!shop.data || (!city.isPending && !link.isPending));
  return (
    <Screen>
      <ScreenHeader title={fr.shop.editTitle} />
      {ready && shop.data ? <ShopEditForm shop={shop.data} shopCity={city.data ?? null} savedLink={link.data ?? null} /> : <ActivityIndicator color={colors.primary} style={styles.loader} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: spacing.xxxl },
  form: { gap: spacing.lg },
  links: { marginTop: spacing.sm },
});
