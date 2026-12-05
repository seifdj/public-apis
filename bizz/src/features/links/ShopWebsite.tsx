import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { openShopLink } from '@/features/links/api';
import { useReportShopLink, useShopLink } from '@/features/links/hooks';
import { LinkStatusLine } from '@/features/links/LinkStatusLine';
import { NoteSheet } from '@/features/moderation/NoteSheet';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';
import { displayLink, linkHost } from '@/lib/shopLink';
import { colors, fonts, radius, spacing } from '@/theme/theme';
import { PillButton, PressableScale, Sheet, Text } from '@/ui';
import { ChevronRight, ExternalLink, Flag, Globe, ShieldCheck } from '@/ui/icons';

/**
 * The online shop of a seller on their page. Customers only get it once the server has checked it, and
 * go through a "you are leaving" sheet that names the site, gives two safety tips and lets them report it.
 */
export function ShopWebsite({ shopId, isOwner, compact = false }: { shopId: string; isOwner: boolean; compact?: boolean }) {
  const link = useShopLink(shopId).data;
  const report = useReportShopLink();
  const [leaving, setLeaving] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (!link) return null;
  const visible = link.status === 'ok';

  const open = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const url = await openShopLink(shopId);
      setLeaving(false);
      await Linking.openURL(url);
    } catch (e) {
      setNotice(toUserMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={compact ? styles.wrapCompact : styles.wrap}>
      {compact ? (
        // shop page: a small pill on the line of the networks
        <PressableScale
          accessibilityRole="link"
          accessibilityLabel={`${fr.siteLink.row} : ${displayLink(link.url)}${visible ? `, ${fr.siteLink.verified}` : ''}`}
          disabled={!visible}
          onPress={() => setLeaving(true)}
          style={[styles.pill, !visible && styles.rowOff]}
          testID="shop-website"
        >
          <Globe color={colors.text} size={16} />
          <Text variant="label" numberOfLines={1} style={styles.pillText} testID="shop-website-host">
            {displayLink(link.url)}
          </Text>
          {visible ? <ShieldCheck color={colors.success} size={15} /> : null}
        </PressableScale>
      ) : (
        <PressableScale
          accessibilityRole="link"
          accessibilityLabel={`${fr.siteLink.row} : ${displayLink(link.url)}`}
          disabled={!visible}
          onPress={() => setLeaving(true)}
          style={[styles.row, !visible && styles.rowOff]}
          testID="shop-website"
        >
          <View style={styles.icon}>
            <Globe color={colors.text} size={18} />
          </View>
          <View style={styles.flex}>
            <Text variant="caption" tone="secondary">
              {fr.siteLink.row}
            </Text>
            <Text variant="bodyStrong" numberOfLines={1} testID="shop-website-host">
              {displayLink(link.url)}
            </Text>
          </View>
          {visible ? (
            <View style={styles.verified}>
              <ShieldCheck color={colors.success} size={14} />
              <Text variant="caption" tone="success">
                {fr.siteLink.verified}
              </Text>
              <ChevronRight color={colors.muted} size={16} />
            </View>
          ) : null}
        </PressableScale>
      )}
      {/* the owner also sees a link that is not shown yet, with why */}
      {isOwner && !visible ? <LinkStatusLine link={link} /> : null}
      {notice ? (
        <Text variant="caption" tone="secondary" testID="shop-website-notice">
          {notice}
        </Text>
      ) : null}

      <Sheet visible={leaving} onClose={() => setLeaving(false)} title={fr.siteLink.leaveTitle}>
        <View style={styles.sheet} testID="link-sheet">
          <View style={styles.hostBox}>
            <Globe color={colors.text} size={20} />
            <Text variant="title" numberOfLines={2} style={styles.flex} testID="link-host">
              {linkHost(link.url)}
            </Text>
          </View>
          <Text tone="secondary">{fr.siteLink.leaveBody}</Text>
          <Text variant="label" style={styles.tips}>
            {fr.siteLink.leaveTips}
          </Text>
          <PillButton label={fr.siteLink.open} size="lg" fullWidth loading={busy} icon={<ExternalLink color={colors.textOnPrimary} size={18} />} onPress={() => void open()} testID="link-open" />
          {!isOwner ? (
            <PillButton
              label={fr.siteLink.report}
              variant="ghost"
              fullWidth
              icon={<Flag color={colors.text} size={16} />}
              onPress={() => {
                setLeaving(false);
                setReporting(true);
              }}
              testID="link-report"
            />
          ) : null}
        </View>
      </Sheet>
      <NoteSheet
        visible={reporting}
        title={fr.siteLink.reportTitle}
        hint={fr.siteLink.reportHint}
        label={fr.siteLink.reportLabel}
        placeholder={fr.siteLink.reportPlaceholder}
        minLength={0}
        tooShort=""
        confirmLabel={fr.siteLink.report}
        danger
        onClose={() => setReporting(false)}
        onConfirm={async (details) => {
          try {
            await report.mutateAsync({ shopId, details });
            setNotice(fr.siteLink.reported);
          } catch (e) {
            throw new Error(toUserMessage(e));
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm, marginTop: spacing.md },
  wrapCompact: { flexShrink: 1, minWidth: 0, gap: spacing.xs },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingLeft: 11, paddingRight: 12, borderRadius: radius.pill, backgroundColor: colors.soft },
  pillText: { flexShrink: 1, fontFamily: fonts.bodySemibold },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.tile },
  rowOff: { opacity: 0.6 },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  flex: { flex: 1, minWidth: 0 },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sheet: { gap: spacing.md },
  hostBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.tile },
  tips: { fontFamily: fonts.bodySemibold },
});
