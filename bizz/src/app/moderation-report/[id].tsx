import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { useSignedPhoto } from '@/features/messages/hooks';
import type { Decision, QueueItem } from '@/features/moderation/api';
import { DecisionSheet } from '@/features/moderation/DecisionSheet';
import { formatMoment } from '@/features/moderation/format';
import { useModerate, useModerationQueue } from '@/features/moderation/hooks';
import { DecisionButtons, QueueTags, queueTitle } from '@/features/moderation/QueueCard';
import { Stars } from '@/features/reviews/Stars';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';
import { publicUrl } from '@/lib/media';
import { colors, radius, spacing } from '@/theme/theme';
import { Avatar, EmptyState, formatPrice, GlassCard, ListRow, Screen, ScreenHeader, Text } from '@/ui';
import { CircleCheck } from '@/ui/icons';

/** The reported content itself. A reported photo of a conversation is readable by the moderators of the zone while the report is open. */
function Content({ item }: { item: QueueItem }) {
  const photo = useSignedPhoto(item.message?.media_path ?? null).data;
  if (item.target_type === 'post' && item.post) {
    return (
      <GlassCard testID="report-content">
        {item.post.media.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos} style={styles.photoRow}>
            {item.post.media.map((path) => (
              <Image key={path} source={{ uri: publicUrl('post-media', path) }} style={styles.photo} contentFit="cover" transition={150} />
            ))}
          </ScrollView>
        ) : null}
        <Text variant="title">{item.post.title}</Text>
        <Text variant="bodyStrong" tone="accent">
          {formatPrice(item.post.price_cents, item.post.price_mode)}
        </Text>
        {item.post.description ? <Text style={styles.gap}>{item.post.description}</Text> : null}
      </GlassCard>
    );
  }
  if (item.target_type === 'message' && item.message) {
    return (
      <GlassCard testID="report-content">
        <Text variant="label" tone="secondary">
          {fr.moderation.reportedMessage}
          {item.user ? ` · ${fr.moderation.sentBy(item.user.name)}` : ''}
        </Text>
        {item.message.body ? <Text style={styles.gap}>{item.message.body}</Text> : null}
        {item.message.media_path ? photo ? <Image source={{ uri: photo }} style={styles.messagePhoto} contentFit="cover" transition={150} /> : <Text tone="secondary">{fr.moderation.reportedPhoto}</Text> : null}
        <Text variant="caption" tone="muted" style={styles.gap}>
          {formatMoment(item.message.created_at)}
        </Text>
      </GlassCard>
    );
  }
  if (item.target_type === 'review' && item.review) {
    return (
      <GlassCard testID="report-content">
        <Text variant="label" tone="secondary">
          {fr.moderation.reportedReview}
          {item.user ? ` · ${fr.moderation.reviewBy(item.user.name)}` : ''}
        </Text>
        <View style={styles.gap}>
          <Stars value={item.review.rating} />
        </View>
        <Text style={styles.gap}>{item.review.body ?? fr.reviews.noComment}</Text>
        <Text variant="caption" tone="muted" style={styles.gap}>
          {formatMoment(item.review.created_at)}
        </Text>
      </GlassCard>
    );
  }
  return (
    <GlassCard testID="report-content">
      <Text variant="label" tone="secondary">
        {fr.moderation.reportedShop}
      </Text>
      <Text variant="title" style={styles.gap}>
        {item.shop?.name ?? ''}
      </Text>
    </GlassCard>
  );
}

/** Détail d'un signalement : contenu, boutique, tous les signalements groupés, décisions déjà prises sur le compte, puis la décision. */
export default function ModerationReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const query = useModerationQueue();
  const act = useModerate();
  const [decision, setDecision] = useState<Decision | null>(null);
  const item = (query.data ?? []).find((i) => i.report_id === id || i.reports.some((r) => r.id === id));

  if (query.isPending) {
    return (
      <Screen>
        <ScreenHeader title={fr.moderation.detailTitle} />
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      </Screen>
    );
  }
  if (!item) {
    return (
      <Screen>
        <ScreenHeader title={fr.moderation.detailTitle} />
        <EmptyState icon={<CircleCheck color={colors.success} size={28} />} title={fr.moderation.gone.title} description={fr.moderation.gone.body} />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader title={fr.moderation.detailTitle} />
      <Content item={item} />
      <QueueTags item={item} />

      {item.shop ? (
        <GlassCard style={styles.block} padding={spacing.md}>
          <ListRow
            first
            icon={<Avatar name={item.shop.name} uri={item.shop.avatar_url} size={36} />}
            label={item.shop.name}
            value={item.city ? `${item.city} (${item.department})` : undefined}
            onPress={() => router.push({ pathname: '/shop/[slug]', params: { slug: item.shop!.slug } })}
          />
        </GlassCard>
      ) : null}

      <GlassCard style={styles.block} testID="report-list">
        <Text variant="label" tone="secondary">
          {fr.moderation.reportsTitle} · {item.count}
        </Text>
        {item.reports.map((r) => (
          <View key={r.id} style={styles.report}>
            <Text variant="bodyStrong">{fr.report.reasons[r.reason]}</Text>
            {r.details ? <Text>{r.details}</Text> : null}
            <Text variant="caption" tone="muted">
              {r.reporter ?? fr.moderation.automatic} · {formatMoment(r.created_at)}
            </Text>
          </View>
        ))}
      </GlassCard>

      <GlassCard style={styles.block} testID="report-past">
        <Text variant="label" tone="secondary">
          {fr.moderation.pastTitle}
        </Text>
        {item.past_actions.length === 0 ? (
          <Text tone="secondary" style={styles.gap}>
            {fr.moderation.pastNone}
          </Text>
        ) : (
          item.past_actions.map((a, i) => (
            <View key={i} style={styles.report}>
              <Text variant="bodyStrong">
                {fr.moderation.actions[a.action]}
                {a.reverted ? ` · ${fr.moderation.lifted}` : ''}
              </Text>
              <Text>{a.reason}</Text>
              <Text variant="caption" tone="muted">
                {formatMoment(a.created_at)}
                {a.appeal_status !== 'none' ? ` · ${fr.moderation.appeal[a.appeal_status]}` : ''}
              </Text>
            </View>
          ))
        )}
      </GlassCard>

      <View style={styles.block}>
        <Text variant="label" tone="secondary">
          {fr.moderation.decide} · {queueTitle(item)}
        </Text>
        <DecisionButtons item={item} onDecide={setDecision} />
      </View>

      <DecisionSheet
        decision={decision}
        onClose={() => setDecision(null)}
        onConfirm={async (reason, days) => {
          if (!decision) return;
          try {
            await act.mutateAsync({ reportId: item.report_id, action: decision, reason, days });
          } catch (e) {
            throw new Error(toUserMessage(e));
          }
          router.back();
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: spacing.xxxl },
  block: { marginTop: spacing.lg },
  gap: { marginTop: spacing.xs },
  photoRow: { marginBottom: spacing.md, flexGrow: 0 },
  photos: { gap: spacing.sm },
  photo: { width: 132, height: 165, borderRadius: radius.sm + 2, backgroundColor: colors.tile },
  messagePhoto: { width: 200, height: 250, borderRadius: radius.md, backgroundColor: colors.tile, marginTop: spacing.sm },
  report: { marginTop: spacing.md, gap: 2 },
});
