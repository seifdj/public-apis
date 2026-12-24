import { StyleSheet, View } from 'react-native';

import { useCategories } from '@/features/posts/hooks';
import { fr } from '@/i18n/fr';
import type { PostType } from '@/lib/database.types';
import { categoriesForTypes } from '@/lib/offer';
import { MAX_SPECIALTIES, SHOP_KINDS, type ShopKind } from '@/lib/shopKinds';
import { spacing } from '@/theme/theme';
import { Chip, Text, TextField } from '@/ui';

/**
 * « Tes spécialités »: up to three categories the shop is listed under in the directory, even before its
 * first article. A fourth pick is ignored and the hint says why. Only the categories of what the shop offers are
 * listed (`types`): a shop of services is not shown the categories of objects.
 */
export function SpecialtiesField({ value, onChange, types = [] }: { value: number[]; onChange: (next: number[]) => void; types?: readonly PostType[] }) {
  const categories = categoriesForTypes(
    (useCategories().data ?? []).filter((c) => c.slug !== 'other'),
    types,
    value,
  );
  const full = value.length >= MAX_SPECIALTIES;
  const toggle = (id: number) => {
    if (value.includes(id)) onChange(value.filter((v) => v !== id));
    else if (!full) onChange([...value, id]);
  };
  return (
    <View style={styles.root} testID="shop-specialties">
      <View style={styles.head}>
        <Text variant="h3" style={styles.flex}>
          {fr.specialties.title}
        </Text>
        <Text variant="caption" tone="secondary" testID="shop-specialties-count">
          {fr.specialties.count(value.length, MAX_SPECIALTIES)}
        </Text>
      </View>
      <Text variant="caption" tone="secondary">
        {full ? fr.specialties.full(MAX_SPECIALTIES) : fr.specialties.hint(MAX_SPECIALTIES)}
      </Text>
      <View style={styles.chips}>
        {categories.map((c) => (
          <Chip key={c.id} label={c.label} selected={value.includes(c.id)} onPress={() => toggle(c.id)} testID={`specialty-${c.slug}`} />
        ))}
      </View>
    </View>
  );
}

/** « Type de boutique »: a physical shop (then its address), online, at the client's home. Several at once, none is allowed. */
export function ShopKindsField({
  kinds,
  onKinds,
  address,
  onAddress,
  addressError,
}: {
  kinds: ShopKind[];
  onKinds: (next: ShopKind[]) => void;
  address: string;
  onAddress: (next: string) => void;
  addressError?: string;
}) {
  const toggle = (k: ShopKind) => onKinds(kinds.includes(k) ? kinds.filter((x) => x !== k) : SHOP_KINDS.filter((x) => x === k || kinds.includes(x)));
  return (
    <View style={styles.root} testID="shop-kinds">
      <Text variant="h3">{fr.shopKinds.title}</Text>
      <Text variant="caption" tone="secondary">
        {fr.shopKinds.hint}
      </Text>
      <View style={styles.chips}>
        {SHOP_KINDS.map((k) => (
          <Chip key={k} label={fr.shopKinds.kinds[k]} selected={kinds.includes(k)} onPress={() => toggle(k)} testID={`shop-kind-${k}`} />
        ))}
      </View>
      {kinds.includes('store') ? (
        <TextField
          label={fr.shopKinds.address}
          optional={fr.common.optional}
          value={address}
          onChangeText={onAddress}
          placeholder={fr.shopKinds.addressPlaceholder}
          hint={fr.shopKinds.addressHint}
          error={addressError}
          maxLength={120}
          autoCapitalize="words"
          testID="shop-address"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
