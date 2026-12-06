import type { ReactNode } from 'react';
import { StyleSheet, type ViewStyle } from 'react-native';

import { colors, fontScale, radius } from '@/theme/theme';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

export interface ChipProps {
  label: string;
  selected?: boolean;
  icon?: ReactNode;
  onPress?: () => void;
  style?: ViewStyle;
  testID?: string;
  /** Kept for callers of the previous look; chips look the same on every background now. */
  onBackground?: boolean;
}

/** Filter chip, a pill: white with a soft outline when idle; ink outline, light fill and a bolder label when selected. */
export function Chip({ label, selected = false, icon, onPress, style, testID }: ChipProps) {
  return (
    <PressableScale accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} disabled={!onPress} testID={testID} hitSlop={4} style={[styles.base, selected ? styles.on : styles.off, style]}>
      {icon}
      <Text variant={selected ? 'bodyStrong' : 'body'} style={styles.label} numberOfLines={1}>
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38, paddingHorizontal: 14, borderRadius: radius.pill },
  off: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.chipBorder },
  on: { backgroundColor: colors.soft, borderWidth: 1.5, borderColor: colors.text, paddingHorizontal: 13.5 },
  label: { ...fontScale.s14, color: colors.text },
});
