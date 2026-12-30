import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import type { CityLite } from '@/features/account/api';
import { CityPicker } from '@/features/account/CityPicker';
import { AdminHeader } from '@/features/admin/AdminHeader';
import type { Announcement, Audience, OpenTarget } from '@/features/admin/api';
import { ConfirmSheet } from '@/features/admin/ConfirmSheet';
import { isFuture, longDate, shortDate } from '@/features/admin/format';
import { useAnnounceActions, useAnnouncements, useAudienceCount } from '@/features/admin/hooks';
import { AnnouncementCard } from '@/features/announcements/AnnouncementBanner';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';
import { colors, spacing } from '@/theme/theme';
import { Chip, type Column, DataTable, EmptyState, GlassCard, PillButton, Screen, Text, TextField } from '@/ui';
import { Megaphone } from '@/ui/icons';
import { useDesktop } from '@/ui/useDesktop';

const AUDIENCES: Audience[] = ['all', 'sellers', 'clients', 'plus', 'department', 'city'];
const OPENS: (OpenTarget | 'none')[] = ['none', 'studio', 'publish', 'publish_more', 'referral', 'search'];
const BANNER_DAYS = [0, 3, 7, 14];

function HistoryCard({ item, onEndBanner, ending }: { item: Announcement; onEndBanner: () => void; ending: boolean }) {
  const bannerOn = isFuture(item.banner_until);
  const audience = fr.announce.audiences[item.audience as Audience] + (item.zone_label ? ` ${item.zone_label}` : '');
  return (
    <GlassCard style={styles.card} padding={spacing.md} testID="announce-history-item">
      <Text variant="bodyStrong">{item.title}</Text>
      <Text numberOfLines={3}>{item.body}</Text>
      <Text variant="caption" tone="secondary" style={styles.meta}>
        {fr.announce.line(audience, item.recipients, shortDate(item.created_at))}
        {item.sent_by_name ? ` · ${fr.accounts.by(item.sent_by_name)}` : ''}
      </Text>
      {bannerOn && item.banner_until ? (
        <View style={styles.bannerRow}>
          <Text variant="caption" style={styles.flex}>
            {fr.announce.bannerUntil(longDate(item.banner_until))}, {fr.announce.dismissed(item.dismissed)}
          </Text>
          <PillButton label={fr.announce.endBanner} variant="ghost" size="sm" loading={ending} onPress={onEndBanner} testID="announce-end-banner" />
        </View>
      ) : null}
    </GlassCard>
  );
}

/** Annonces : un message à un groupe (notification + push), et en option une bannière dans l'app. */
export default function AnnounceScreen() {
  const [audience, setAudience] = useState<Audience>('all');
  const [department, setDepartment] = useState('');
  const [city, setCity] = useState<CityLite | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [open, setOpen] = useState<OpenTarget | 'none'>('none');
  const [bannerDays, setBannerDays] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<{ text: string | null; error: string | null } | null>(null);
  const history = useAnnouncements();
  const { send, endBanner } = useAnnounceActions();
  const desktop = useDesktop();
  // a computer screen: the announcements already sent as a table
  const columns: Column<Announcement>[] = [
    { key: 'when', title: fr.announce.columns.when, width: 120, render: (a) => <Text tone="secondary">{shortDate(a.created_at)}</Text> },
    {
      key: 'message',
      title: fr.announce.columns.message,
      flex: 3,
      render: (a) => (
        <View>
          <Text variant="bodyStrong" numberOfLines={1}>
            {a.title}
          </Text>
          <Text variant="caption" tone="secondary" numberOfLines={2}>
            {a.body}
          </Text>
        </View>
      ),
    },
    { key: 'audience', title: fr.announce.columns.audience, flex: 1, render: (a) => fr.announce.audiences[a.audience as Audience] + (a.zone_label ? ` ${a.zone_label}` : '') },
    { key: 'recipients', title: fr.announce.columns.recipients, width: 110, render: (a) => String(a.recipients) },
    { key: 'by', title: fr.announce.columns.by, width: 120, render: (a) => a.sent_by_name ?? '–' },
    {
      key: 'banner',
      title: fr.announce.columns.banner,
      flex: 2,
      render: (a) =>
        isFuture(a.banner_until) && a.banner_until ? (
          <View style={styles.bannerCell}>
            <Text variant="caption" style={styles.flex} numberOfLines={2}>
              {fr.announce.bannerUntil(longDate(a.banner_until))}, {fr.announce.dismissed(a.dismissed)}
            </Text>
            <PillButton label={fr.announce.endBanner} variant="secondary" size="sm" loading={endBanner.isPending && endBanner.variables === a.id} onPress={() => endBanner.mutate(a.id)} testID="announce-end-banner" />
          </View>
        ) : (
          <Text tone="secondary">–</Text>
        ),
    },
  ];

  const zone = audience === 'department' ? department.trim() || null : audience === 'city' ? (city ? String(city.id) : null) : null;
  const zoneReady = (audience !== 'department' && audience !== 'city') || !!zone;
  const count = useAudienceCount(audience, zone, zoneReady);
  const recipients = count.data ?? 0;
  const canSend = zoneReady && recipients > 0 && title.trim().length >= 2 && body.trim().length >= 2;

  const submit = () =>
    send
      .mutateAsync({ audience, zone, title: title.trim(), body: body.trim(), open: open === 'none' ? null : open, bannerDays })
      .then(
        (n) => {
          setResult({ text: fr.announce.sent(n), error: null });
          setTitle('');
          setBody('');
          setOpen('none');
          setBannerDays(0);
        },
        (e: unknown) => setResult({ text: null, error: toUserMessage(e) }),
      )
      .finally(() => setConfirming(false));

  return (
    <Screen withTabBar>
      <AdminHeader title={fr.announce.title} />
      <GlassCard padding={spacing.md} style={desktop ? styles.composeWide : undefined} testID="announce-compose">
        <View style={styles.head}>
          <Megaphone color={colors.primary} size={20} />
          <Text variant="h3">{fr.announce.compose}</Text>
        </View>
        <Text variant="caption" tone="secondary" style={styles.hint}>
          {fr.announce.hint}
        </Text>

        <Text variant="label" tone="secondary" style={styles.label}>
          {fr.announce.audience}
        </Text>
        <View style={styles.wrap}>
          {AUDIENCES.map((a) => (
            <Chip key={a} label={fr.announce.audiences[a]} selected={audience === a} onPress={() => setAudience(a)} testID={`announce-audience-${a}`} />
          ))}
        </View>
        {audience === 'department' ? (
          <View style={styles.field}>
            <TextField
              label={fr.announce.department}
              value={department}
              onChangeText={(t) =>
                setDepartment(
                  t
                    .replace(/[^0-9a-zA-Z]/g, '')
                    .slice(0, 3)
                    .toUpperCase(),
                )
              }
              placeholder={fr.announce.departmentPlaceholder}
              autoCapitalize="characters"
              testID="announce-department"
            />
          </View>
        ) : null}
        {audience === 'city' ? (
          <View style={styles.field}>
            <CityPicker label={fr.announce.city} value={city} onChange={setCity} />
          </View>
        ) : null}
        <Text variant="bodyStrong" style={styles.count} testID="announce-count">
          {!zoneReady ? '' : count.isPending ? '…' : fr.announce.recipients(recipients)}
        </Text>

        <View style={styles.field}>
          <TextField label={fr.announce.titleLabel} value={title} onChangeText={setTitle} placeholder={fr.announce.titlePlaceholder} maxLength={60} testID="announce-title" />
        </View>
        <View style={styles.field}>
          <TextField label={fr.announce.bodyLabel} value={body} onChangeText={setBody} placeholder={fr.announce.bodyPlaceholder} maxLength={500} multiline testID="announce-body" />
        </View>

        <Text variant="label" tone="secondary" style={styles.label}>
          {fr.accounts.open}
        </Text>
        <View style={styles.wrap}>
          {OPENS.map((o) => (
            <Chip key={o} label={fr.accounts.opens[o]} selected={open === o} onPress={() => setOpen(o)} testID={`announce-open-${o}`} />
          ))}
        </View>

        <Text variant="label" tone="secondary" style={styles.label}>
          {fr.announce.banner}
        </Text>
        <View style={styles.wrap}>
          {BANNER_DAYS.map((d) => (
            <Chip key={d} label={fr.announce.bannerDays[d] ?? String(d)} selected={bannerDays === d} onPress={() => setBannerDays(d)} testID={`announce-banner-${d}`} />
          ))}
        </View>

        {title.trim() || body.trim() ? (
          <>
            <Text variant="label" tone="secondary" style={styles.label}>
              {fr.announce.preview}
            </Text>
            <AnnouncementCard item={{ title: title.trim(), body: body.trim(), open: open === 'none' ? null : open }} />
          </>
        ) : null}

        <PillButton label={fr.announce.send(recipients)} variant="accent" fullWidth disabled={!canSend} onPress={() => setConfirming(true)} style={styles.send} testID="announce-send" />
        <Text variant="caption" tone="muted" align="center" style={styles.hint}>
          {fr.announce.limit}
        </Text>
        {result ? (
          <Text variant="bodyStrong" tone={result.error ? 'danger' : 'default'} align="center" style={styles.hint} testID="announce-result">
            {result.error ?? result.text}
          </Text>
        ) : null}
      </GlassCard>

      <Text variant="h3" style={styles.historyTitle}>
        {fr.announce.history}
      </Text>
      {history.isPending ? (
        <ActivityIndicator color={colors.primary} />
      ) : history.isError ? (
        <EmptyState title={fr.admin.notAllowed} description={toUserMessage(history.error)} />
      ) : (history.data ?? []).length === 0 ? (
        <Text tone="secondary">{fr.announce.historyEmpty}</Text>
      ) : desktop ? (
        <DataTable columns={columns} rows={history.data ?? []} rowKey={(a) => a.id} rowHeight={64} rowTestID="announce-history-item" testID="announce-table" />
      ) : (
        (history.data ?? []).map((item) => <HistoryCard key={item.id} item={item} ending={endBanner.isPending && endBanner.variables === item.id} onEndBanner={() => endBanner.mutate(item.id)} />)
      )}

      <ConfirmSheet
        visible={confirming}
        title={fr.announce.confirmTitle(recipients)}
        body={fr.announce.confirmBody}
        confirmLabel={fr.announce.send(recipients)}
        loading={send.isPending}
        onClose={() => setConfirming(false)}
        onConfirm={() => void submit()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  hint: { marginTop: spacing.xs },
  label: { marginTop: spacing.lg, marginBottom: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  field: { marginTop: spacing.md },
  count: { marginTop: spacing.md },
  send: { marginTop: spacing.xl },
  historyTitle: { marginTop: spacing.xl, marginBottom: spacing.sm },
  card: { marginBottom: spacing.sm },
  meta: { marginTop: spacing.xs },
  // a form reads badly across a whole computer screen
  composeWide: { maxWidth: 640 },
  bannerCell: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  bannerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
});
