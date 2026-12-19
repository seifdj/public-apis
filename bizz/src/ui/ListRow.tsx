import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, sizes, spacing } from '@/theme/theme';
import { ChevronRight } from '@/ui/icons';
import { Text } from '@/ui/Text';

export interface ListRowProps {
  icon?: ReactNode;
  /** Draws the icon on a round badge of this colour (a wash of the theme). */
  tint?: string;
  label: string;
  value?: string;
  onPress?: () => void;
  tone?: 'default' | 'danger';
  /** Replaces the chevron (badge, switch...). */
  right?: ReactNode;
  first?: boolean;
  /** Second line under the label. */
  hint?: string;
  testID?: string;
}

export function ListRow({ icon, tint, label, value, onPress, tone = 'default', right, first = false, hint, testID }: ListRowProps) {
  const content = (
    <>
      {icon ? <View style={[styles.icon, tint ? [styles.badge, { backgroundColor: tint }] : null]}>{icon}</View> : null}
      {hint ? (
        <View style={styles.label}>
          <Text variant="bodyStrong" tone={tone === 'danger' ? 'danger' : 'default'}>
            {label}
          </Text>
          <Text variant="caption" tone="secondary">
            {hint}
          </Text>
        </View>
      ) : (
        <Text variant="bodyStrong" tone={tone === 'danger' ? 'danger' : 'default'} style={styles.label}>
          {label}
        </Text>
      )}
      {value ? (
        <Text variant="caption" tone="secondary">
          {value}
        </Text>
      ) : null}
      {right ?? (onPress ? <ChevronRight color={colors.muted} size={18} /> : null)}
    </>
  );
  // A row without action is a plain view, so a button placed in `right` stays tappable.
  if (!onPress)
    return (
      <View style={[styles.row, !first && styles.divider]} testID={testID}>
        {content}
      </View>
    );
  return (
    <Pressable accessibilityRole="button" onPress={onPress} testID={testID} style={({ pressed }) => [styles.row, !first && styles.divider, pressed && styles.pressed]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: sizes.touchMin + 8, paddingVertical: spacing.sm },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pressed: { opacity: 0.6 },
  icon: { minWidth: 28, alignItems: 'center' },
  badge: { width: 38, height: 38, borderRadius: 19, justifyContent: 'center' },
  label: { flex: 1 },
});
