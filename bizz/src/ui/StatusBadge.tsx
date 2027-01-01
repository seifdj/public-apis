import { StyleSheet, View } from 'react-native';

import { fr } from '@/i18n/fr';
import { colors, spacing } from '@/theme/theme';
import { CutShape } from '@/ui/CutBox';
import { Check } from '@/ui/icons';
import { Text } from '@/ui/Text';

export type BadgeKind = 'available' | 'reserved' | 'sold' | 'expired' | 'hidden' | 'pending' | 'rejected' | 'sponsored' | 'founder' | 'plus' | 'showcase';

const config: Record<BadgeKind, { label: string; bg: string; fg: string }> = {
  available: { label: fr.status.available, bg: colors.availableSoft, fg: colors.availableText },
  reserved: { label: fr.status.reserved, bg: colors.noticeSoft, fg: colors.noticeText },
  sold: { label: fr.status.sold, bg: colors.tile, fg: colors.textSecondary },
  expired: { label: fr.status.expired, bg: colors.tile, fg: colors.textSecondary },
  hidden: { label: fr.status.hidden, bg: colors.alertSoft, fg: colors.danger },
  pending: { label: fr.status.pending, bg: colors.noticeSoft, fg: colors.noticeText },
  rejected: { label: fr.status.rejected, bg: colors.alertSoft, fg: colors.danger },
  sponsored: { label: fr.status.sponsored, bg: colors.accent, fg: colors.textOnAccent },
  founder: { label: fr.status.founder, bg: colors.primary, fg: colors.textOnPrimary },
  plus: { label: fr.common.appNamePlus, bg: colors.primary, fg: colors.textOnPrimary },
  showcase: { label: fr.showcase.badge, bg: colors.primary, fg: colors.textOnPrimary },
};

export interface StatusBadgeProps {
  kind: BadgeKind;
  /** Overrides the accessible label (and the text unless `hideText`). */
  label?: string;
  /** Icon-only: a check mark in the badge colours. */
  hideText?: boolean;
  /** Opaque white background, for badges drawn over a photo. */
  solid?: boolean;
  /** Drawn on a dark page: the ink badges (founder, Bizz+) turn white with ink text. */
  onInk?: boolean;
  /** In a list where the badge repeats on row after row: the ink badges turn sand with ink text, so they do not outweigh the names. */
  quiet?: boolean;
}

export function StatusBadge({ kind, label, hideText = false, solid = false, onInk = false, quiet = false }: StatusBadgeProps) {
  const base = config[kind];
  const inkBadge = base.bg === colors.primary;
  const c = onInk && inkBadge ? { ...base, bg: colors.surface, fg: colors.text } : quiet && inkBadge ? { ...base, bg: colors.tile, fg: colors.text } : base;
  const text = label ?? c.label;
  return (
    <View style={[styles.base, hideText && styles.iconOnly]} accessibilityLabel={text}>
      <CutShape color={solid && kind !== 'founder' && kind !== 'sponsored' && kind !== 'showcase' ? colors.surface : c.bg} cut="xs" radius={2} />
      {hideText ? (
        <Check color={c.fg} size={14} strokeWidth={3} />
      ) : (
        <Text variant="label" style={{ color: c.fg }}>
          {text}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { alignSelf: 'flex-start', paddingLeft: spacing.sm, paddingRight: spacing.sm + 5, paddingVertical: 4 },
  iconOnly: { width: 24, height: 24, paddingHorizontal: 0, paddingVertical: 0, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
});
