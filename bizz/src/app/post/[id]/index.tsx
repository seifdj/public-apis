import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowRight, Bookmark, ChevronLeft, ChevronRight, CircleCheck, Ellipsis, Heart, LayoutGrid, MapPin, Pencil, Share2, Trash2 } from '@/ui/icons';
import { useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActivityIndicator, Alert, type NativeScrollEvent, type NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { formatCity } from '@/features/account/CityPicker';
import { useCity, useGate } from '@/features/account/hooks';
import { useUserId } from '@/features/auth/AuthProvider';
import { effectiveStatus } from '@/features/posts/api';
import { useCategories, useDeletePost, usePost, useRenewPost, useSetPostStatus, useSubcategories } from '@/features/posts/hooks';
import { useMyDecisions } from '@/features/moderation/hooks';
import { ShopRating } from '@/features/reviews/ShopRating';
import { VideoPlayer } from '@/features/video/VideoPlayer';
import { ContentMenu } from '@/features/social/ContentMenu';
import { usePostFlags, useSocialActions } from '@/features/social/hooks';
import { ReplySpeedLine } from '@/features/messages/ReplySpeedLine';
import { useContactSeller } from '@/features/messages/useContactSeller';
import { usePostStats } from '@/features/seller/hooks';
import { paymentLabel } from '@/features/delivery/DeliveryLines';
import { ShopInfoCards } from '@/features/delivery/ShopInfoCards';
import { postStatusLabel } from '@/features/posts/statusLabel';
import { handoverVoice } from '@/lib/delivery';
import { fr } from '@/i18n/fr';
import type { PostStatus } from '@/lib/database.types';
import { toUserMessage } from '@/lib/errors';
import { publicUrl } from '@/lib/media';
import { describeCategory } from '@/lib/subcategories';
import { colors, fonts, fontScale, gradients, media, radius, rhythm, spacing } from '@/theme/theme';
import { Appear, Avatar, Chip, EmptyState, formatPrice, GlassCard, IconButton, LoadingShapes, PillButton, Screen, ScreenHeader, StatusBadge, Text } from '@/ui';

const SELLER_STATUSES: Exclude<PostStatus, 'expired'>[] = ['available', 'reserved', 'sold'];
const dateFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' });

/**
 * Post detail: the photos edge to edge, the title, the highlighted price, the description, a short table
 * (type, category, place, date) and the shop. The author gets the status switch, Modifier and Supprimer;
 * others get two buttons pinned at the bottom, "Écrire" and "C'est dispo ?".
 */
export default function PostScreen() {
  const { id, published } = useLocalSearchParams<{ id: string; published?: string }>();
  const router = useRouter();
  const contact = useContactSeller();
  const userId = useUserId();
  const { width, height: windowHeight } = useWindowDimensions();
  const query = usePost(id);
  const categories = useCategories().data ?? [];
  const subcategories = useSubcategories().data ?? [];
  const post = query.data;
  const stats = usePostStats(id, !!post && !!userId && post.author_id === userId).data;
  const city = useCity(post?.city_id).data;
  const payment = paymentLabel(post?.shop?.payment_methods);
  const myCity = useCity(useGate().profile?.city_id).data;
  // Ready-made questions, only for what the shop has not already answered on its page.
  // a service is booked, not collected: its button and its questions say so
  const isService = post?.type === 'service';
  const ask = isService ? { ...fr.quickAsk, ...fr.quickAsk.service } : fr.quickAsk;
  const quickAsks = post?.shop
    ? [
        post.shop.delivery_km === null && !post.shop.ships ? { key: 'delivery', label: ask.delivery, message: myCity ? ask.deliveryMessage(myCity.name) : ask.delivery } : null,
        post.shop.delivery_delay === null ? { key: 'delay', label: ask.delay, message: ask.delayMessage } : null,
        payment === '' ? { key: 'payment', label: fr.quickAsk.payment, message: fr.quickAsk.paymentMessage } : null,
      ].filter((q) => q !== null)
    : [];
  const setStatus = useSetPostStatus(id);
  const remove = useDeletePost(id);
  const renew = useRenewPost();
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
        <LoadingShapes kind="post" />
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
  const category = categories.find((c) => c.id === post.category_id);
  const categoryText = describeCategory(category?.label, subcategories.find((c) => c.id === post.subcategory_id)?.label, post.audience ? fr.post.audiences[post.audience] : undefined);
  // edge to edge in the story format; capped so a tablet or a wide window does not get a giant image
  const imageWidth = Math.min(width, 520);
  // the photo keeps its story format but stops at two thirds of the screen, so the title and the price show on opening
  const imageHeight = Math.min(Math.round(imageWidth / media.aspect), Math.round(windowHeight * 0.66));
  const images = post.post_media.filter((m) => m.storage_path);
  const video = post.post_media.find((m) => m.kind === 'video');
  // deleted at Mux 30 days after the publication expired (migration 0037)
  const videoRemoved = video?.video_state === 'errored' && post.status === 'expired';

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setPage(Math.round(e.nativeEvent.contentOffset.x / imageWidth));

  const confirmDelete = () =>
    Alert.alert(post.is_showcase ? fr.showcase.deleteTitle : fr.post.deleteTitle, post.is_showcase ? fr.showcase.deleteBody : fr.post.deleteBody, [
      { text: fr.common.cancel, style: 'cancel' },
      { text: fr.post.delete, style: 'destructive', onPress: () => remove.mutate(undefined, { onSuccess: () => router.back(), onError: (e) => setError(toUserMessage(e)) }) },
    ]);
  // back online for a publication of the quota: the server checks and consumes it
  const confirmRenew = () =>
    Alert.alert(fr.myPosts.renewTitle, fr.myPosts.renewBody, [
      { text: fr.common.cancel, style: 'cancel' },
      { text: fr.myPosts.renewLong, onPress: () => renew.mutate(post.id, { onError: (e) => setError(toUserMessage(e)) }) },
    ]);

  // who sells it: shown right after what it is, before how it is handed over
  const shopCard = post.shop ? (
    <Pressable accessibilityRole="button" accessibilityLabel={`${fr.post.seeShop} ${post.shop.name}`} onPress={() => router.push({ pathname: '/shop/[slug]', params: { slug: post.shop!.slug } })} style={styles.block}>
      <GlassCard padding={spacing.md}>
        <View style={styles.shop}>
          <Avatar name={post.shop.name} uri={post.shop.avatar_url} size={46} />
          <View style={styles.flex}>
            <Text variant="bodyStrong">{post.shop.name}</Text>
            <View style={styles.shopMeta}>
              <ShopRating rating={{ avg: post.shop.rating_avg, count: post.shop.rating_count }} showCount />
              <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.shopSlug}>
                · @{post.shop.slug}
              </Text>
            </View>
            <ReplySpeedLine minutes={post.shop.reply_minutes} style={styles.shopReply} testID="post-shop-reply" />
          </View>
          {post.shop.is_founder ? <StatusBadge kind="founder" /> : null}
          <ChevronRight color={colors.muted} size={18} />
        </View>
      </GlassCard>
    </Pressable>
  ) : null;

  return (
    <Screen
      style={styles.screen}
      footer={
        isOwner ? undefined : (
          <View style={styles.footer}>
            <PillButton label={fr.post.write} variant="secondary" size="lg" disabled={contact.busy} onPress={() => void contact.open({ shopId: post.shop_id, postId: post.id })} style={styles.write} testID="post-write" />
            <PillButton
              label={isService ? fr.post.askAppointment : fr.post.askAvailable}
              variant="accent"
              size="lg"
              loading={contact.busy}
              disabled={status !== 'available' && status !== 'reserved'}
              iconRight={<ArrowRight color={colors.textOnAccent} size={18} />}
              onPress={() => void contact.open({ shopId: post.shop_id, postId: post.id, ask: true, askBody: isService ? fr.messages.askAppointment : undefined })}
              style={styles.ask}
              testID="post-ask"
            />
          </View>
        )
      }
    >
      <View style={[styles.gallery, { width: imageWidth, height: imageHeight }]}>
        {video ? (
          video.video_state === 'ready' && video.mux_playback_id ? (
            <VideoPlayer playbackId={video.mux_playback_id} active controls style={{ width: imageWidth, height: imageHeight }} />
          ) : (
            <View style={[styles.videoWait, { width: imageWidth, height: imageHeight }]} testID={video.video_state === 'errored' ? 'post-video-failed' : 'post-video-processing'}>
              {video.video_state === 'errored' ? null : <ActivityIndicator color={colors.textOnPrimary} />}
              <Text variant="bodyStrong" tone="onPrimary" align="center">
                {video.video_state !== 'errored' ? fr.video.processing : videoRemoved ? fr.video.removed : fr.video.failed}
              </Text>
              <Text variant="caption" tone="onPrimary" align="center" style={styles.videoWaitBody}>
                {video.video_state !== 'errored' ? fr.video.processingBody : videoRemoved ? fr.video.removedBody : fr.video.failedBody}
              </Text>
            </View>
          )
        ) : null}
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={32}>
          {images.map((m) => (
            <Image key={m.id} source={{ uri: publicUrl('post-media', m.storage_path!) }} style={{ width: imageWidth, height: imageHeight }} contentFit="cover" transition={150} />
          ))}
        </ScrollView>
        {video ? null : <LinearGradient pointerEvents="none" colors={gradients.photoFade} style={styles.fade} />}
        <LinearGradient pointerEvents="none" colors={gradients.photoTop} style={[styles.topFade, { height: insets.top + 96 }]} />
        <View style={[styles.bar, { top: insets.top + spacing.sm }]}>
          <IconButton label={fr.common.back} icon={<ChevronLeft color={colors.text} size={22} strokeWidth={2.4} />} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
          {isOwner ? (
            // nothing to share while the post is not online
            post.visibility === 'visible' ? (
              <IconButton label={fr.story.open} icon={<Share2 color={colors.primary} size={20} />} onPress={() => router.push({ pathname: '/story/[id]', params: { id: post.id } })} testID="post-story" />
            ) : null
          ) : (
            // like and save stay on the photo; share moves into the « … » menu
            <View style={styles.headerActions}>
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
            {status !== 'available' ? <StatusBadge kind={status} label={postStatusLabel(status, post.type)} solid /> : null}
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
        <Text variant="title" style={styles.title}>
          {post.title}
        </Text>
        <View style={styles.priceRow}>
          <View style={styles.priceTag} testID="post-price">
            <Text variant="h2" style={styles.priceText}>
              {formatPrice(post.price_cents, post.price_mode)}
            </Text>
          </View>
          {status === 'available' ? (
            <View style={styles.available}>
              <View style={styles.availableDot} />
              <Text variant="label" tone="success">
                {fr.status.available}
              </Text>
            </View>
          ) : null}
        </View>

        {/* what it is and where, in two quiet lines: the labels of a table added nothing the values do not say */}
        <View style={styles.details} testID="post-details">
          <View style={styles.detail}>
            <LayoutGrid color={colors.textSecondary} size={15} />
            <Text variant="caption" tone="secondary" style={styles.detailValue} accessibilityLabel={`${fr.post.detailCategory} : ${[fr.post.types[post.type], categoryText].filter(Boolean).join(', ')}`}>
              {[fr.post.types[post.type], categoryText].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <View style={styles.detail}>
            <MapPin color={colors.textSecondary} size={15} />
            <Text variant="caption" tone="secondary" style={styles.detailValue}>
              {[city ? formatCity(city) : null, fr.post.publishedOn(dateFormat.format(new Date(post.published_at)))].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </View>

        {post.description ? <Text style={styles.description}>{post.description}</Text> : null}
        {post.hashtags.length > 0 ? (
          <View style={styles.tags}>
            {post.hashtags.map((t) => (
              <Chip key={t} label={`#${t}`} onBackground />
            ))}
          </View>
        ) : null}

        {shopCard}
        {post.shop ? <ShopInfoCards shop={post.shop} voice={handoverVoice([post.type])} style={styles.info} /> : null}
        {!isOwner && quickAsks.length > 0 ? (
          <View style={styles.quick} testID="quick-asks">
            <Text variant="label" tone="secondary">
              {fr.quickAsk.title}
            </Text>
            <View style={styles.tags}>
              {quickAsks.map((q) => (
                <Chip key={q.key} label={q.label} onPress={() => void contact.open({ shopId: post.shop_id, postId: post.id, message: q.message })} testID={`quick-ask-${q.key}`} />
              ))}
            </View>
          </View>
        ) : null}
      </Appear>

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
            {fr.post.changeStatus}
          </Text>
          {status === 'expired' || status === 'hidden' || status === 'pending' || status === 'rejected' ? (
            <View style={styles.statusRow}>
              <StatusBadge kind={status} />
            </View>
          ) : (
            <View style={styles.statusRow}>
              {SELLER_STATUSES.map((s) => (
                <Chip key={s} label={postStatusLabel(s, post.type) ?? fr.status[s]} selected={post.status === s} onPress={() => setStatus.mutate(s, { onError: (e) => setError(toUserMessage(e)) })} />
              ))}
            </View>
          )}
          <Text variant="caption" tone="secondary">
            {post.is_showcase
              ? `${fr.showcase.addedOn(dateFormat.format(new Date(post.published_at)))} · ${fr.showcase.noExpiry}`
              : `${fr.post.publishedOn(dateFormat.format(new Date(post.published_at)))} · ${(effectiveStatus(post) === 'expired' ? fr.myPosts.expiredOn : fr.post.expiresOn)(dateFormat.format(new Date(post.expires_at)))}`}
          </Text>
          {error ? (
            <Text variant="caption" tone="danger">
              {error}
            </Text>
          ) : null}
          {status === 'expired' && !post.is_showcase ? (
            <PillButton label={fr.myPosts.renewLong} variant="accent" fullWidth loading={renew.isPending} onPress={confirmRenew} style={styles.renew} testID="post-renew" />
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
          onShare={() => router.push({ pathname: '/story/[id]', params: { id: post.id } })}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerActions: { flexDirection: 'row', gap: spacing.sm },
  published: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.successSoft, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.lg },
  aboveGallery: {},
  waiting: { backgroundColor: colors.noticeSoft, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.lg, gap: 2 },
  rejectedActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  moderated: { backgroundColor: colors.alertSoft, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.lg, gap: spacing.xs },
  moderatedAction: { alignSelf: 'flex-start', marginTop: spacing.xs },
  // the photo goes under the status bar and from edge to edge; the controls float over it
  screen: { paddingTop: 0 },
  gallery: { alignSelf: 'center', marginHorizontal: -spacing.screen, overflow: 'hidden', backgroundColor: colors.tile },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 72 },
  topFade: { position: 'absolute', left: 0, right: 0, top: 0 },
  videoWait: { position: 'absolute', top: 0, left: 0, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.xxl, backgroundColor: colors.primary },
  videoWaitBody: { opacity: 0.8 },
  bar: { position: 'absolute', left: spacing.screen, right: spacing.screen, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginTop: spacing.md },
  // the lime highlight of the price: the one touch of colour of the page, besides the main button
  priceTag: { paddingHorizontal: 14, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.highlight },
  priceText: { color: colors.text, ...fontScale.s25 },
  available: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  availableDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success },
  details: { marginTop: spacing.lg, gap: 6 },
  quick: { marginTop: rhythm.block },
  detail: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  detailValue: { flex: 1 },
  footer: { flexDirection: 'row', gap: spacing.sm },
  write: { flex: 1, alignSelf: 'auto' },
  ask: { flex: 1.6, alignSelf: 'auto' },
  // centred at the bottom of the photo
  counter: { position: 'absolute', alignSelf: 'center', bottom: spacing.lg + 4, backgroundColor: colors.scrimStrong, borderRadius: radius.pill, paddingHorizontal: 11, paddingVertical: 4 },
  badge: { position: 'absolute', left: spacing.screen, bottom: spacing.md, flexDirection: 'row', gap: spacing.xs },
  // the description follows the details it completes: closer than a new block
  description: { marginTop: spacing.xl },
  title: { fontFamily: fonts.display, ...fontScale.s25, letterSpacing: -0.8, marginTop: spacing.xl },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg },
  block: { marginTop: rhythm.block },
  shop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  // a white block on the paper page, like the shop card above it
  info: { backgroundColor: colors.surface },
  shopMeta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  shopSlug: { flexShrink: 1 },
  shopReply: { marginTop: 2 },
  statsRow: { flexDirection: 'row', marginTop: spacing.md },
  statCell: { flex: 1, alignItems: 'center' },
  statLabel: { ...fontScale.s10 },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginVertical: spacing.md },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  renew: { marginTop: spacing.md },
});
