import { StyleSheet, View } from 'react-native';

import { fr } from '@/i18n/fr';
import type { ShopTag } from '@/lib/shopStyle';
import { colors, fonts, radius, spacing } from '@/theme/theme';
import { Text } from '@/ui';
import { alpha } from '@/features/studio/ShopBackdrop';

/** Small labels chosen by the seller ("Fait main", "Local"…), in the shop colour. */
export function ShopTags({ tags, color }: { tags: ShopTag[]; color: string }) {
  if (tags.length === 0) return null;
  return (
    <View style={styles.row} testID="shop-tags">
      {tags.map((t) => (
        <View key={t} style={[styles.tag, { backgroundColor: alpha(color, 0.28), borderColor: color }]}>
          <Text style={styles.text}>{fr.studio.tags[t]}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.sm },
  tag: { borderWidth: 1.5, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  text: { fontFamily: fonts.bodySemibold, fontSize: 12.5, lineHeight: 17, color: colors.text },
});
