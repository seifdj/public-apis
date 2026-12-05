import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { type Decision, decisionsFor, type QueueItem } from '@/features/moderation/api';
import { isFuture } from '@/features/moderation/format';
import { fr } from '@/i18n/fr';
import { publicUrl } from '@/lib/media';
import { colors, fonts, media, radius, spacing } from '@/theme/theme';
import { Avatar, formatPrice, GlassCard, PillButton, PressableScale, StatusBadge, Text } from '@/ui';
import { Flag, Images, MessageCircle, Star } from '@/ui/icons';

/** What was reported, in one line. */
export function queueTitle(item: QueueItem): string {
  if (item.target_type === 'post') return item.post?.title ?? fr.post.notFound;
  if (item.target_type === 'message') return item.message?.body ?? fr.moderation.reportedPhoto;
  if (item.target_type === 'review') return item.review?.body ?? fr.reviews.noComment;
  return item.shop?.name ?? fr.moderation.reportedShop;
}

export function QueueThumb({ item, size = 64 }: { item: QueueItem; size?: number }) {
  const cover = item.post?.media[0];
  const box = { width: size, height: Math.round(size / media.aspect) };
  if (item.target_type === 'post' && cover) return <Image source={{ uri: publicUrl('post-media', cover) }} style={[styles.thumb, box]} contentFit="cover" transition={150} />;
  if (item.target_type === 'shop') return <Avatar name={item.shop?.name ?? ''} uri={item.shop?.avatar_url} size={size} />;
  if (item.target_type === 'review') {
    return (
      <View style={[styles.thumb, styles.thumbIcon, box]}>
        <Star color={colors.accentText} fill={colors.accent} size={20} />
        <Text variant="label">{item.review?.rating ?? ''} / 5</Text>
      </View>
    );
  }
  return <View style={[styles.thumb, styles.thumbIcon, box]}>{item.message?.media_path ? <Images color={colors.textSecondary} size={22} /> : <MessageCircle color={colors.textSecondary} size={22} />}</View>;
}

/** Small tags that change how a report is read: automatic flag, already hidden, account already suspended. */
export function QueueTags({ item }: { item: QueueItem }) {
  const hidden = item.post?.visibility === 'hidden_by_moderation' || item.message?.visibility === 'hidden_by_moderation' || item.review?.visibility === 'hidden_by_moderation';
  const suspended = isFuture(item.user?.suspended_until);
  if (!item.has_flag && !hidden && !suspended) return null;
  return (
    <View style={styles.tags}>
      {item.has_flag ? <StatusBadge kind="reserved" label={fr.moderation.flag} /> : null}
      {hidden ? <StatusBadge kind="hidden" label={fr.moderation.alreadyHidden} /> : null}
      {suspended ? <StatusBadge kind="hidden" label={fr.moderation.suspendedNow} /> : null}
    </View>
  );
}

const variants: Record<Decision, 'secondary' | 'primary' | 'danger'> = { ignore: 'secondary', warn: 'primary', hide_post: 'primary', delete_message: 'primary', hide_review: 'primary', suspend_shop: 'danger' };

/** The decisions offered for a reported content: Ignorer / Masquer (or Avertir) / Suspendre. */
export function DecisionButtons({ item, onDecide }: { item: QueueItem; onDecide: (decision: Decision) => void }) {
  return (
    <View style={styles.actions}>
      {decisionsFor(item.target_type).map((d) => (
        <PillButton key={d} label={fr.moderation.decisions[d]} variant={variants[d]} size="sm" onPress={() => onDecide(d)} style={styles.flex} testID={`decide-${d}`} />
      ))}
    </View>
  );
}

/** Card of the moderation queue: the content, who it belongs to, how many reports and why, and the three decisions. */
export function QueueCard({ item, onOpen, onDecide }: { item: QueueItem; onOpen: () => void; onDecide: (decision: Decision) => void }) {
  const who =
    item.target_type === 'message' && item.user
      ? fr.moderation.sentBy(item.user.name)
      : item.target_type === 'review' && item.user
        ? `${fr.moderation.reviewBy(item.user.name)} · ${item.shop?.name ?? ''}`
        : (item.shop?.name ?? '');
  return (
    <GlassCard style={styles.card} testID="queue-card">
      <PressableScale accessibilityRole="button" accessibilityLabel={`${queueTitle(item)}. ${fr.moderation.open}`} onPress={onOpen} haptic="none" pressedScale={0.98} style={styles.head} testID="queue-open">
        <QueueThumb item={item} />
        <View style={styles.body}>
          <Text variant="bodyStrong" numberOfLines={2}>
            {queueTitle(item)}
          </Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {who}
            {item.city ? ` · ${item.city} (${item.department})` : ''}
            {item.post ? ` · ${formatPrice(item.post.price_cents, item.post.price_mode)}` : ''}
          </Text>
          <View style={styles.reports}>
            <Flag color={colors.accentText} size={14} strokeWidth={2.4} />
            <Text variant="caption" tone="accent" style={styles.count}>
              {fr.moderation.reportsCount(item.count)}
            </Text>
          </View>
          <Text variant="caption" tone="secondary" numberOfLines={2}>
            {item.reasons.map((r) => fr.report.reasons[r]).join(' · ')}
          </Text>
          <QueueTags item={item} />
        </View>
      </PressableScale>
      <DecisionButtons item={item} onDecide={onDecide} />
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: spacing.md },
  head: { flexDirection: 'row', gap: spacing.md },
  body: { flex: 1, gap: 3 },
  thumb: { borderRadius: radius.sm + 2, backgroundColor: colors.tile },
  thumbIcon: { alignItems: 'center', justifyContent: 'center' },
  reports: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  count: { fontFamily: fonts.bodyBold },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  flex: { flex: 1 },
});
