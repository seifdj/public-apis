import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { colors, radius, spacing, washes } from '@/theme/theme';
import { PillButton, Text } from '@/ui';

export interface ReelNoticeAction {
  label: string;
  onPress: () => void;
  testID?: string;
}

/**
 * A screen of the reel that is not a publication: loading, nothing to show, or the end of the list.
 * White like the rest of the app, with at most two things to do.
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
        <ActivityIndicator color={colors.primary} />
      ) : (
        <>
          {icon ? <View style={styles.icon}>{icon}</View> : null}
          {title ? (
            <Text variant="h2" align="center">
              {title}
            </Text>
          ) : null}
          {body ? (
            <Text align="center" tone="secondary" style={styles.body}>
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
  root: { width: '100%', alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xxl, backgroundColor: colors.background },
  icon: { width: 64, height: 64, borderRadius: radius.xl, backgroundColor: washes.lime, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.lg },
  body: { marginTop: spacing.sm },
  actions: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.xl },
});
