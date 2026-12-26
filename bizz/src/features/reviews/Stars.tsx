import { StyleSheet, View } from 'react-native';

import { fr } from '@/i18n/fr';
import { colors, spacing } from '@/theme/theme';
import { PressableScale } from '@/ui';
import { Star } from '@/ui/icons';

const FIVE = [1, 2, 3, 4, 5];

/** A rating out of five, read-only. Halves are rounded to the nearest star. */
export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  const full = Math.round(value);
  return (
    <View style={styles.row} accessibilityRole="image" accessibilityLabel={fr.reviews.average(String(value).replace('.', ','))}>
      {FIVE.map((n) => (
        <Star key={n} size={size} strokeWidth={1.8} color={n <= full ? colors.accent : colors.muted} fill={n <= full ? colors.accent : 'transparent'} />
      ))}
    </View>
  );
}

/** Five large stars to tap: choosing a rating. */
export function StarPicker({ value, onChange, size = 38, testIDPrefix = 'star' }: { value: number; onChange: (rating: number) => void; size?: number; testIDPrefix?: string }) {
  return (
    <View style={styles.picker} accessibilityRole="radiogroup">
      {FIVE.map((n) => (
        <PressableScale
          key={n}
          accessibilityRole="radio"
          accessibilityState={{ selected: value === n }}
          accessibilityLabel={fr.reviews.stars(n)}
          onPress={() => onChange(n)}
          pressedScale={0.85}
          hitSlop={4}
          testID={`${testIDPrefix}-${n}`}
        >
          <Star size={size} strokeWidth={1.8} color={n <= value ? colors.accent : colors.muted} fill={n <= value ? colors.accent : 'transparent'} />
        </PressableScale>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 2 },
  picker: { flexDirection: 'row', gap: spacing.md, justifyContent: 'center' },
});
