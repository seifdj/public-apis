import { Image } from 'expo-image';
import { ScrollView, StyleSheet, View } from 'react-native';

import type { ReviewItem } from '@/features/moderation/api';
import { formatMoment } from '@/features/moderation/format';
import { fr } from '@/i18n/fr';
import { publicUrl } from '@/lib/media';
import { colors, fonts, radius, spacing } from '@/theme/theme';
import { Avatar, formatPrice, GlassCard, PillButton, StatusBadge, Text } from '@/ui';

export interface ReviewCardProps {
  item: ReviewItem;
  busy: boolean;
  onValidate: () => void;
  onRefuse: () => void;
}

/** A post waiting for validation: everything its buyers would see, who publishes it, and the two decisions. */
export function ReviewCard({ item, busy, onValidate, onRefuse }: ReviewCardProps) {
  return (
    <GlassCard style={styles.card} testID="review-card">
      {item.media.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos} style={styles.photoRow}>
          {item.media.map((path) => (
            <Image key={path} source={{ uri: publicUrl('post-media', path) }} style={styles.photo} contentFit="cover" transition={150} />
          ))}
        </ScrollView>
      ) : (
        <Text variant="caption" tone="secondary">
          {fr.review.noPhoto}
        </Text>
      )}

      <View style={styles.tags}>
        {item.is_showcase ? <StatusBadge kind="showcase" label={fr.review.showcase} /> : null}
        {item.was_online ? <StatusBadge kind="reserved" label={fr.review.edited} /> : null}
      </View>
      <Text variant="title">{item.title}</Text>
      <Text variant="caption" tone="secondary">
        {formatPrice(item.price_cents, item.price_mode)} · {fr.post.types[item.type]}
        {item.category ? ` · ${item.category}` : ''}
      </Text>
      {item.description ? <Text style={styles.description}>{item.description}</Text> : null}
      {item.hashtags.length > 0 ? (
        <Text variant="caption" tone="secondary">
          {item.hashtags.map((t) => `#${t}`).join('  ')}
        </Text>
      ) : null}

      {item.flagged_keyword ? (
        <Text variant="caption" tone="danger" style={styles.note} testID="review-keyword">
          {fr.review.keyword(item.flagged_keyword)}
        </Text>
      ) : null}
      {item.last_refusal ? (
        <Text variant="caption" tone="accent" style={styles.note} testID="review-refused-before">
          {fr.review.refusedBefore(item.last_refusal)}
        </Text>
      ) : null}

      <View style={styles.shop}>
        <Avatar name={item.shop.name} uri={item.shop.avatar_url} size={36} />
        <View style={styles.flex}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {item.shop.name} · {item.city} ({item.department})
          </Text>
          <Text variant="caption" tone="muted" numberOfLines={2}>
            {fr.review.author(item.author_validated, item.author_sanctions)} · {formatMoment(item.submitted_at)}
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        <PillButton label={fr.review.refuse} variant="secondary" disabled={busy} onPress={onRefuse} style={styles.flex} testID="review-refuse" />
        <PillButton label={fr.review.validate} variant="accent" loading={busy} onPress={onValidate} style={styles.flex} testID="review-validate" />
      </View>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: spacing.md },
  flex: { flex: 1, minWidth: 0 },
  photoRow: { flexGrow: 0, marginBottom: spacing.md },
  photos: { gap: spacing.sm },
  photo: { width: 128, height: 160, borderRadius: radius.sm + 2, backgroundColor: colors.tile },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.xs },
  description: { marginTop: spacing.sm },
  note: { marginTop: spacing.sm, fontFamily: fonts.bodyBold },
  shop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
});
