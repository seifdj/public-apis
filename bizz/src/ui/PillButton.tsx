import type { ReactNode } from 'react';
import { ActivityIndicator, type PressableProps, StyleSheet, View, type ViewStyle } from 'react-native';

import { colors, sizes, spacing } from '@/theme/theme';
import { CutShape } from '@/ui/CutBox';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

type Variant = 'primary' | 'secondary' | 'ghost' | 'accent' | 'danger' | 'light';
type Size = 'md' | 'lg' | 'sm';

export interface PillButtonProps extends Omit<PressableProps, 'style' | 'children'> {
  label: string;
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
  iconRight?: ReactNode;
  fullWidth?: boolean;
  haptic?: boolean;
  style?: ViewStyle;
}

const heights: Record<Size, number> = { sm: sizes.touchMin, md: 50, lg: 56 };

/** fill + text colour per variant. `ghost` has no fill: a text button. */
const looks: Record<Variant, { fill: string | null; text: string }> = {
  primary: { fill: colors.primary, text: colors.textOnPrimary },
  accent: { fill: colors.accent, text: colors.textOnAccent },
  danger: { fill: colors.danger, text: colors.textOnPrimary },
  secondary: { fill: colors.tile, text: colors.text },
  ghost: { fill: null, text: colors.text },
  // solid white, for buttons drawn over a photo
  light: { fill: colors.surface, text: colors.text },
};

/** Main button of the app: a solid block with the cut corner, uppercase label, springy press. (Name kept from the first design.) */
export function PillButton({ label, variant = 'primary', size = 'md', loading, icon, iconRight, fullWidth, haptic = true, disabled, style, ...rest }: PillButtonProps) {
  const isDisabled = disabled || loading;
  const look = looks[variant];
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      haptic={haptic ? 'light' : 'none'}
      style={[
        styles.base,
        { height: heights[size], paddingLeft: size === 'sm' ? spacing.lg : spacing.xl, paddingRight: (size === 'sm' ? spacing.lg : spacing.xl) + 4 },
        isDisabled && styles.disabled,
        fullWidth && styles.fullWidth,
        style,
      ]}
      {...rest}
    >
      {look.fill ? <CutShape color={look.fill} cut={size === 'sm' ? 'sm' : 'md'} /> : null}
      <View style={styles.content}>
        {loading ? <ActivityIndicator color={look.text} /> : icon}
        <Text variant="button" style={[{ color: look.text }, variant === 'ghost' && styles.ghostLabel]} numberOfLines={1}>
          {label}
        </Text>
        {iconRight}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', minHeight: sizes.touchMin, alignSelf: 'flex-start' },
  content: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  disabled: { opacity: 0.45 },
  fullWidth: { alignSelf: 'stretch' },
  ghostLabel: { textDecorationLine: 'underline' },
});
