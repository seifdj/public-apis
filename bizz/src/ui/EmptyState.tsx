import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/theme/theme';
import { CutShape } from '@/ui/CutBox';
import { PillButton } from '@/ui/PillButton';
import { Text } from '@/ui/Text';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Fill the rest of the screen and sit in its middle (a whole screen that is empty). */
  fill?: boolean;
}

export function EmptyState({ icon, title, description, actionLabel, onAction, fill = false }: EmptyStateProps) {
  return (
    <View style={[styles.root, fill && styles.fill]}>
      {icon ? (
        <View style={styles.icon}>
          <CutShape color={colors.soft} cut={999} />
          {icon}
        </View>
      ) : null}
      <Text variant="h3" align="center">
        {title}
      </Text>
      {description ? (
        <Text tone="secondary" align="center">
          {description}
        </Text>
      ) : null}
      {actionLabel && onAction ? <PillButton label={actionLabel} onPress={onAction} variant="secondary" style={styles.action} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxxl, paddingHorizontal: spacing.xl },
  fill: { flexGrow: 1, justifyContent: 'center' },
  icon: { width: 68, height: 68, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  action: { marginTop: spacing.md, alignSelf: 'center' },
});
