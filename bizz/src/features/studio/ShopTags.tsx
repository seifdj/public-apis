import { StyleSheet, View } from 'react-native';

import { fr } from '@/i18n/fr';
import type { ShopTag } from '@/lib/shopStyle';
import { colors, fonts, fontScale, radius, spacing } from '@/theme/theme';
import { Text } from '@/ui';
import { useShopInk } from '@/features/studio/ink';
import { alpha } from '@/features/studio/ShopBackdrop';

/** Small labels chosen by the seller ("Fait main", "Local"…), in the shop colour. */
export function ShopTags({ tags, color, centered = false }: { tags: ShopTag[]; color: string; centered?: boolean }) {
  const ink = useShopInk();
  if (tags.length === 0) return null;
  return (
    <View style={[styles.row, centered && styles.centered]} testID="shop-tags">
      {tags.map((t) => (
        <View key={t} style={[styles.tag, { backgroundColor: alpha(color, 0.28), borderColor: color }]}>
          <Text style={[styles.text, { color: ink.text }]}>{fr.studio.tags[t]}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.sm },
  centered: { justifyContent: 'center' },
  tag: { borderWidth: 1.5, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  text: { fontFamily: fonts.bodySemibold, ...fontScale.s12, color: colors.text },
});
