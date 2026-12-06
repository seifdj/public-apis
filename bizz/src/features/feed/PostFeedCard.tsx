import { Image } from 'expo-image';
import { Share, StyleSheet, View } from 'react-native';

import { APP_NAME } from '@/config/brand';
import { DeliveryTag } from '@/features/delivery/DeliveryTag';
import { type Rating, ShopRating } from '@/features/reviews/ShopRating';
import type { FeedItem } from '@/features/social/api';
import { fr } from '@/i18n/fr';
import { postLink } from '@/lib/links';
import { VideoBadge } from '@/features/video/VideoBadge';
import { VideoPlayer } from '@/features/video/VideoPlayer';
import { isVideo, mediaCover, playbackIdOf } from '@/lib/media';
import { colors, fonts, media, radius, shadows, spacing } from '@/theme/theme';
import { Avatar, formatPrice, IconButton, PillButton, PressableScale, PriceOnPhoto, Text } from '@/ui';
import { ArrowRight, Bookmark, Ellipsis, Heart, MessageCircle, Share2 } from '@/ui/icons';

export interface PostFeedCardProps {
  item: FeedItem;
  /** Star rating of the shop. */
  rating?: Rating;
  /** This card is the one on screen: its video plays (sound off) instead of showing its poster. */
  active?: boolean;
  /** The publication is mine: no follow button, and the main button opens it instead of writing to myself. */
  mine: boolean;
  onOpen: () => void;
  onOpenShop: () => void;
  onLike: () => void;
  onSave: () => void;
  onFollow: () => void;
  onMore: () => void;
  onAsk: () => void;
}

/**
 * Home, feed view: one publication after the other. The shop on top, the photo edge to edge, the
 * actions under it, then the title, the price and the question that starts a sale.
 */
export function PostFeedCard({ item, rating, active = false, mine, onOpen, onOpenShop, onLike, onSave, onFollow, onMore, onAsk }: PostFeedCardProps) {
  const cover = item.media[0];
  const uri = mediaCover(cover, 960);
  const videoId = isVideo(cover) ? playbackIdOf(cover) : null;
  const count = item.media.length;
  const price = formatPrice(item.price_cents, item.price_mode);
  const where = item.distance_km !== null && item.distance_km > 0 ? `${item.city_name} · ${fr.feed.kmAway(item.distance_km)}` : item.city_name;
  const share = () => void Share.share({ message: `${fr.feed.shareText(item.title, price, item.shop_slug, APP_NAME)}\n${postLink(item.id)}` }).catch(() => {});
  return (
    <View style={styles.root} testID="feed-card">
      <View style={styles.head}>
        <PressableScale accessibilityRole="button" accessibilityLabel={item.shop_name} onPress={onOpenShop} haptic="none" pressedScale={0.98} style={styles.shop}>
          <Avatar name={item.shop_name} uri={item.shop_avatar_url} size={40} />
          <View style={styles.shopText}>
            <Text variant="bodyStrong" numberOfLines={1} style={styles.shopName}>
              {item.shop_slug}
            </Text>
            <View style={styles.meta}>
              <ShopRating rating={rating} />
              <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.where}>
                · {where}
              </Text>
            </View>
          </View>
        </PressableScale>
        {mine ? null : (
          <PillButton label={item.following ? fr.feed.following : fr.feed.follow} variant={item.following ? 'secondary' : 'primary'} size="sm" haptic onPress={onFollow} style={styles.follow} testID="feed-follow" />
        )}
        <IconButton label={fr.feed.more} onPress={onMore} testID="feed-more" variant="plain" size={44} icon={<Ellipsis color={colors.text} size={22} />} />
      </View>

      <PressableScale accessibilityRole="button" accessibilityLabel={item.title} onPress={onOpen} haptic="none" pressedScale={0.99} style={styles.photo} testID="feed-photo">
        {videoId && active ? <VideoPlayer playbackId={videoId} active style={styles.image} /> : uri ? <Image source={{ uri }} style={styles.image} contentFit="cover" transition={150} /> : null}
        {videoId && !active ? <VideoBadge durationS={cover?.duration_s} /> : null}
        {/* above the sound button of a playing video */}
        <PriceOnPhoto label={price} lift={videoId && active ? 44 : 0} testID="feed-price" />
        {count > 1 ? (
          <View style={styles.count}>
            <Text variant="label" style={styles.countText}>
              1/{count}
            </Text>
          </View>
        ) : null}
      </PressableScale>

      <View style={styles.actions}>
        <View style={styles.actionsLeft}>
          <IconButton
            label={item.liked ? fr.feed.unlike : fr.feed.like}
            onPress={onLike}
            testID="feed-like"
            variant="plain"
            size={44}
            icon={<Heart color={item.liked ? colors.accent : colors.text} fill={item.liked ? colors.accent : 'transparent'} size={26} />}
          />
          <IconButton label={fr.post.askAvailable} onPress={onAsk} variant="plain" size={44} icon={<MessageCircle color={colors.text} size={25} />} />
          <IconButton label={fr.feed.share} onPress={share} variant="plain" size={44} icon={<Share2 color={colors.text} size={25} />} />
        </View>
        <IconButton
          label={item.saved ? fr.feed.unsave : fr.feed.save}
          onPress={onSave}
          testID="feed-save"
          variant="plain"
          size={44}
          icon={<Bookmark color={colors.text} fill={item.saved ? colors.text : 'transparent'} size={25} />}
        />
      </View>

      <View style={styles.body}>
        {item.likes_count > 0 ? <Text variant="bodyStrong">{fr.feed.likes(item.likes_count)}</Text> : null}
        <DeliveryTag kind={item.delivery} free={item.delivery_free} />
        <PressableScale accessibilityRole="button" onPress={onOpen} haptic="none" pressedScale={0.99} testID="feed-open">
          <Text variant="h3" numberOfLines={2} style={styles.title}>
            {item.title}
          </Text>
          {item.description ? (
            <Text variant="body" tone="secondary" numberOfLines={2} style={styles.description}>
              {item.description}
            </Text>
          ) : null}
        </PressableScale>
        <View style={styles.buy}>
          <PillButton label={mine ? fr.feed.seeMine : fr.post.askAvailable} variant="accent" onPress={onAsk} iconRight={<ArrowRight color={colors.textOnAccent} size={18} />} style={styles.ask} testID="feed-ask" />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { paddingBottom: spacing.xxl },
  head: { flexDirection: 'row', alignItems: 'center', height: 60, paddingLeft: spacing.screen, paddingRight: 6, gap: 4 },
  shop: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  shopText: { flex: 1 },
  shopName: { fontSize: 14, lineHeight: 19 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  where: { flexShrink: 1 },
  follow: { height: 34, paddingHorizontal: 14, marginRight: 2, alignSelf: 'center' },
  // the photo sits inset with large corners, like a card of its own
  photo: { aspectRatio: media.aspect, marginHorizontal: spacing.md, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.tile, borderWidth: 1, borderColor: colors.hairline },
  image: { width: '100%', height: '100%' },
  count: { position: 'absolute', right: 12, top: 12, paddingVertical: 4, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: colors.overPhoto, ...shadows.button },
  countText: { fontSize: 12, lineHeight: 16, fontFamily: fonts.bodyBold, color: colors.text },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, height: 52 },
  actionsLeft: { flexDirection: 'row', alignItems: 'center' },
  body: { paddingHorizontal: spacing.screen, gap: 6 },
  title: { fontSize: 19, lineHeight: 25 },
  description: { fontSize: 14, lineHeight: 20, marginTop: 2 },
  buy: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: 6 },
  ask: { flex: 1, alignSelf: 'auto' },
});
