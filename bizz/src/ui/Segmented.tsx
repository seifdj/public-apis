import { StyleSheet, View } from 'react-native';

import { colors, radius, shadows, spacing } from '@/theme/theme';

import { PressableScale } from './PressableScale';
import { Text } from './Text';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  testID?: string;
}

export interface SegmentedProps<T extends string> {
  /** Read by screen readers for the whole group (« Ce que tu cherches »). */
  label: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  testID?: string;
}

/** A row of equal choices on a light grey track; the chosen one sits on a white raised pill. */
export function Segmented<T extends string>({ label, options, value, onChange, testID }: SegmentedProps<T>) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={styles.track} testID={testID}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <PressableScale key={o.value} accessibilityRole="tab" aria-selected={on} onPress={() => onChange(o.value)} pressedScale={0.97} style={[styles.option, on && styles.on]} testID={o.testID}>
            <Text variant={on ? 'button' : 'body'} tone={on ? 'default' : 'secondary'} numberOfLines={1}>
              {o.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', padding: spacing.xs, borderRadius: radius.lg, backgroundColor: colors.soft },
  option: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm, borderRadius: radius.md },
  on: { backgroundColor: colors.surface, ...shadows.card },
});
