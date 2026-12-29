import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AdminHeader } from '@/features/admin/AdminHeader';
import type { SearchStat } from '@/features/admin/api';
import { useAdminOverview, useSearchStats } from '@/features/admin/hooks';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';
import { colors, spacing } from '@/theme/theme';
import { EmptyState, formatPrice, GlassCard, ListRow, LoadingShapes, Screen, Text } from '@/ui';
import { Ban, CircleCheck, Eye, Flag, ShieldCheck } from '@/ui/icons';
import { useDesktop } from '@/ui/useDesktop';

function Stat({ value, label, hint, testID }: { value: string; label: string; hint: string; testID: string }) {
  return (
    <GlassCard style={styles.stat} padding={spacing.md} testID={testID}>
      <Text variant="h1">{value}</Text>
      <Text variant="label" tone="secondary">
        {label}
      </Text>
      <Text variant="caption" tone="secondary" numberOfLines={2}>
        {hint}
      </Text>
    </GlassCard>
  );
}

/** One list of searched words with how many times each was typed. */
function SearchList({ title, rows, count, empty, testID }: { title: string; rows: SearchStat[]; count: (row: SearchStat) => number; empty: string; testID: string }) {
  return (
    <View style={[styles.searchList, styles.flex]} testID={testID}>
      <Text variant="bodyStrong">{title}</Text>
      {rows.length === 0 ? (
        <Text variant="caption" tone="secondary">
          {empty}
        </Text>
      ) : (
        rows.map((row, i) => <ListRow key={row.query} first={i === 0} label={row.query} value={fr.admin.searchTimes(count(row))} />)
      )}
    </View>
  );
}

/** 12. Admin : utilisateurs, vendeurs actifs, publications du jour, revenus du mois, puis ce qui attend une décision. */
export default function OverviewScreen() {
  const router = useRouter();
  const desktop = useDesktop();
  const query = useAdminOverview();
  const o = query.data;
  const searchStats = useSearchStats();
  const searches = searchStats.data ?? [];
  const noSearch = searchStats.isPending ? fr.common.loading : fr.admin.searchesNone;
  const topSearches = searches.slice(0, 8);
  const missing = searches
    .filter((s) => s.no_result > 0)
    .sort((a, b) => b.no_result - a.no_result)
    .slice(0, 8);

  return (
    <Screen withTabBar>
      <AdminHeader title={fr.admin.overview} />
      {query.isPending ? (
        <LoadingShapes kind="cards" />
      ) : !o ? (
        <EmptyState title={fr.admin.notAllowed} description={toUserMessage(query.error)} />
      ) : (
        <>
          {/* a computer screen: the four figures on one line, then the lists two by two */}
          <View style={desktop ? styles.statsWide : undefined}>
            <View style={[styles.row, desktop && styles.flex]}>
              <Stat testID="admin-users" value={String(o.users)} label={fr.admin.users} hint={fr.admin.usersWeek(o.users_7d)} />
              <Stat testID="admin-sellers" value={String(o.sellers_active)} label={fr.admin.sellers} hint={fr.admin.sellersOf(o.shops)} />
            </View>
            <View style={[styles.row, desktop && styles.flex]}>
              <Stat testID="admin-posts" value={String(o.posts_today)} label={fr.admin.postsToday} hint={fr.admin.postsWeek(o.posts_7d)} />
              <Stat
                testID="admin-revenue"
                value={o.revenue_month_cents === null ? '–' : formatPrice(o.revenue_month_cents, 'fixed')}
                label={fr.admin.revenue}
                hint={o.revenue_month_cents === null ? fr.admin.revenueSoon : ''}
              />
            </View>
          </View>

          <View style={desktop ? styles.columns : undefined}>
            <GlassCard style={desktop ? styles.blockWide : styles.block} padding={spacing.md} testID="admin-todo">
              <Text variant="label" tone="secondary">
                {fr.admin.toHandle}
              </Text>
              <ListRow first icon={<CircleCheck color={colors.primary} size={20} />} label={fr.admin.pendingReviews} value={String(o.pending_reviews)} onPress={() => router.push('/(moderation)/queue')} />
              <ListRow icon={<Flag color={colors.primary} size={20} />} label={fr.admin.openReports} value={String(o.open_reports)} onPress={() => router.push('/(moderation)/queue')} />
              <ListRow icon={<ShieldCheck color={colors.primary} size={20} />} label={fr.admin.pendingAppeals} value={String(o.pending_appeals)} onPress={() => router.push('/(moderation)/history')} />
              <ListRow icon={<Ban color={colors.primary} size={20} />} label={fr.admin.suspended} value={String(o.suspended)} onPress={() => router.push('/(moderation)/accounts')} />
              <ListRow icon={<Eye color={colors.primary} size={20} />} label={fr.admin.hiddenPosts} value={String(o.hidden_posts)} onPress={() => router.push('/(moderation)/accounts')} />
            </GlassCard>

            <GlassCard style={desktop ? styles.blockWide : styles.block} padding={spacing.md}>
              <Text variant="label" tone="secondary">
                {fr.admin.activity}
              </Text>
              <ListRow first label={fr.admin.moderators} value={String(o.moderators)} />
              <ListRow label={fr.admin.showcaseItems} value={String(o.showcase_items)} />
              <ListRow label={fr.admin.messagesToday} value={String(o.messages_today)} />
            </GlassCard>
          </View>

          <GlassCard style={styles.block} padding={spacing.md} testID="admin-searches">
            <Text variant="label" tone="secondary">
              {fr.admin.searches}
            </Text>
            <Text variant="caption" tone="secondary">
              {fr.admin.searchesHint}
            </Text>
            <View style={desktop ? styles.columns : undefined}>
              <SearchList testID="admin-searches-top" title={fr.admin.searchesTop} rows={topSearches} count={(s) => s.searches} empty={noSearch} />
              <SearchList testID="admin-searches-missing" title={fr.admin.searchesMissing} rows={missing} count={(s) => s.no_result} empty={searches.length === 0 ? noSearch : fr.admin.searchesNoMissing} />
            </View>
          </GlassCard>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  stat: { flex: 1 },
  flex: { flex: 1 },
  statsWide: { flexDirection: 'row', gap: spacing.sm },
  columns: { flexDirection: 'row', gap: spacing.lg, alignItems: 'flex-start' },
  block: { marginTop: spacing.sm },
  blockWide: { marginTop: spacing.sm, flex: 1 },
  searchList: { marginTop: spacing.md },
});
