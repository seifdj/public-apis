import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { effectiveStatus } from '@/features/posts/api';
import { useMyPosts } from '@/features/posts/hooks';
import { fr } from '@/i18n/fr';
import { colors, radius, spacing } from '@/theme/theme';
import { Text } from '@/ui';

/**
 * On a seller's own shop page: says how many of their articles wait for a moderator. Without it the page looks
 * empty right after publishing, since a waiting article is not shown to the public yet. Nothing when none waits.
 * Rendered for the owner only: it reads their own publications.
 */
export function OwnerPendingNotice() {
  const router = useRouter();
  const mine = useMyPosts().data ?? [];
  const waiting = mine.filter((p) => effectiveStatus(p) === 'pending').length;
  if (waiting === 0) return null;
  return (
    <View style={styles.root} testID="shop-pending">
      <Text variant="bodyStrong" style={styles.ink}>
        {fr.shop.pending.title(waiting)}
      </Text>
      <Text variant="caption" style={styles.ink}>
        {fr.shop.pending.body(waiting)}
      </Text>
      <Pressable accessibilityRole="button" onPress={() => router.push('/(seller)/posts')} hitSlop={10} style={styles.link} testID="shop-pending-see">
        <Text variant="button" style={[styles.ink, styles.underline]}>
          {fr.shop.pending.see}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  // a pale notice with dark text: it reads on every page colour a shop can choose, night included
  root: { marginHorizontal: spacing.screen, marginTop: spacing.lg, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.noticeSoft, gap: 2 },
  ink: { color: colors.noticeText },
  link: { alignSelf: 'flex-start', marginTop: spacing.xs },
  underline: { textDecorationLine: 'underline' },
});
