import { Linking, StyleSheet, View } from 'react-native';

import type { LinkQueueItem } from '@/features/links/api';
import { linkReasonText } from '@/features/links/reasonText';
import { formatMoment } from '@/features/moderation/format';
import { fr } from '@/i18n/fr';
import { displayLink, linkHost } from '@/lib/shopLink';
import { colors, fonts, spacing } from '@/theme/theme';
import { Avatar, GlassCard, PillButton, StatusBadge, Text } from '@/ui';
import { ExternalLink } from '@/ui/icons';

const fullDate = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

export interface LinkReviewCardProps {
  item: LinkQueueItem;
  busy: boolean;
  onApprove: () => void;
  onBlock: () => void;
}

/** A shop link to look at: why it is here, where it really lands, what the page says, what people reported. */
export function LinkReviewCard({ item, busy, onApprove, onBlock }: LinkReviewCardProps) {
  const reason = linkReasonText(item.reason);
  const elsewhere = item.final_host && linkHost(`https://${item.final_host}`) !== linkHost(item.url) ? item.final_host : null;
  return (
    <GlassCard style={styles.card} testID="link-review-card">
      <View style={styles.shop}>
        <Avatar name={item.shop.name} uri={item.shop.avatar_url} size={36} />
        <View style={styles.flex}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {item.shop.name} · {item.city}
          </Text>
          <Text variant="caption" tone="muted">
            @{item.shop.slug}
          </Text>
        </View>
      </View>

      <View style={styles.badge}>
        <StatusBadge kind={item.status === 'review' ? 'hidden' : 'available'} label={item.status === 'review' ? fr.siteLink.hiddenNow : fr.siteLink.visibleNow} />
      </View>
      <Text variant="title" style={styles.url} selectable testID="link-review-url">
        {displayLink(item.url)}
      </Text>
      {reason ? (
        <Text variant="caption" tone="danger" style={styles.note} testID="link-review-reason">
          {reason}
        </Text>
      ) : null}
      {elsewhere ? (
        <Text variant="caption" tone="secondary">
          {fr.siteLink.landsOn(elsewhere)}
        </Text>
      ) : null}
      {item.page_title ? (
        <Text variant="caption" tone="secondary" numberOfLines={2}>
          {fr.siteLink.pageTitle(item.page_title)}
        </Text>
      ) : null}
      {item.domain_created ? (
        <Text variant="caption" tone="secondary">
          {fr.siteLink.domainAge(fullDate.format(new Date(item.domain_created)))}
        </Text>
      ) : null}
      {item.reports > 0 ? (
        <View style={styles.reports}>
          <Text variant="label">{fr.siteLink.reportCount(item.reports)}</Text>
          {(item.report_details ?? []).slice(0, 3).map((d, i) => (
            <Text key={i} variant="caption" tone="secondary">
              « {d} »
            </Text>
          ))}
        </View>
      ) : null}
      {item.checked_at ? (
        <Text variant="caption" tone="muted">
          {fr.siteLink.checkedAt(formatMoment(item.checked_at))}
        </Text>
      ) : null}

      <PillButton
        label={fr.siteLink.openToCheck}
        variant="ghost"
        size="sm"
        icon={<ExternalLink color={colors.text} size={14} />}
        onPress={() => void Linking.openURL(item.final_url ?? item.url).catch(() => {})}
        style={styles.openBtn}
      />
      <View style={styles.actions}>
        <PillButton label={fr.siteLink.block} variant="secondary" disabled={busy} onPress={onBlock} style={styles.flex} testID="link-block" />
        <PillButton label={fr.siteLink.approve} variant="accent" loading={busy} onPress={onApprove} style={styles.flex} testID="link-approve" />
      </View>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: spacing.md, gap: spacing.xs },
  flex: { flex: 1, minWidth: 0 },
  shop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.sm },
  badge: { flexDirection: 'row' },
  url: { marginTop: spacing.xs },
  note: { fontFamily: fonts.bodyBold },
  reports: { gap: 2, marginTop: spacing.xs },
  openBtn: { alignSelf: 'flex-start', marginTop: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
});
