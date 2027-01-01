import { StyleSheet, View } from 'react-native';

import { fr } from '@/i18n/fr';
import { colors, fontScale, spacing } from '@/theme/theme';
import { Text } from '@/ui';

const BAR_AREA = 96;
const weekday = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', timeZone: 'UTC' });

/** Seven bars, one per day, today in orange. Heights are relative to the best day. */
export function ViewsChart({ days }: { days: { day: string; views: number }[] }) {
  const max = Math.max(1, ...days.map((d) => d.views));
  const total = days.reduce((sum, d) => sum + d.views, 0);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={fr.seller.chartLabel(total)} style={styles.root} testID="views-chart">
      {days.map((d, i) => {
        const today = i === days.length - 1;
        return (
          <View key={d.day} style={styles.column}>
            <Text variant="label" style={[styles.value, d.views === 0 && styles.zero]}>
              {d.views}
            </Text>
            <View style={styles.track}>
              <View style={[styles.bar, { height: Math.max(3, Math.round((d.views / max) * BAR_AREA)), backgroundColor: today ? colors.accent : colors.text }, d.views === 0 && styles.barEmpty]} />
            </View>
            <Text variant="label" tone={today ? 'default' : 'secondary'} style={styles.day}>
              {today ? fr.seller.today : weekday.format(new Date(`${d.day}T00:00:00Z`)).replace('.', '')}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, marginTop: spacing.md },
  column: { flex: 1, alignItems: 'center', gap: 4 },
  track: { height: BAR_AREA, alignSelf: 'stretch', justifyContent: 'flex-end' },
  bar: { alignSelf: 'stretch' },
  barEmpty: { backgroundColor: colors.border },
  value: { letterSpacing: 0 },
  zero: { color: colors.mutedText },
  day: { ...fontScale.s10, letterSpacing: 0.2 },
});
