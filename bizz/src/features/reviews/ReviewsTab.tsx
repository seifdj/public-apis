import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import type { ShopReview } from '@/features/reviews/api';
import { useReviewActions, useReviewStatus, useShopReviews } from '@/features/reviews/hooks';
import { StarPicker, Stars } from '@/features/reviews/Stars';
import { ContentMenu } from '@/features/social/ContentMenu';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';
import { colors, radius, spacing } from '@/theme/theme';
import { Avatar, EmptyState, GlassCard, IconButton, PillButton, Sheet, Text, TextField } from '@/ui';
import { Ellipsis, Star } from '@/ui/icons';

const dayFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

function ReviewRow({ review, first, onMore, onReply }: { review: ShopReview; first: boolean; onMore?: () => void; onReply?: () => void }) {
  return (
    <View style={[styles.row, !first && styles.divider]} testID="review-row">
      <Avatar name={review.author_name} uri={review.author_avatar} size={40} />
      <View style={styles.flex}>
        <View style={styles.head}>
          <Text variant="bodyStrong" numberOfLines={1} style={styles.flex}>
            {review.mine ? fr.reviews.mine : review.author_name}
          </Text>
          <Stars value={review.rating} />
        </View>
        {review.body ? <Text style={styles.body}>{review.body}</Text> : null}
        <Text variant="caption" tone="muted">
          {dayFormat.format(new Date(review.created_at))}
        </Text>
        {review.reply ? (
          <View style={styles.reply} testID="review-reply">
            <Text variant="label" tone="secondary">
              {fr.reviews.reply.title}
            </Text>
            <Text>{review.reply}</Text>
          </View>
        ) : null}
        {onReply ? <PillButton label={review.reply ? fr.reviews.reply.edit : fr.reviews.reply.write} variant="secondary" size="sm" onPress={onReply} style={styles.replyButton} testID="review-reply-open" /> : null}
      </View>
      {onMore ? <IconButton label={fr.reviews.more} variant="plain" size={32} icon={<Ellipsis color={colors.textSecondary} size={18} />} onPress={onMore} testID="review-more" /> : null}
    </View>
  );
}

/** The sheet where I rate a shop and write a few words. Mounted while open, so it starts from my current review. */
export function ReviewSheet({ shopId, initialRating, initialBody, onClose, onSaved }: { shopId: string; initialRating: number; initialBody: string; onClose: () => void; onSaved?: () => void }) {
  const { save } = useReviewActions(shopId);
  const [rating, setRating] = useState(initialRating);
  const [body, setBody] = useState(initialBody);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    if (rating < 1) {
      setError(fr.reviews.pickRating);
      return;
    }
    setError(null);
    save.mutate(
      { rating, body },
      {
        onSuccess: () => {
          onSaved?.();
          onClose();
        },
        onError: (e) => setError(toUserMessage(e)),
      },
    );
  };

  return (
    <Sheet visible onClose={onClose} title={fr.reviews.writeTitle}>
      <Text variant="label" tone="secondary" align="center">
        {fr.reviews.rating}
      </Text>
      <View style={styles.picker}>
        <StarPicker
          value={rating}
          onChange={(n) => {
            setRating(n);
            setError(null);
          }}
        />
      </View>
      <TextField label={fr.reviews.comment} optional={fr.common.optional} value={body} onChangeText={setBody} placeholder={fr.reviews.commentPlaceholder} error={error} maxLength={500} multiline testID="review-body" />
      <PillButton label={fr.reviews.publish} variant="accent" size="lg" fullWidth loading={save.isPending} onPress={submit} style={styles.submit} testID="review-submit" />
    </Sheet>
  );
}

/** The sheet where the owner of the shop answers a review, rewords the answer, or removes it. */
function ReplySheet({ shopId, review, onClose }: { shopId: string; review: ShopReview; onClose: () => void }) {
  const { reply } = useReviewActions(shopId);
  const [body, setBody] = useState(review.reply ?? '');
  const [error, setError] = useState<string | null>(null);
  const send = (text: string) => reply.mutate({ reviewId: review.id, body: text }, { onSuccess: onClose, onError: (e) => setError(toUserMessage(e)) });
  return (
    <Sheet visible onClose={onClose} title={fr.reviews.reply.sheetTitle(review.author_name)}>
      <TextField
        label={fr.reviews.reply.field}
        value={body}
        onChangeText={setBody}
        placeholder={fr.reviews.reply.placeholder}
        hint={fr.reviews.reply.hint}
        error={error}
        maxLength={500}
        multiline
        testID="review-reply-input"
      />
      <PillButton
        label={fr.reviews.reply.save}
        variant="accent"
        size="lg"
        fullWidth
        loading={reply.isPending}
        disabled={body.trim().length === 0}
        onPress={() => send(body)}
        style={styles.submit}
        testID="review-reply-save"
      />
      {review.reply ? <PillButton label={fr.reviews.reply.remove} variant="ghost" fullWidth disabled={reply.isPending} onPress={() => send('')} testID="review-reply-remove" /> : null}
    </Sheet>
  );
}

/** "Avis" tab of a shop page: the average, the reviews, and my own review (write, change during 7 days, delete). */
export function ReviewsTab({ shopId, average, count }: { shopId: string; average: number | null; count: number }) {
  const reviews = useShopReviews(shopId);
  const status = useReviewStatus(shopId).data;
  const { remove } = useReviewActions(shopId);
  const [writing, setWriting] = useState(false);
  const [menu, setMenu] = useState<ShopReview | null>(null);
  const [replying, setReplying] = useState<ShopReview | null>(null);
  // the owner of the shop answers the reviews it gets
  const isOwner = status?.reason === 'own_shop';
  const mine = status?.review ?? null;
  // newest first, my own review on top (the sort is stable)
  const list = [...(reviews.data ?? [])].sort((a, b) => Number(b.mine) - Number(a.mine));

  const confirmDelete = () => {
    if (!mine) return;
    Alert.alert(fr.reviews.deleteTitle, undefined, [
      { text: fr.common.cancel, style: 'cancel' },
      { text: fr.reviews.delete, style: 'destructive', onPress: () => remove.mutate(mine.id, { onError: (e) => Alert.alert(toUserMessage(e)) }) },
    ]);
  };

  return (
    <View testID="shop-reviews">
      {count > 0 && average !== null ? (
        <View style={styles.summary}>
          <Text variant="display">{average.toFixed(1).replace('.', ',')}</Text>
          <View>
            <Stars value={average} size={20} />
            <Text variant="caption" tone="secondary">
              {fr.reviews.count(count)}
            </Text>
          </View>
        </View>
      ) : null}

      {status ? (
        status.can_review ? (
          mine ? (
            mine.visibility !== 'visible' ? (
              <Text variant="caption" tone="danger" style={styles.note}>
                {fr.reviews.hidden}
              </Text>
            ) : (
              <View style={styles.mineActions}>
                {mine.editable ? (
                  <PillButton label={fr.reviews.edit} variant="secondary" size="sm" onPress={() => setWriting(true)} testID="review-edit" />
                ) : (
                  <Text variant="caption" tone="secondary" style={styles.flex}>
                    {fr.reviews.locked}
                  </Text>
                )}
                <PillButton label={fr.reviews.delete} variant="ghost" size="sm" loading={remove.isPending} onPress={confirmDelete} testID="review-delete" />
              </View>
            )
          ) : (
            <PillButton
              label={fr.reviews.write}
              variant="accent"
              fullWidth
              icon={<Star color={colors.textOnAccent} size={16} strokeWidth={2.4} />}
              onPress={() => setWriting(true)}
              style={styles.write}
              testID="review-write"
            />
          )
        ) : status.reason !== 'own_shop' || list.length === 0 ? (
          <Text variant="caption" tone="secondary" style={styles.note} testID="review-why">
            {fr.reviews.reasons[status.reason]}
          </Text>
        ) : null
      ) : null}

      {reviews.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : list.length === 0 ? (
        <EmptyState icon={<Star color={colors.primary} size={28} />} title={fr.reviews.none.title} description={fr.reviews.none.body} />
      ) : (
        <GlassCard padding={spacing.md}>
          {list.map((r, i) => (
            <ReviewRow key={r.id} review={r} first={i === 0} onMore={r.mine ? undefined : () => setMenu(r)} onReply={isOwner ? () => setReplying(r) : undefined} />
          ))}
        </GlassCard>
      )}

      {replying ? <ReplySheet key={replying.id} shopId={shopId} review={replying} onClose={() => setReplying(null)} /> : null}
      {writing ? <ReviewSheet shopId={shopId} initialRating={mine?.rating ?? 0} initialBody={mine?.body ?? ''} onClose={() => setWriting(false)} /> : null}
      {menu ? <ContentMenu visible onClose={() => setMenu(null)} target={{ type: 'review', id: menu.id }} seller={{ userId: menu.author_id, name: menu.author_name }} onBlocked={() => void reviews.refetch()} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  write: { marginBottom: spacing.lg },
  note: { marginBottom: spacing.md },
  mineActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  loader: { marginTop: spacing.xxl },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  body: { marginTop: 2 },
  reply: { marginTop: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.soft, gap: 2 },
  replyButton: { alignSelf: 'flex-start', marginTop: spacing.sm },
  picker: { marginTop: spacing.md, marginBottom: spacing.lg },
  submit: { marginTop: spacing.lg },
});
