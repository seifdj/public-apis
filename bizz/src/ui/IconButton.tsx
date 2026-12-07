import type { ReactNode } from 'react';
import { type PressableProps, StyleSheet, type ViewStyle } from 'react-native';

import { colors, shadows } from '@/theme/theme';
import { CutShape } from '@/ui/CutBox';
import { PressableScale } from '@/ui/PressableScale';

export interface IconButtonProps extends Omit<PressableProps, 'style' | 'children'> {
  icon: ReactNode;
  /** Required for screen readers. */
  label: string;
  /** glass: white tile (translucent over photos). primary: ink tile. plain: no tile. */
  variant?: 'glass' | 'primary' | 'plain';
  size?: number;
  style?: ViewStyle;
}

const fills = { glass: colors.glassOpaque, primary: colors.primary, plain: null } as const;

export function IconButton({ icon, label, variant = 'glass', size = 40, style, ...rest }: IconButtonProps) {
  const fill = fills[variant];
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} hitSlop={6} pressedScale={0.9} style={[styles.base, { width: size, height: size }, variant === 'glass' && shadows.button, style]} {...rest}>
      {fill ? <CutShape color={fill} cut={999} /> : null}
      {icon}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  // round, so the shadow of a glass button follows its disc
  base: { alignItems: 'center', justifyContent: 'center', borderRadius: 999 },
});
