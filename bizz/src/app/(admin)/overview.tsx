import { useRouter } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AdminHeader } from '@/features/admin/AdminHeader';
import { useAdminOverview } from '@/features/admin/hooks';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';
import { colors, spacing } from '@/theme/theme';
import { EmptyState, formatPrice, GlassCard, ListRow, Screen, Text } from '@/ui';
import { Ban, CircleCheck, Eye, Flag, ShieldCheck } from '@/ui/icons';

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

/** 12. Admin : utilisateurs, vendeurs actifs, publications du jour, revenus du mois, puis ce qui attend une décision. */
export default function OverviewScreen() {
  const router = useRouter();
  const query = useAdminOverview();
  const o = query.data;

  return (
    <Screen withTabBar>
      <AdminHeader title={fr.admin.overview} />
      {query.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : !o ? (
        <EmptyState title={fr.admin.notAllowed} description={toUserMessage(query.error)} />
      ) : (
        <>
          <View style={styles.row}>
            <Stat testID="admin-users" value={String(o.users)} label={fr.admin.users} hint={fr.admin.usersWeek(o.users_7d)} />
            <Stat testID="admin-sellers" value={String(o.sellers_active)} label={fr.admin.sellers} hint={fr.admin.sellersOf(o.shops)} />
          </View>
          <View style={styles.row}>
            <Stat testID="admin-posts" value={String(o.posts_today)} label={fr.admin.postsToday} hint={fr.admin.postsWeek(o.posts_7d)} />
            <Stat
              testID="admin-revenue"
              value={o.revenue_month_cents === null ? '–' : formatPrice(o.revenue_month_cents, 'fixed')}
              label={fr.admin.revenue}
              hint={o.revenue_month_cents === null ? fr.admin.revenueSoon : ''}
            />
          </View>

          <GlassCard style={styles.block} padding={spacing.md} testID="admin-todo">
            <Text variant="label" tone="secondary">
              {fr.admin.toHandle}
            </Text>
            <ListRow first icon={<CircleCheck color={colors.primary} size={20} />} label={fr.admin.pendingReviews} value={String(o.pending_reviews)} onPress={() => router.push('/(moderation)/queue')} />
            <ListRow icon={<Flag color={colors.primary} size={20} />} label={fr.admin.openReports} value={String(o.open_reports)} onPress={() => router.push('/(moderation)/queue')} />
            <ListRow icon={<ShieldCheck color={colors.primary} size={20} />} label={fr.admin.pendingAppeals} value={String(o.pending_appeals)} onPress={() => router.push('/(moderation)/history')} />
            <ListRow icon={<Ban color={colors.primary} size={20} />} label={fr.admin.suspended} value={String(o.suspended)} onPress={() => router.push('/(moderation)/accounts')} />
            <ListRow icon={<Eye color={colors.primary} size={20} />} label={fr.admin.hiddenPosts} value={String(o.hidden_posts)} onPress={() => router.push('/(moderation)/accounts')} />
          </GlassCard>

          <GlassCard style={styles.block} padding={spacing.md}>
            <Text variant="label" tone="secondary">
              {fr.admin.activity}
            </Text>
            <ListRow first label={fr.admin.moderators} value={String(o.moderators)} />
            <ListRow label={fr.admin.showcaseItems} value={String(o.showcase_items)} />
            <ListRow label={fr.admin.messagesToday} value={String(o.messages_today)} />
          </GlassCard>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: spacing.xxxl },
  row: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  stat: { flex: 1 },
  block: { marginTop: spacing.sm },
});
