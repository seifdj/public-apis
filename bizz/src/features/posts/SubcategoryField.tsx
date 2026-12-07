import { StyleSheet, View } from 'react-native';

import { useCategories, useSubcategories } from '@/features/posts/hooks';
import { fr } from '@/i18n/fr';
import type { Audience } from '@/lib/database.types';
import { AUDIENCES, subcategoriesOf } from '@/lib/subcategories';
import { spacing } from '@/theme/theme';
import { Chip, Text } from '@/ui';

export interface SubcategoryFieldProps {
  categoryId: number | null;
  subcategoryId: number | null;
  onSubcategoryChange: (id: number | null) => void;
  audience: Audience | null;
  onAudienceChange: (audience: Audience | null) => void;
}

/**
 * Under the category: « Précise » (Baskets, Survêtements…) and, for clothes and jewellery, « Pour » (Femme, Homme,
 * Mixte). Both optional: a second tap on the selected chip removes it. Nothing is shown for a category without them.
 */
export function SubcategoryField({ categoryId, subcategoryId, onSubcategoryChange, audience, onAudienceChange }: SubcategoryFieldProps) {
  const category = (useCategories().data ?? []).find((c) => c.id === categoryId);
  const subs = subcategoriesOf(useSubcategories().data ?? [], categoryId);
  if (!category) return null;

  return (
    <>
      {subs.length > 0 ? (
        <View style={styles.group} testID="post-subcategories">
          <View style={styles.labelRow}>
            <Text variant="label" tone="secondary">
              {fr.post.subcategory}
            </Text>
            <Text variant="label" tone="muted">
              {fr.common.optional}
            </Text>
          </View>
          <View style={styles.chips}>
            {subs.map((s) => (
              <Chip key={s.id} label={s.label} selected={s.id === subcategoryId} onPress={() => onSubcategoryChange(s.id === subcategoryId ? null : s.id)} testID={`post-sub-${s.slug}`} />
            ))}
          </View>
        </View>
      ) : null}
      {category.audience ? (
        <View style={styles.group} testID="post-audience">
          <View style={styles.labelRow}>
            <Text variant="label" tone="secondary">
              {fr.post.audience}
            </Text>
            <Text variant="label" tone="muted">
              {fr.common.optional}
            </Text>
          </View>
          <View style={styles.chips}>
            {AUDIENCES.map((a) => (
              <Chip key={a} label={fr.post.audiences[a]} selected={a === audience} onPress={() => onAudienceChange(a === audience ? null : a)} testID={`post-audience-${a}`} />
            ))}
          </View>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  group: { gap: 6 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
