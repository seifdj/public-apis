import { type ReactNode, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import { colors, motion, spacing, washes } from '@/theme/theme';
import { PillButton } from '@/ui/PillButton';
import { Text } from '@/ui/Text';

export interface EmptyStateProps {
  icon?: ReactNode;
  /** Colour of the badge behind the icon (a wash of the theme). */
  tint?: string;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Fill the rest of the screen and sit in its middle (a whole screen that is empty). */
  fill?: boolean;
}

const BADGE = 76;

/** The icon on a soft wash, with a lime and an orange dot beside it. It pops in once; nothing moves under reduced motion. */
function Badge({ icon, tint }: { icon: ReactNode; tint: string }) {
  const still = useReducedMotion();
  const scale = useSharedValue(still ? 1 : 0.6);
  useEffect(() => {
    scale.set(withDelay(80, withSpring(1, motion.pop)));
  }, [scale]);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <Animated.View style={[styles.badge, animated]}>
      <View style={[styles.disc, { backgroundColor: tint }]} />
      <View style={[styles.dot, styles.dotLime]} />
      <View style={[styles.dot, styles.dotAccent]} />
      <View>{icon}</View>
    </Animated.View>
  );
}

export function EmptyState({ icon, tint = washes.peach, title, description, actionLabel, onAction, fill = false }: EmptyStateProps) {
  return (
    <View style={[styles.root, fill && styles.fill]}>
      {icon ? <Badge icon={icon} tint={tint} /> : null}
      <Text variant="h3" align="center">
        {title}
      </Text>
      {description ? (
        <Text tone="secondary" align="center">
          {description}
        </Text>
      ) : null}
      {actionLabel && onAction ? <PillButton label={actionLabel} onPress={onAction} variant="accent" style={styles.action} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxxl, paddingHorizontal: spacing.xl },
  fill: { flexGrow: 1, justifyContent: 'center' },
  badge: { width: BADGE, height: BADGE, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  disc: { position: 'absolute', top: 0, left: 0, width: BADGE, height: BADGE, borderRadius: BADGE / 2 },
  dot: { position: 'absolute', borderRadius: 999 },
  dotLime: { width: 18, height: 18, top: -2, right: -6, backgroundColor: colors.highlight },
  dotAccent: { width: 10, height: 10, bottom: 4, left: -8, backgroundColor: colors.accent },
  action: { marginTop: spacing.md, alignSelf: 'center' },
});
