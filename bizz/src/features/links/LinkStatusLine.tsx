import { ActivityIndicator, StyleSheet, View } from 'react-native';

import type { ShopLinkRow } from '@/features/links/api';
import { linkReasonText } from '@/features/links/reasonText';
import { fr } from '@/i18n/fr';
import { colors, spacing } from '@/theme/theme';
import { Text } from '@/ui';
import { Ban, Clock, ShieldCheck, WifiOff } from '@/ui/icons';

/** Where the seller's link stands: being checked, shown, waiting for a moderator, not answering, refused. */
export function LinkStatusLine({ link }: { link: ShopLinkRow }) {
  const reason = linkReasonText(link.reason);
  const icon =
    link.status === 'pending' ? (
      <ActivityIndicator size="small" color={colors.textSecondary} />
    ) : link.status === 'ok' ? (
      <ShieldCheck color={colors.success} size={16} />
    ) : link.status === 'review' ? (
      <Clock color={colors.accentText} size={16} />
    ) : link.status === 'broken' ? (
      <WifiOff color={colors.danger} size={16} />
    ) : (
      <Ban color={colors.danger} size={16} />
    );
  const tone = link.status === 'ok' ? 'success' : link.status === 'review' ? 'accent' : link.status === 'pending' ? 'secondary' : 'danger';
  return (
    <View style={styles.box} testID={`shop-link-status-${link.status}`}>
      <View style={styles.row}>
        {icon}
        <Text variant="label" tone={tone} style={styles.flex}>
          {fr.siteLink.status[link.status]}
          {link.status === 'ok' ? ` · ${fr.siteLink.clicks(link.clicks)}` : ''}
        </Text>
      </View>
      {reason && link.status !== 'ok' ? (
        <Text variant="caption" tone="secondary" testID="shop-link-reason">
          {reason}
        </Text>
      ) : null}
      {link.status === 'broken' ? (
        <Text variant="caption" tone="muted">
          {fr.siteLink.retryHint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.xs, marginTop: -spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
