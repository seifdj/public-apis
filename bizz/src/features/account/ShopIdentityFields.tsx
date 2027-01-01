import { StyleSheet, View } from 'react-native';

import { useCategories } from '@/features/posts/hooks';
import { fr } from '@/i18n/fr';
import type { PostType } from '@/lib/database.types';
import { categoriesForTypes } from '@/lib/offer';
import { MAX_SPECIALTIES } from '@/lib/shopKinds';
import { spacing } from '@/theme/theme';
import { Chip, Text } from '@/ui';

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

const styles = StyleSheet.create({
  root: { gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
