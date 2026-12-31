import type { ReactNode } from 'react';
import { ActivityIndicator, type PressableProps, StyleSheet, View, type ViewStyle } from 'react-native';

import { colors, fontScale, shadows, spacing } from '@/theme/theme';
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
  /** Overrides the fill (a shop's theme colour). The label turns ink: every theme colour is light. */
  fill?: string;
  style?: ViewStyle;
}

const heights: Record<Size, number> = { sm: 40, md: 50, lg: 56 };

/** On the flat paper page a button barely lifts: a contact shadow, and a soft glow of its own colour for the orange one. */
const lifts: Partial<Record<Variant, object>> = { primary: shadows.button, accent: shadows.glow, danger: shadows.button };

/** fill + text colour per variant. `ghost` has no fill: a text button. */
const looks: Record<Variant, { fill: string | null; text: string }> = {
  primary: { fill: colors.primary, text: colors.textOnPrimary },
  accent: { fill: colors.accent, text: colors.textOnAccent },
  danger: { fill: colors.danger, text: colors.textOnPrimary },
  // white with a thin outline: it reads on the paper page and on a white block alike (a pale fill vanished on paper)
  secondary: { fill: colors.surface, text: colors.text },
  ghost: { fill: null, text: colors.text },
  // solid white, for buttons drawn over a photo
  light: { fill: colors.surface, text: colors.text },
};

/** Main button of the app: a solid pill, sentence-case bold label, springy press. Orange (`accent`) is for the one main action of a screen. */
export function PillButton({ label, variant = 'primary', size = 'md', loading, icon, iconRight, fullWidth, haptic = true, disabled, fill, style, ...rest }: PillButtonProps) {
  const isDisabled = disabled || loading;
  const look = fill ? { fill, text: colors.textOnAccent } : looks[variant];
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      haptic={haptic ? 'light' : 'none'}
      hitSlop={size === 'sm' ? 4 : 0}
      style={[
        styles.base,
        { height: heights[size], paddingHorizontal: size === 'sm' ? spacing.lg : spacing.xl },
        !fill && !isDisabled && lifts[variant],
        isDisabled && styles.disabled,
        fullWidth && styles.fullWidth,
        style,
      ]}
      {...rest}
    >
      {look.fill ? <CutShape color={look.fill} cut={999} borderColor={variant === 'secondary' && !fill ? colors.chipBorder : undefined} /> : null}
      <View style={styles.content}>
        {loading ? <ActivityIndicator color={look.text} /> : icon}
        <Text variant="button" style={[{ color: look.text }, size === 'sm' && styles.smLabel, variant === 'ghost' && styles.ghostLabel]} numberOfLines={1}>
          {label}
        </Text>
        {iconRight}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  // the shadow follows the pill: the press target carries the same radius as its fill
  base: { alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start', borderRadius: 999 },
  content: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  disabled: { opacity: 0.45 },
  fullWidth: { alignSelf: 'stretch' },
  ghostLabel: { textDecorationLine: 'underline', textDecorationColor: colors.fieldBorder },
  smLabel: { ...fontScale.s14 },
});
