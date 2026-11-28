import type { ReactNode } from 'react';
import { StyleSheet, type ViewStyle } from 'react-native';

import { colors, spacing } from '@/theme/theme';
import { CutShape } from '@/ui/CutBox';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

export interface ChipProps {
  label: string;
  selected?: boolean;
  icon?: ReactNode;
  onPress?: () => void;
  style?: ViewStyle;
  testID?: string;
  /** White instead of grey when idle: for chips placed on the page background or over a photo. */
  onBackground?: boolean;
}

/** Filter chip: a small cut tag, grey (or white) when idle, ink when selected. */
export function Chip({ label, selected = false, icon, onPress, style, testID, onBackground = false }: ChipProps) {
  return (
    <PressableScale accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} disabled={!onPress} testID={testID} style={[styles.base, style]}>
      <CutShape color={selected ? colors.primary : onBackground ? colors.surface : colors.tile} cut="sm" />
      {icon}
      <Text variant="button" style={[styles.label, { color: selected ? colors.textOnPrimary : colors.text }]} numberOfLines={1}>
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingLeft: spacing.md, paddingRight: spacing.md + 6 },
  label: { fontSize: 12, lineHeight: 16 },
});
