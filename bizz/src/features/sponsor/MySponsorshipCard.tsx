import { StyleSheet, View } from 'react-native';

import type { MySponsorship } from '@/features/sponsor/api';
import { fr } from '@/i18n/fr';
import { elapsedShare, remaining } from '@/lib/sponsor';
import { colors, fonts, fontScale, radius, spacing } from '@/theme/theme';
import { Text } from '@/ui';
import { Megaphone } from '@/ui/icons';

/**
 * Seller, Boutique tab, while their shop is put forward: where, how long is left, and what it brought
 * (times the card was seen, visits of the shop from it, followers gained since it started).
 */
export function MySponsorshipCard({ spot }: { spot: MySponsorship }) {
  const figures = [
    { key: 'views', value: spot.views, label: fr.sponsor.figures.views },
    { key: 'visits', value: spot.visits, label: fr.sponsor.figures.visits },
    { key: 'followers', value: spot.new_followers, label: fr.sponsor.figures.followers },
  ];
  return (
    <View style={styles.root} testID="my-sponsorship">
      <View style={styles.head}>
        <Megaphone color={colors.text} size={18} />
        <Text variant="label" style={styles.flex} numberOfLines={1}>
          {fr.sponsor.mine(spot.city_name)}
        </Text>
      </View>
      <Text variant="h2" testID="my-sponsorship-left">
        {fr.sponsor.left(remaining(spot.ends_at))}
      </Text>
      <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(elapsedShare(spot.starts_at, spot.ends_at) * 100) }}>
        <View style={[styles.fill, { width: `${Math.round(elapsedShare(spot.starts_at, spot.ends_at) * 100)}%` }]} />
      </View>
      <View style={styles.figures}>
        {figures.map((f) => (
          <View key={f.key} style={styles.figure} testID={`my-sponsorship-${f.key}`}>
            <Text style={styles.value}>{f.value}</Text>
            <Text variant="caption">{f.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { padding: spacing.lg, borderRadius: radius.xl, backgroundColor: colors.highlight, gap: spacing.sm },
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.focusRing, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4, backgroundColor: colors.primary },
  figures: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  figure: { flex: 1, minWidth: 0, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface },
  value: { fontFamily: fonts.display, ...fontScale.s25, letterSpacing: -0.5, color: colors.text, fontVariant: ['tabular-nums'] },
});
