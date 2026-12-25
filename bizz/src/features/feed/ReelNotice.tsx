import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { colors, radius, spacing } from '@/theme/theme';
import { PillButton, Text } from '@/ui';

export interface ReelNoticeAction {
  label: string;
  onPress: () => void;
  testID?: string;
}

/**
 * A screen of the reel that is not a publication: loading, nothing to show, or the end of the list.
 * Written in light on the dark of the home, with at most two things to do.
 */
export function ReelNotice({
  height,
  icon,
  title,
  body,
  actions = [],
  loading = false,
  testID,
}: {
  height: number;
  icon?: ReactNode;
  title?: string;
  body?: string;
  actions?: ReelNoticeAction[];
  loading?: boolean;
  testID?: string;
}) {
  return (
    <View style={[styles.root, { height }]} testID={testID}>
      {loading ? (
        <ActivityIndicator color={colors.textOnPrimary} />
      ) : (
        <>
          {icon ? <View style={styles.icon}>{icon}</View> : null}
          {title ? (
            <Text variant="h2" align="center" style={styles.title}>
              {title}
            </Text>
          ) : null}
          {body ? (
            <Text align="center" style={styles.body}>
              {body}
            </Text>
          ) : null}
          <View style={styles.actions}>
            {actions.map((a, i) => (
              <PillButton key={a.label} label={a.label} variant={i === 0 ? 'accent' : 'secondary'} fullWidth onPress={a.onPress} testID={a.testID} />
            ))}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: '100%', alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xxl, backgroundColor: colors.primary },
  icon: { width: 64, height: 64, borderRadius: radius.xl, backgroundColor: colors.onInkFill, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.lg },
  title: { color: colors.textOnPrimary },
  body: { marginTop: spacing.sm, color: colors.onInkSecondary },
  actions: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.xl },
});
