import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { Drop } from '@/features/social/api';
import { fr } from '@/i18n/fr';
import { colors, fontScale, radius, spacing } from '@/theme/theme';
import { Avatar, Text } from '@/ui';

/** "Drops du jour": followed shops that published today, as a row of ringed avatars. */
export function DropsRow({ drops, onOpen, onPhoto = false }: { drops: Drop[]; onOpen: (drop: Drop) => void; onPhoto?: boolean }) {
  const ink = onPhoto ? { color: colors.textOnPrimary } : null;
  if (drops.length === 0) return null;
  return (
    <View style={styles.root} testID="drops-row">
      <Text variant="label" tone="secondary" style={[styles.label, ink]}>
        {fr.feed.drops}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {drops.map((drop) => (
          <Pressable key={drop.shop_id} accessibilityRole="button" accessibilityLabel={`${drop.name}, ${fr.library.postsCount(drop.posts_today)}`} onPress={() => onOpen(drop)} style={styles.item}>
            <View style={styles.ring}>
              <Avatar name={drop.name} uri={drop.avatar_url} size={54} />
            </View>
            <Text variant="label" numberOfLines={1} style={[styles.name, ink]}>
              {drop.slug}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { marginTop: spacing.xs, marginBottom: spacing.md },
  label: { paddingHorizontal: spacing.screen, marginBottom: spacing.sm },
  row: { paddingHorizontal: spacing.screen, gap: 14 },
  item: { alignItems: 'center', width: 64, gap: 6 },
  // the ring says the shop published today
  ring: { padding: 3, borderRadius: radius.pill, borderWidth: 2, borderColor: colors.accent },
  name: { ...fontScale.s12, maxWidth: 64 },
});
