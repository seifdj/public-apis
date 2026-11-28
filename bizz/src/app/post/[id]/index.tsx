import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowRight, Bookmark, ChevronLeft, ChevronRight, CircleCheck, Ellipsis, Heart, MapPin, Pencil, Share2, Trash2 } from '@/ui/icons';
import { useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActivityIndicator, Alert, type NativeScrollEvent, type NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { formatCity } from '@/features/account/CityPicker';
import { useCity } from '@/features/account/hooks';
import { useUserId } from '@/features/auth/AuthProvider';
import { effectiveStatus } from '@/features/posts/api';
import { useDeletePost, usePost, useSetPostStatus } from '@/features/posts/hooks';
import { useMyDecisions } from '@/features/moderation/hooks';
import { ContentMenu } from '@/features/social/ContentMenu';
import { usePostFlags, useSocialActions } from '@/features/social/hooks';
import { useContactSeller } from '@/features/messages/useContactSeller';
import { usePostStats } from '@/features/seller/hooks';
import { fr } from '@/i18n/fr';
import type { PostStatus } from '@/lib/database.types';
import { toUserMessage } from '@/lib/errors';
import { publicUrl } from '@/lib/media';
import { colors, gradients, radius, spacing } from '@/theme/theme';
import { Appear, Avatar, Chip, CutShape, EmptyState, formatPrice, GlassCard, IconButton, PillButton, Screen, ScreenHeader, StatusBadge, Text } from '@/ui';

const SELLER_STATUSES: Exclude<PostStatus, 'expired'>[] = ['available', 'reserved', 'sold'];
const dateFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' });

/** Post detail. The author gets the status switch, Modifier and Supprimer; others get "C'est dispo ?". */
export default function PostScreen() {
  const { id, published } = useLocalSearchParams<{ id: string; published?: string }>();
  const router = useRouter();
  const contact = useContactSeller();
  const userId = useUserId();
  const { width } = useWindowDimensions();
  const query = usePost(id);
  const post = query.data;
  const stats = usePostStats(id, !!post && !!userId && post.author_id === userId).data;
  const city = useCity(post?.city_id).data;
  const setStatus = useSetPostStatus(id);
  const remove = useDeletePost(id);
  const [page, setPage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const flags = usePostFlags(id).data;
  // the decision that hides this post, for its author
  const hiding = (useMyDecisions().data ?? []).find((d) => d.post_id === id && d.action === 'hide_post' && !d.reverted_at);
  const { like, save } = useSocialActions();

  if (query.isPending) {
    return (
      <Screen>
        <ScreenHeader />
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      </Screen>
    );
  }
  if (!post) {
    return (
      <Screen>
        <ScreenHeader />
        <EmptyState title={fr.post.notFound} />
      </Screen>
    );
  }

  const isOwner = post.author_id === userId;
  const status = effectiveStatus(post);
  // edge-to-edge square photo; capped so a tablet or a wide window does not get a giant image
  const imageWidth = Math.min(width, 520);
  const imageHeight = Math.round(imageWidth * 1.12);
  const images = post.post_media.filter((m) => m.storage_path);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setPage(Math.round(e.nativeEvent.contentOffset.x / imageWidth));

  const confirmDelete = () =>
    Alert.alert(post.is_showcase ? fr.showcase.deleteTitle : fr.post.deleteTitle, post.is_showcase ? fr.showcase.deleteBody : fr.post.deleteBody, [
      { text: fr.common.cancel, style: 'cancel' },
      { text: fr.post.delete, style: 'destructive', onPress: () => remove.mutate(undefined, { onSuccess: () => router.back(), onError: (e) => setError(toUserMessage(e)) }) },
    ]);

  return (
    <Screen
      style={styles.screen}
      footer={
        isOwner ? undefined : (
          <PillButton
            label={fr.post.askAvailable}
            variant="accent"
            size="lg"
            fullWidth
            loading={contact.busy}
            disabled={status !== 'available' && status !== 'reserved'}
            iconRight={<ArrowRight color={colors.textOnAccent} size={18} strokeWidth={2.6} />}
            onPress={() => void contact.open({ shopId: post.shop_id, postId: post.id, ask: true })}
            testID="post-ask"
          />
        )
      }
    >
      <View style={[styles.gallery, { width: imageWidth, height: imageHeight }]}>
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={32}>
          {images.map((m) => (
            <Image key={m.id} source={{ uri: publicUrl('post-media', m.storage_path!) }} style={{ width: imageWidth, height: imageHeight }} contentFit="cover" transition={150} />
          ))}
        </ScrollView>
        <LinearGradient pointerEvents="none" colors={gradients.photoFade} style={styles.fade} />
        <View style={[styles.bar, { top: insets.top + spacing.sm }]}>
          <IconButton label={fr.common.back} icon={<ChevronLeft color={colors.text} size={22} strokeWidth={2.4} />} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
          {isOwner ? (
            // nothing to share while the post is not online
            post.visibility === 'visible' ? (
              <IconButton label={fr.story.open} icon={<Share2 color={colors.primary} size={20} />} onPress={() => router.push({ pathname: '/story/[id]', params: { id: post.id } })} testID="post-story" />
            ) : null
          ) : (
            <View style={styles.headerActions}>
              <IconButton label={fr.story.open} icon={<Share2 color={colors.primary} size={20} />} onPress={() => router.push({ pathname: '/story/[id]', params: { id: post.id } })} testID="post-story" />
              <IconButton
                label={flags?.liked ? fr.feed.unlike : fr.feed.like}
                icon={<Heart color={flags?.liked ? colors.accent : colors.primary} fill={flags?.liked ? colors.accent : 'transparent'} size={20} />}
                onPress={() => like.mutate({ postId: post.id, liked: !flags?.liked })}
                testID="post-like"
              />
              <IconButton
                label={flags?.saved ? fr.feed.unsave : fr.feed.save}
                icon={<Bookmark color={colors.primary} fill={flags?.saved ? colors.primary : 'transparent'} size={20} />}
                onPress={() => save.mutate({ postId: post.id, saved: !flags?.saved })}
                testID="post-save"
              />
              <IconButton label={fr.feed.more} icon={<Ellipsis color={colors.primary} size={20} />} onPress={() => setMenuOpen(true)} testID="post-more" />
            </View>
          )}
        </View>
        {images.length > 1 ? (
          <View style={styles.counter}>
            <Text variant="label" tone="onPrimary">
              {fr.post.photoCount(page + 1, images.length)}
            </Text>
          </View>
        ) : null}
        {status !== 'available' || (isOwner && post.is_showcase) ? (
          <View style={styles.badge}>
            {isOwner && post.is_showcase ? <StatusBadge kind="showcase" /> : null}
            {status !== 'available' ? <StatusBadge kind={status} solid /> : null}
          </View>
        ) : null}
      </View>

      {isOwner && status === 'pending' ? (
        <View style={styles.waiting} testID="post-pending">
          <Text variant="bodyStrong">{published ? fr.review.sent : fr.review.waiting}</Text>
          <Text variant="caption" tone="secondary">
            {fr.review.sentBody}
          </Text>
        </View>
      ) : null}
      {isOwner && status === 'rejected' ? (
        <View style={[styles.moderated, styles.aboveGallery]} testID="post-rejected">
          <Text variant="bodyStrong" tone="danger">
            {fr.review.refused}
          </Text>
          {post.review_reason ? <Text>{post.review_reason}</Text> : null}
          <Text variant="caption" tone="secondary">
            {fr.review.fixHint}
          </Text>
          <View style={styles.rejectedActions}>
            <PillButton label={fr.review.fix} size="sm" onPress={() => router.push({ pathname: '/post/[id]/edit', params: { id: post.id } })} testID="post-fix" />
            <PillButton label={fr.decisions.seeDecision} variant="secondary" size="sm" onPress={() => router.push('/decisions')} testID="post-rejected-decision" />
          </View>
        </View>
      ) : null}
      {published && post.visibility === 'visible' ? (
        <View style={styles.published} testID="post-published">
          <CircleCheck color={colors.success} size={20} />
          <Text variant="bodyStrong" tone="success" style={styles.flex}>
            {published === 'showcase' ? fr.showcase.added : fr.post.published}
          </Text>
          <PillButton label={fr.story.open} size="sm" onPress={() => router.push({ pathname: '/story/[id]', params: { id: post.id } })} testID="published-story" />
        </View>
      ) : null}

      {isOwner && status === 'hidden' ? (
        <View style={styles.moderated} testID="post-moderated">
          <Text variant="bodyStrong" tone="danger">
            {fr.decisions.hiddenBanner}
          </Text>
          {hiding ? <Text>{hiding.reason}</Text> : null}
          <PillButton label={fr.decisions.seeDecision} variant="secondary" size="sm" onPress={() => router.push('/decisions')} style={styles.moderatedAction} testID="post-see-decision" />
        </View>
      ) : null}

      <Appear>
        <View style={styles.city}>
          <MapPin color={colors.textSecondary} size={13} />
          <Text variant="caption" tone="secondary">
            {fr.post.types[post.type]}
            {city ? ` · ${formatCity(city)}` : ''}
          </Text>
        </View>
        <Text variant="title" style={styles.title}>
          {post.title}
        </Text>
        <View style={styles.priceTag} testID="post-price">
          <CutShape color={colors.accent} cut="md" />
          <Text variant="h2" style={styles.priceText}>
            {formatPrice(post.price_cents, post.price_mode)}
          </Text>
        </View>

        {post.description ? <Text style={styles.block}>{post.description}</Text> : null}
        {post.hashtags.length > 0 ? (
          <View style={styles.tags}>
            {post.hashtags.map((t) => (
              <Chip key={t} label={`#${t}`} onBackground />
            ))}
          </View>
        ) : null}
      </Appear>

      {post.shop ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${fr.post.seeShop} ${post.shop.name}`} onPress={() => router.push({ pathname: '/shop/[slug]', params: { slug: post.shop!.slug } })} style={styles.block}>
          <GlassCard padding={spacing.md}>
            <View style={styles.shop}>
              <Avatar name={post.shop.name} uri={post.shop.avatar_url} size={40} />
              <View style={styles.flex}>
                <Text variant="bodyStrong">{post.shop.name}</Text>
                <Text variant="caption" tone="secondary">
                  @{post.shop.slug}
                </Text>
              </View>
              {post.shop.is_founder ? <StatusBadge kind="founder" /> : null}
              <ChevronRight color={colors.muted} size={18} />
            </View>
          </GlassCard>
        </Pressable>
      ) : null}

      {isOwner ? (
        <GlassCard style={styles.block} testID="post-stats">
          <Text variant="label" tone="secondary">
            {post.is_showcase ? fr.showcase.stats : fr.seller.postStats}
          </Text>
          <View style={styles.statsRow}>
            {(
              [
                [stats?.views_total, fr.seller.statTotal],
                [stats?.views_7d, fr.seller.stat7d],
                [stats?.likes ?? post.likes_count, fr.seller.statLikes],
                [stats?.saves ?? post.saves_count, fr.seller.statSaves],
                [stats?.requests, fr.seller.statRequests],
              ] as const
            ).map(([value, label]) => (
              <View key={label} style={styles.statCell}>
                <Text variant="price">{value ?? '–'}</Text>
                <Text variant="caption" tone="secondary" align="center" style={styles.statLabel}>
                  {label}
                </Text>
              </View>
            ))}
          </View>
        </GlassCard>
      ) : null}
      {isOwner ? (
        <GlassCard style={styles.block}>
          <Text variant="label" tone="secondary">
            {fr.post.changeStatus.toUpperCase()}
          </Text>
          {status === 'expired' || status === 'hidden' || status === 'pending' || status === 'rejected' ? (
            <View style={styles.statusRow}>
              <StatusBadge kind={status} />
            </View>
          ) : (
            <View style={styles.statusRow}>
              {SELLER_STATUSES.map((s) => (
                <Chip key={s} label={fr.status[s]} selected={post.status === s} onPress={() => setStatus.mutate(s, { onError: (e) => setError(toUserMessage(e)) })} />
              ))}
            </View>
          )}
          <Text variant="caption" tone="secondary">
            {post.is_showcase
              ? `${fr.showcase.addedOn(dateFormat.format(new Date(post.published_at)))} · ${fr.showcase.noExpiry}`
              : `${fr.post.publishedOn(dateFormat.format(new Date(post.published_at)))} · ${fr.post.expiresOn(dateFormat.format(new Date(post.expires_at)))}`}
          </Text>
          {error ? (
            <Text variant="caption" tone="danger">
              {error}
            </Text>
          ) : null}
          <View style={styles.actions}>
            <PillButton
              label={fr.post.edit}
              variant="secondary"
              icon={<Pencil color={colors.primary} size={16} />}
              onPress={() => router.push({ pathname: '/post/[id]/edit', params: { id: post.id } })}
              style={styles.flex}
              testID="post-edit"
            />
            <PillButton label={fr.post.delete} variant="ghost" icon={<Trash2 color={colors.primary} size={16} />} loading={remove.isPending} onPress={confirmDelete} style={styles.flex} testID="post-delete" />
          </View>
        </GlassCard>
      ) : null}
      {!isOwner && post.shop ? (
        <ContentMenu
          visible={menuOpen}
          onClose={() => setMenuOpen(false)}
          target={{ type: 'post', id: post.id }}
          seller={{ userId: post.author_id, name: post.shop.name }}
          onBlocked={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: spacing.xxxl },
  flex: { flex: 1 },
  headerActions: { flexDirection: 'row', gap: spacing.sm },
  published: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.successSoft, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.lg },
  aboveGallery: {},
  waiting: { backgroundColor: '#FFF0B8', borderRadius: radius.md, padding: spacing.md, marginTop: spacing.lg, gap: 2 },
  rejectedActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  moderated: { backgroundColor: '#FBDAD6', borderRadius: radius.md, padding: spacing.md, marginTop: spacing.lg, gap: spacing.xs },
  moderatedAction: { alignSelf: 'flex-start', marginTop: spacing.xs },
  // the photo goes under the status bar and from edge to edge; the controls float over it
  screen: { paddingTop: 0 },
  gallery: { alignSelf: 'center', marginHorizontal: -spacing.screen, overflow: 'hidden', backgroundColor: colors.tile },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 72 },
  bar: { position: 'absolute', left: spacing.screen, right: spacing.screen, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  priceTag: { alignSelf: 'flex-start', paddingLeft: spacing.md, paddingRight: spacing.lg, paddingVertical: 5, marginTop: spacing.md },
  priceText: { color: colors.textOnAccent },
  counter: { position: 'absolute', right: spacing.md, bottom: spacing.md, backgroundColor: 'rgba(10, 10, 10, 0.6)', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  badge: { position: 'absolute', left: spacing.screen, bottom: spacing.md, flexDirection: 'row', gap: spacing.xs },
  title: { fontSize: 22, lineHeight: 27, marginTop: 4 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  city: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: spacing.lg },
  block: { marginTop: spacing.lg },
  shop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  statsRow: { flexDirection: 'row', marginTop: spacing.md },
  statCell: { flex: 1, alignItems: 'center' },
  statLabel: { fontSize: 10.5, lineHeight: 13 },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginVertical: spacing.md },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
});
