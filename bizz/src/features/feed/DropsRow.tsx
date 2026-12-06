import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { Drop } from '@/features/social/api';
import { fr } from '@/i18n/fr';
import { colors, fontScale, gradients, radius, spacing } from '@/theme/theme';
import { Avatar, Text } from '@/ui';

/** "Drops du jour": followed shops that published today, as a row of ringed pictures with the shop's name. */
export function DropsRow({ drops, onOpen }: { drops: Drop[]; onOpen: (drop: Drop) => void }) {
  if (drops.length === 0) return null;
  return (
    <View style={styles.root} testID="drops-row">
      <Text variant="label" tone="secondary" style={styles.label}>
        {fr.feed.drops}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {drops.map((drop) => (
          <Pressable key={drop.shop_id} accessibilityRole="button" accessibilityLabel={`${drop.name}, ${fr.library.postsCount(drop.posts_today)}`} onPress={() => onOpen(drop)} style={styles.item}>
            {/* the two-colour ring says the shop published today */}
            <LinearGradient colors={gradients.dropRing} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.ring}>
              <View style={styles.inner}>
                <Avatar name={drop.name} uri={drop.avatar_url} size={56} />
              </View>
            </LinearGradient>
            <Text variant="label" numberOfLines={2} align="center" style={styles.name}>
              {drop.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { marginTop: spacing.xs, marginBottom: spacing.lg },
  label: { paddingHorizontal: spacing.screen, marginBottom: spacing.sm },
  // a name may take two lines: the pictures stay aligned at the top
  row: { paddingHorizontal: spacing.screen, gap: 10, alignItems: 'flex-start' },
  item: { alignItems: 'center', width: 78, gap: 6 },
  ring: { padding: 3, borderRadius: radius.pill },
  inner: { padding: 2.5, borderRadius: radius.pill, backgroundColor: colors.background },
  name: { ...fontScale.s12, maxWidth: 78 },
});
