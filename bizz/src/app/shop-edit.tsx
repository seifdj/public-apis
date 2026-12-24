import { useRouter } from 'expo-router';
import { AtSign, Sparkles, Truck } from '@/ui/icons';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AvatarPicker } from '@/features/account/AvatarPicker';
import { type CityLite, uploadAvatar } from '@/features/account/api';
import { CityPicker } from '@/features/account/CityPicker';
import { OfferTypesField } from '@/features/account/OfferTypesField';
import { ShopKindsField, SpecialtiesField } from '@/features/account/ShopIdentityFields';
import { useCity, useInvalidateAccount, useMyShop } from '@/features/account/hooks';
import { useUserId } from '@/features/auth/AuthProvider';
import type { ShopLinkRow } from '@/features/links/api';
import { useSetShopLink, useShopLink } from '@/features/links/hooks';
import { linkFieldError, ShopLinkField } from '@/features/links/ShopLinkField';
import { updateShop } from '@/features/posts/api';
import { fr } from '@/i18n/fr';
import type { Shop } from '@/lib/database.types';
import { toUserMessage } from '@/lib/errors';
import { cleanOfferTypes } from '@/lib/offer';
import { cleanKinds } from '@/lib/shopKinds';
import { normalizeLink } from '@/lib/shopLink';
import { formatFrenchMobileInput } from '@/lib/phone';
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
  const [specialties, setSpecialties] = useState<number[]>(shop.specialties ?? []);
  const [kinds, setKinds] = useState(() => cleanKinds(shop.kinds));
  const [address, setAddress] = useState(shop.address ?? '');
  // an address is optional, but two letters are not one
  const addressBad = kinds.includes('store') && address.trim().length > 0 && address.trim().length < 3;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handle = (set: (v: string) => void) => (t: string) => set(t.replace(/\s/g, '').replace(/^@+/, '').slice(0, 30));
  const canSave = name.trim().length >= 2 && !!city && offerTypes.length > 0 && linkFieldError(site) === null && !addressBad && !saving;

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
        kinds,
        address: kinds.includes('store') ? address.trim() || null : null,
      });
      // the link goes through the server, which checks it before showing it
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
      <TextField label={fr.openShop.name} value={name} onChangeText={setName} maxLength={40} autoCapitalize="words" hint={fr.openShop.slug(shop.slug)} testID="shop-name" />
      <TextField label={fr.openShop.bio} optional={fr.common.optional} value={bio} onChangeText={setBio} placeholder={fr.openShop.bioPlaceholder} maxLength={300} multiline testID="shop-bio" />
      <OfferTypesField value={offerTypes} onChange={setOfferTypes} error />
      <SpecialtiesField value={specialties} onChange={setSpecialties} types={offerTypes} />
      <ShopKindsField kinds={kinds} onKinds={setKinds} address={address} onAddress={setAddress} addressError={addressBad ? fr.shopKinds.addressError : undefined} />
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
        <ListRow first icon={<Truck color={colors.primary} size={20} />} label={fr.shop.deliveryTitle} hint={fr.shop.deliveryHint} onPress={() => router.push('/shop-delivery')} testID="shop-delivery-entry" />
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
