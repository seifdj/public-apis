import { useLocalSearchParams, useRouter } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import type { HistoryEntry, OpenTarget, UserDetail } from '@/features/admin/api';
import { ConfirmSheet } from '@/features/admin/ConfirmSheet';
import { dateTime, longDate } from '@/features/admin/format';
import { useAccountActions, useShopSponsorship, useUserDetail } from '@/features/admin/hooks';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';
import { colors, radius, spacing } from '@/theme/theme';
import { Avatar, Chip, EmptyState, GlassCard, PillButton, Screen, ScreenHeader, StatusBadge, Text, TextField } from '@/ui';
import { Ban, Clock, Gift, Megaphone, MessageCircle, Pencil, Sparkles, Store } from '@/ui/icons';

const OPENS: (OpenTarget | 'none')[] = ['none', 'studio', 'publish', 'publish_more', 'referral', 'search'];
const PLUS_DAYS = [7, 30, 365];
const SPONSOR_DAYS = [1, 3, 7];
const CREDITS = [1, 5, 10];
const SUSPEND_DAYS = [1, 7, 30];

function Card({ title, icon, hint, children, testID }: { title: string; icon: ReactNode; hint?: string; children: ReactNode; testID?: string }) {
  return (
    <GlassCard style={styles.card} padding={spacing.md} testID={testID}>
      <View style={styles.cardHead}>
        {icon}
        <Text variant="h3">{title}</Text>
      </View>
      {hint ? (
        <Text variant="caption" tone="secondary" style={styles.hint}>
          {hint}
        </Text>
      ) : null}
      {children}
    </GlassCard>
  );
}

/** Feedback under an action: what was done, or the error. */
function Outcome({ text, error }: { text: string | null; error: string | null }) {
  if (!text && !error) return null;
  return (
    <Text variant="caption" tone={error ? 'danger' : 'secondary'} style={styles.outcome} testID="account-outcome">
      {error ?? text}
    </Text>
  );
}

function historyLine(h: HistoryEntry): string {
  const d = h.details;
  const str = (k: string) => (typeof d[k] === 'string' ? (d[k] as string) : null);
  switch (h.kind) {
    case 'grant_plus':
      return typeof d.days === 'number' ? fr.accounts.give(d.days) : '';
    case 'sponsor':
      return typeof d.days === 'number' ? fr.accounts.sponsorGive(d.days) : '';
    case 'credits':
      return typeof d.amount === 'number' ? fr.accounts.creditsGiven(d.amount) : '';
    case 'message':
      return str('title') ?? '';
    case 'note':
      return str('text') ?? '';
    default:
      return str('reason') ?? '';
  }
}

function HistoryRow({ entry }: { entry: HistoryEntry }) {
  const line = historyLine(entry);
  return (
    <View style={styles.historyRow} testID="account-history-row">
      <View style={[styles.dot, entry.origin === 'moderation' && styles.dotModeration]} />
      <View style={styles.flex}>
        <Text variant="bodyStrong">{fr.accounts.kinds[entry.kind] ?? entry.kind}</Text>
        {line ? (
          <Text variant="caption" numberOfLines={3}>
            {line}
          </Text>
        ) : null}
        <Text variant="caption" tone="muted">
          {dateTime(entry.at)} · {entry.by_name ? fr.accounts.by(entry.by_name) : fr.accounts.automatic}
        </Text>
      </View>
    </View>
  );
}

function AccountView({ user }: { user: UserDetail }) {
  const router = useRouter();
  const a = useAccountActions(user.id);
  const spot = useShopSponsorship(user.id).data;
  const running = !!spot?.last?.running;
  const [done, setDone] = useState<{ key: string; text: string | null; error: string | null } | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [open, setOpen] = useState<OpenTarget | 'none'>('none');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [confirm, setConfirm] = useState<null | 'endPlus' | 'unsuspend' | { suspend: number }>(null);

  const run = (key: string, promise: Promise<unknown>, text: string, after?: () => void) =>
    promise.then(
      () => {
        setDone({ key, text, error: null });
        after?.();
      },
      (e: unknown) => setDone({ key, text: null, error: toUserMessage(e) }),
    );
  const out = (key: string) => (done?.key === key ? <Outcome text={done.text} error={done.error} /> : null);
  const staff = user.is_admin;
  const plusActive = !!user.plus?.active;
  const fromStore = plusActive && user.plus?.source === 'store';
  // fixed order: jsonb sorts its keys by length
  const figures = FIGURES.map((k) => [k, user.stats[k]] as const);

  return (
    <>
      <GlassCard padding={spacing.md} testID="account-identity">
        <View style={styles.identity}>
          <Avatar name={user.display_name} uri={user.avatar_url} size={64} />
          <View style={styles.flex}>
            <Text variant="h2" numberOfLines={1}>
              {user.display_name}
            </Text>
            <Text tone="secondary">@{user.username}</Text>
            <View style={styles.badges}>
              {plusActive ? <StatusBadge kind="plus" /> : null}
              {user.suspended_until ? <StatusBadge kind="hidden" label={fr.accounts.suspended} /> : null}
              {user.is_admin ? <StatusBadge kind="founder" label={fr.accounts.admin} /> : user.is_moderator ? <StatusBadge kind="founder" label={fr.accounts.moderator} /> : null}
            </View>
          </View>
        </View>
        <View style={styles.facts}>
          {user.city ? <Text variant="caption">{user.city}</Text> : null}
          <Text variant="caption">{fr.accounts.joined(longDate(user.created_at))}</Text>
          <Text variant="caption">{user.last_sign_in_at ? fr.accounts.lastSeen(dateTime(user.last_sign_in_at)) : fr.accounts.neverSeen}</Text>
          <Text variant="caption" tone={user.phone_verified ? 'default' : 'danger'}>
            {user.phone_verified ? fr.accounts.phoneVerified : fr.accounts.phoneNotVerified}
          </Text>
        </View>
      </GlassCard>

      <Card title={user.shop ? user.shop.name : fr.accounts.noShop} icon={<Store color={colors.primary} size={20} />} testID="account-shop">
        {user.shop ? (
          <>
            <Text variant="caption" tone="secondary">
              {[
                fr.accounts.shopStatus[user.shop.status] ?? user.shop.status,
                user.shop.is_founder ? fr.accounts.founder : null,
                `${user.shop.followers} ${fr.shop.followers}`,
                user.shop.rating_count > 0 && user.shop.rating_avg !== null ? `${user.shop.rating_avg.toFixed(1).replace('.', ',')} / 5` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            <PillButton
              label={fr.accounts.openShop}
              variant="secondary"
              size="sm"
              onPress={() => router.push({ pathname: '/shop/[slug]', params: { slug: user.shop!.slug } })}
              style={styles.topGap}
              testID="account-open-shop"
            />
          </>
        ) : null}
        <View style={styles.figures}>
          {figures.map(([k, v]) => (
            <View key={k} style={styles.figure} testID={`account-figure-${k}`}>
              <Text variant="h3">{String(v)}</Text>
              <Text variant="caption" tone="secondary" numberOfLines={2} style={styles.figureLabel}>
                {fr.accounts.figures[k]}
              </Text>
            </View>
          ))}
        </View>
      </Card>

      <Card title={fr.accounts.sections.plus} icon={<Sparkles color={colors.primary} size={20} />} hint={fromStore ? fr.accounts.plusStoreHint : undefined} testID="account-plus">
        <Text testID="account-plus-state">{plusActive && user.plus ? fr.accounts.plusUntil(longDate(user.plus.until), user.plus.source === 'store') : fr.accounts.plusNone}</Text>
        {fromStore ? null : (
          <View style={styles.row}>
            {PLUS_DAYS.map((d) => (
              <PillButton
                key={d}
                label={fr.accounts.give(d)}
                variant="secondary"
                size="sm"
                disabled={a.grantPlus.isPending}
                onPress={() => void run('plus', a.grantPlus.mutateAsync(d), fr.accounts.done)}
                style={styles.flex}
                testID={`account-plus-${d}`}
              />
            ))}
          </View>
        )}
        {plusActive && !fromStore ? <PillButton label={fr.accounts.endPlus} variant="ghost" size="sm" onPress={() => setConfirm('endPlus')} testID="account-plus-end" /> : null}
        {out('plus')}
      </Card>

      <Card title={fr.accounts.sections.sponsor} icon={<Megaphone color={colors.primary} size={20} />} hint={fr.accounts.sponsorHint} testID="account-sponsor">
        {!spot ? null : !spot.has_shop ? (
          <Text tone="secondary" testID="account-sponsor-state">
            {fr.accounts.sponsorNoShop}
          </Text>
        ) : (
          <>
            <Text testID="account-sponsor-state">
              {running && spot.last
                ? fr.accounts.sponsorRunning(spot.city ?? '', dateTime(spot.last.ends_at))
                : spot.taken_by
                  ? fr.accounts.sponsorTaken(spot.city ?? '', spot.taken_by)
                  : fr.accounts.sponsorNone(spot.city ?? '')}
            </Text>
            {spot.last ? (
              <Text variant="caption" tone="secondary" testID="account-sponsor-figures">
                {running ? '' : `${fr.accounts.sponsorEnded(dateTime(spot.last.ends_at))} `}
                {fr.accounts.sponsorFigures(spot.last.views, spot.last.visits, spot.last.new_followers)}
              </Text>
            ) : null}
            {spot.taken_by && !running ? null : (
              <View style={styles.row}>
                {SPONSOR_DAYS.map((d) => (
                  <PillButton
                    key={d}
                    label={fr.accounts.sponsorGive(d)}
                    variant="secondary"
                    size="sm"
                    disabled={a.grantSponsorship.isPending}
                    onPress={() => void run('sponsor', a.grantSponsorship.mutateAsync(d), fr.accounts.done)}
                    style={styles.flex}
                    testID={`account-sponsor-${d}`}
                  />
                ))}
              </View>
            )}
            {running ? (
              <PillButton
                label={fr.accounts.sponsorEnd}
                variant="ghost"
                size="sm"
                disabled={a.endSponsorship.isPending}
                onPress={() => void run('sponsor', a.endSponsorship.mutateAsync(), fr.accounts.done)}
                testID="account-sponsor-end"
              />
            ) : null}
          </>
        )}
        {out('sponsor')}
      </Card>

      <Card title={fr.accounts.sections.credits} icon={<Gift color={colors.primary} size={20} />} hint={fr.accounts.creditsHint} testID="account-credits">
        <View style={styles.row}>
          {CREDITS.map((n) => (
            <PillButton
              key={n}
              label={fr.accounts.giveCredits(n)}
              variant="secondary"
              size="sm"
              disabled={a.giveCredits.isPending}
              onPress={() => void run('credits', a.giveCredits.mutateAsync(n), fr.accounts.creditsGiven(n))}
              style={styles.flex}
              testID={`account-credits-${n}`}
            />
          ))}
        </View>
        {out('credits')}
      </Card>

      <Card title={fr.accounts.sections.message} icon={<MessageCircle color={colors.primary} size={20} />} hint={fr.accounts.messageHint} testID="account-message">
        <View style={styles.fields}>
          <TextField label={fr.accounts.messageTitle} value={title} onChangeText={setTitle} placeholder={fr.accounts.messageTitlePlaceholder} maxLength={60} testID="account-message-title" />
          <TextField label={fr.accounts.messageBody} value={body} onChangeText={setBody} placeholder={fr.accounts.messageBodyPlaceholder} maxLength={500} multiline testID="account-message-body" />
          <Text variant="label" tone="secondary">
            {fr.accounts.open}
          </Text>
          <View style={styles.wrap}>
            {OPENS.map((o) => (
              <Chip key={o} label={fr.accounts.opens[o]} selected={open === o} onPress={() => setOpen(o)} testID={`account-open-${o}`} />
            ))}
          </View>
          <PillButton
            label={fr.accounts.send}
            disabled={title.trim().length < 2 || body.trim().length < 2}
            loading={a.message.isPending}
            onPress={() =>
              void run('message', a.message.mutateAsync({ title: title.trim(), body: body.trim(), open: open === 'none' ? null : open }), fr.accounts.sent, () => {
                setTitle('');
                setBody('');
                setOpen('none');
              })
            }
            testID="account-message-send"
          />
        </View>
        {out('message')}
      </Card>

      <Card title={fr.accounts.sections.sanctions} icon={<Ban color={colors.danger} size={20} />} hint={staff ? fr.accounts.staffNoSanction : fr.accounts.sanctionsHint} testID="account-sanctions">
        {staff ? null : user.suspended_until ? (
          <>
            <Text variant="bodyStrong" tone="danger" testID="account-suspended-until">
              {fr.accounts.suspendedUntil(longDate(user.suspended_until))}
            </Text>
            <PillButton label={fr.accounts.unsuspend} variant="secondary" onPress={() => setConfirm('unsuspend')} style={styles.topGap} testID="account-unsuspend" />
          </>
        ) : (
          <View style={styles.fields}>
            <TextField label={fr.accounts.reason} value={reason} onChangeText={setReason} placeholder={fr.accounts.reasonPlaceholder} maxLength={500} multiline testID="account-reason" />
            <PillButton
              label={fr.accounts.warn}
              variant="secondary"
              disabled={reason.trim().length < 5}
              loading={a.sanction.isPending}
              onPress={() => void run('sanction', a.sanction.mutateAsync({ action: 'warn', reason: reason.trim() }), fr.accounts.done, () => setReason(''))}
              testID="account-warn"
            />
            <View style={styles.row}>
              {SUSPEND_DAYS.map((d) => (
                <PillButton
                  key={d}
                  label={fr.accounts.suspendFor(d)}
                  variant="ghost"
                  size="sm"
                  disabled={reason.trim().length < 5}
                  onPress={() => setConfirm({ suspend: d })}
                  style={styles.flex}
                  testID={`account-suspend-${d}`}
                />
              ))}
            </View>
          </View>
        )}
        {out('sanction')}
      </Card>

      <Card title={fr.accounts.sections.note} icon={<Pencil color={colors.primary} size={20} />} testID="account-note">
        <View style={styles.fields}>
          <TextField label={fr.accounts.sections.note} value={note} onChangeText={setNote} placeholder={fr.accounts.notePlaceholder} maxLength={500} multiline testID="account-note-input" />
          <PillButton
            label={fr.accounts.addNote}
            variant="secondary"
            disabled={note.trim().length < 2}
            loading={a.addNote.isPending}
            onPress={() => void run('note', a.addNote.mutateAsync(note.trim()), fr.accounts.done, () => setNote(''))}
            testID="account-note-add"
          />
        </View>
        {out('note')}
      </Card>

      <Card title={fr.accounts.sections.history} icon={<Clock color={colors.primary} size={20} />} testID="account-history">
        {user.history.length === 0 ? <Text tone="secondary">{fr.accounts.historyEmpty}</Text> : user.history.map((h, i) => <HistoryRow key={`${h.at}-${i}`} entry={h} />)}
      </Card>

      <ConfirmSheet
        visible={confirm === 'endPlus'}
        title={fr.accounts.endPlusTitle(user.display_name)}
        body={fr.accounts.endPlusBody}
        confirmLabel={fr.accounts.endPlus}
        danger
        loading={a.endPlus.isPending}
        onClose={() => setConfirm(null)}
        onConfirm={() => void run('plus', a.endPlus.mutateAsync(), fr.accounts.done).finally(() => setConfirm(null))}
      />
      <ConfirmSheet
        visible={confirm === 'unsuspend'}
        title={fr.accounts.unsuspendTitle}
        body={fr.accounts.unsuspendBody}
        confirmLabel={fr.accounts.unsuspend}
        loading={a.unsuspend.isPending}
        onClose={() => setConfirm(null)}
        onConfirm={() => void run('sanction', a.unsuspend.mutateAsync(''), fr.accounts.done).finally(() => setConfirm(null))}
      />
      <ConfirmSheet
        visible={typeof confirm === 'object' && confirm !== null}
        title={typeof confirm === 'object' && confirm ? fr.accounts.suspendFor(confirm.suspend) : ''}
        body={reason.trim()}
        confirmLabel={typeof confirm === 'object' && confirm ? fr.accounts.suspendFor(confirm.suspend) : ''}
        danger
        loading={a.sanction.isPending}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          if (typeof confirm !== 'object' || !confirm) return;
          void run('sanction', a.sanction.mutateAsync({ action: 'suspend', reason: reason.trim(), days: confirm.suspend }), fr.accounts.done, () => setReason('')).finally(() => setConfirm(null));
        }}
      />
    </>
  );
}

/** Fiche d'un compte : identité, boutique, chiffres, Bizz+, publications offertes, message, sanctions, note, historique. */
export default function AdminUserScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useUserDetail(id);
  return (
    <Screen>
      <ScreenHeader title={fr.accounts.detailTitle} />
      {query.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : query.isError || !query.data ? (
        <EmptyState title={fr.admin.notAllowed} description={toUserMessage(query.error)} />
      ) : (
        <AccountView user={query.data} />
      )}
    </Screen>
  );
}

const FIGURES: (keyof UserDetail['stats'])[] = ['posts_live', 'posts_total', 'posts_hidden', 'credits', 'messages_30d', 'sanctions', 'reports_open', 'reports_total'];

const styles = StyleSheet.create({
  loader: { marginTop: spacing.xxxl },
  flex: { flex: 1, minWidth: 0 },
  card: { marginTop: spacing.md },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  hint: { marginTop: spacing.xs },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  facts: { marginTop: spacing.md, gap: 2 },
  topGap: { marginTop: spacing.sm },
  figures: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: spacing.md, borderRadius: radius.md, backgroundColor: colors.soft, paddingVertical: spacing.sm },
  figure: { width: '33.33%', alignItems: 'center', paddingVertical: spacing.xs, paddingHorizontal: spacing.xs },
  figureLabel: { textAlign: 'center' },
  row: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  fields: { gap: spacing.md, marginTop: spacing.md },
  outcome: { marginTop: spacing.sm },
  historyRow: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, marginTop: spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginTop: 7 },
  dotModeration: { backgroundColor: colors.danger },
});
