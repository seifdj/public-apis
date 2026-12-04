import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AnnouncementBanner } from '@/features/announcements/AnnouncementBanner';
import { useMyShop, useSwitchMode } from '@/features/account/hooks';
import { effectiveStatus } from '@/features/posts/api';
import { SuspensionBanner } from '@/features/moderation/SuspensionBanner';
import { useAllowance } from '@/features/posts/hooks';
import { QuotaCard } from '@/features/posts/QuotaCard';
import { type DashboardPost, trend } from '@/features/seller/api';
import { useDashboard } from '@/features/seller/hooks';
import { ViewsChart } from '@/features/seller/ViewsChart';
import { fr } from '@/i18n/fr';
import { publicUrl } from '@/lib/media';
import { colors, radius, spacing, tintAt } from '@/theme/theme';
import { Avatar, CutShape, EmptyState, formatPrice, GlassCard, PillButton, PressableScale, Screen, StatusBadge, Text } from '@/ui';
import { LayoutGrid, Search } from '@/ui/icons';

function Stat({ value, label, hint, tint, testID }: { value: string; label: string; hint?: string | null; tint: string; testID?: string }) {
  return (
    <GlassCard style={styles.stat} padding={spacing.md} color={tint} testID={testID}>
      <Text variant="h1">{value}</Text>
      <Text variant="label">{label}</Text>
      {hint ? (
        <Text variant="caption" tone="success" style={styles.hint} numberOfLines={2}>
          {hint}
        </Text>
      ) : null}
    </GlassCard>
  );
}

/** One of my posts in the dashboard: thumbnail, title, status, and its numbers of the week. */
function TopPost({ post, first, onPress }: { post: DashboardPost; first: boolean; onPress: () => void }) {
  const status = effectiveStatus({ status: post.status, expires_at: post.expires_at, visibility: 'visible' });
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${post.title}, ${fr.seller.views(post.views_7d)}`}
      onPress={onPress}
      haptic="none"
      pressedScale={0.98}
      style={[styles.post, !first && styles.divider]}
      testID="top-post"
    >
      {post.cover_path ? <Image source={{ uri: publicUrl('post-media', post.cover_path) }} style={styles.thumb} contentFit="cover" transition={150} /> : <View style={styles.thumb} />}
      <View style={styles.flex}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {post.title}
        </Text>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {fr.seller.views(post.views_7d)} · {post.likes_count} {fr.seller.statLikes}
          {post.requests > 0 ? ` · ${fr.seller.requests(post.requests)}` : ''}
        </Text>
      </View>
      {status === 'available' ? <Text variant="price">{formatPrice(post.price_cents, post.price_mode)}</Text> : <StatusBadge kind={status} />}
    </PressableScale>
  );
}

/** 8. Espace vendeur : bouton « Mode recherche » en tête, quota du jour, demandes à traiter, chiffres de la semaine, vues par jour, publications classées par vues. */
export default function DashboardScreen() {
  const router = useRouter();
  const shop = useMyShop().data;
  const switchMode = useSwitchMode();
  const allowance = useAllowance().data;
  const dashboard = useDashboard();
  const stats = dashboard.data;
  const viewsTrend = stats ? trend(stats.views_7d, stats.views_prev_7d) : null;

  return (
    <Screen withTabBar>
      <View style={styles.header}>
        <Avatar name={shop?.name ?? ''} uri={shop?.avatar_url} />
        <View style={styles.identity}>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {fr.modes.sellerSpace}
          </Text>
          <Text variant="h3" numberOfLines={1}>
            {shop?.name ?? ''}
          </Text>
        </View>
        <PillButton
          label={fr.profile.clientMode}
          size="sm"
          icon={<Search color={colors.textOnPrimary} size={15} strokeWidth={2.6} />}
          loading={switchMode.isPending}
          onPress={() => switchMode.mutate('client', { onSuccess: () => router.replace('/(client)/feed') })}
          testID="switch-client-header"
        />
      </View>

      <View style={styles.block}>
        <SuspensionBanner style={styles.banner} />
        <AnnouncementBanner style={styles.banner} />
        <QuotaCard allowance={allowance} onPublish={() => router.push('/publish')} onPublishMore={() => router.push('/publish-more')} />
      </View>

      {stats && stats.pending_requests > 0 ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`${fr.seller.pendingTitle(stats.pending_requests)}. ${fr.seller.answer}`}
          onPress={() => router.push('/(seller)/messages')}
          style={styles.pending}
          testID="pending-requests"
        >
          <CutShape color={colors.accent} cut="lg" radius={radius.md} />
          <View style={styles.flex}>
            <Text variant="h3" style={styles.onAccent}>
              {fr.seller.pendingTitle(stats.pending_requests)}
            </Text>
            <Text variant="caption" style={styles.onAccent}>
              {fr.seller.pendingBody}
            </Text>
          </View>
          <View style={styles.answer}>
            <CutShape color={colors.text} cut="sm" />
            <Text variant="button" tone="onPrimary">
              {fr.seller.answer}
            </Text>
          </View>
        </PressableScale>
      ) : null}

      <View style={styles.stats}>
        <Stat tint={tintAt(0)} testID="stat-views" value={String(stats?.views_7d ?? 0)} label={fr.seller.statsViews} hint={viewsTrend ? fr.seller.vsLastWeek(viewsTrend) : null} />
        <Stat tint={tintAt(2)} testID="stat-messages" value={String(stats?.messages_7d ?? 0)} label={fr.seller.statsMessages} />
        <Stat
          tint={tintAt(1)}
          testID="stat-followers"
          value={String(stats?.followers ?? shop?.followers_count ?? 0)}
          label={fr.seller.statsFollowers}
          hint={stats && stats.new_followers_7d > 0 ? fr.seller.gained(stats.new_followers_7d) : null}
        />
      </View>

      {stats ? (
        <GlassCard style={styles.block}>
          <Text variant="h3">{fr.seller.chartTitle}</Text>
          <ViewsChart days={stats.days} />
        </GlassCard>
      ) : dashboard.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.block} />
      ) : null}

      {stats && stats.top_posts.length > 0 ? (
        <GlassCard style={styles.block}>
          <View style={styles.sectionHeader}>
            <Text variant="h3">{fr.seller.topPosts}</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push('/(seller)/posts')} hitSlop={10}>
              <Text variant="button" style={styles.link}>
                {fr.common.seeAll}
              </Text>
            </Pressable>
          </View>
          {stats.top_posts.map((post, i) => (
            <TopPost key={post.id} post={post} first={i === 0} onPress={() => router.push({ pathname: '/post/[id]', params: { id: post.id } })} />
          ))}
        </GlassCard>
      ) : stats ? (
        <EmptyState icon={<LayoutGrid color={colors.primary} size={28} />} title={fr.seller.noPosts.title} description={fr.seller.noPosts.body} actionLabel={fr.nav.publish} onAction={() => router.push('/publish')} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  // the name gives way to the switch button: it is cut with an ellipsis, never pushed under it
  identity: { flex: 1, minWidth: 0 },
  block: { marginTop: spacing.lg },
  banner: { marginBottom: spacing.lg },
  pending: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.lg, padding: spacing.lg },
  onAccent: { color: colors.textOnAccent },
  answer: { paddingLeft: spacing.md, paddingRight: spacing.lg, minHeight: 38, justifyContent: 'center' },
  stats: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  stat: { flex: 1 },
  hint: { marginTop: 2, fontSize: 11, lineHeight: 14 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.xs },
  link: { textDecorationLine: 'underline' },
  post: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  thumb: { width: 48, height: 60, borderRadius: radius.sm, backgroundColor: colors.tile },
});
