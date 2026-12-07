import type { PropsWithChildren } from 'react';
import { View, type ViewProps, type ViewStyle } from 'react-native';

import { colors, spacing } from '@/theme/theme';
import { CutShape } from '@/ui/CutBox';

export interface GlassCardProps extends Omit<ViewProps, 'children'>, PropsWithChildren {
  /** Corner scale: lg (default) or xl for hero cards. */
  size?: 'lg' | 'xl';
  padding?: number;
  /** Kept for callers of the first design; cards are flat now. */
  floating?: boolean;
  /** Fully opaque white. Without it the card is slightly translucent, for panels over a photo. */
  opaque?: boolean;
  /** Fill colour (default white). */
  color?: string;
  style?: ViewStyle;
}

/**
 * Card of the app: a white rounded block with a faint hairline and a soft lift. A coloured card (`color`) is flat.
 * (Name kept from the first, frosted-glass design.)
 */
export function GlassCard({ children, size = 'lg', padding = spacing.lg, opaque = true, color, style, ...rest }: GlassCardProps) {
  return (
    <View {...rest} style={style}>
      <CutShape color={color ?? (opaque ? colors.surface : colors.overPhoto)} cut={size} borderColor={color === undefined ? colors.hairline : undefined} lifted={color === undefined} />
      <View style={{ padding }}>{children}</View>
    </View>
  );
}
