import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius, spacing } from '@/theme/theme';
import { Text } from '@/ui/Text';

export interface Column<T> {
  key: string;
  title: string;
  /** Share of the width (default 1); or a fixed `width` in points for dates, counts and buttons. */
  flex?: number;
  width?: number;
  align?: 'left' | 'right';
  /** A text is shown on one line; anything else is drawn as it is. */
  render: (row: T) => ReactNode;
}

/**
 * A table for a computer screen: a head, one line per row, columns that keep their place from line to line.
 * A line that opens something lights up under the pointer. Phones keep their cards: this is only drawn by the
 * team site on a wide screen.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  onRowPress,
  title,
  rowHeight = 56,
  testID,
  rowTestID,
}: {
  columns: Column<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  onRowPress?: (row: T) => void;
  /** A line above the head, for a table that is one group among several. */
  title?: string;
  rowHeight?: number;
  testID?: string;
  rowTestID?: string;
}) {
  const cellStyle = (c: Column<T>) => [c.width ? { width: c.width } : { flex: c.flex ?? 1, minWidth: 0 }, c.align === 'right' && styles.right];
  const cells = (row: T) =>
    columns.map((c) => {
      const content = c.render(row);
      return (
        <View key={c.key} style={cellStyle(c)}>
          {typeof content === 'string' || typeof content === 'number' ? <Text numberOfLines={1}>{content}</Text> : content}
        </View>
      );
    });
  return (
    <View style={styles.root} testID={testID}>
      {title ? (
        <View style={styles.title}>
          <Text variant="bodyStrong">{title}</Text>
        </View>
      ) : null}
      <View style={styles.head}>
        {columns.map((c) => (
          <View key={c.key} style={cellStyle(c)}>
            <Text variant="label" tone="secondary" numberOfLines={1}>
              {c.title}
            </Text>
          </View>
        ))}
      </View>
      {rows.map((row) =>
        onRowPress ? (
          <Pressable
            key={rowKey(row)}
            accessibilityRole="button"
            onPress={() => onRowPress(row)}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.row, { minHeight: rowHeight }, (pressed || hovered) && styles.rowOn]}
            testID={rowTestID}
          >
            {cells(row)}
          </Pressable>
        ) : (
          <View key={rowKey(row)} style={[styles.row, { minHeight: rowHeight }]} testID={rowTestID}>
            {cells(row)}
          </View>
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  title: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    height: 40,
    backgroundColor: colors.soft,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  rowOn: { backgroundColor: colors.soft },
  right: { alignItems: 'flex-end' },
});
