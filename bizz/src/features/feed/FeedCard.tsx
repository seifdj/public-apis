import { Image } from 'expo-image';
import { type ReactNode, useEffect } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring } from 'react-native-reanimated';

import { APP_NAME } from '@/config/brand';
import type { FeedItem } from '@/features/social/api';
import { fr } from '@/i18n/fr';
import { publicUrl } from '@/lib/media';
import { colors, motion, radius, spacing } from '@/theme/theme';
import { Avatar, CutCorner, CutShape, formatPrice, IconButton, PillButton, PressableScale, Text } from '@/ui';
import { BizzMark, Bookmark, Ellipsis, Heart, Share2 } from '@/ui/icons';

/** Small icon action under the photo. `active` (liked, saved) makes the icon pop when it turns on. */
function Action({ label, icon, count, onPress, testID, active = false }: { label: string; icon: ReactNode; count?: number; onPress: () => void; testID?: string; active?: boolean }) {
  const scale = useSharedValue(1);
  useEffect(() => {
    if (active) scale.set(withSequence(withSpring(1.35, motion.pop), withSpring(1, motion.pop)));
  }, [active, scale]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} haptic="light" pressedScale={0.85} style={styles.action} testID={testID}>
      <Animated.View style={pop}>{icon}</Animated.View>
      {count !== undefined && count > 0 ? (
        <Text variant="caption" style={styles.count}>
          {count > 999 ? `${(count / 1000).toFixed(1).replace('.', ',')}k` : count}
        </Text>
      ) : null}
    </PressableScale>
  );
}

export interface FeedCardProps {
  item: FeedItem;
  onOpen: () => void;
  onOpenShop: () => void;
  onLike: () => void;
  onSave: () => void;
  onFollow: () => void;
  onMore: () => void;
  onAsk: () => void;
}

/**
 * One post in the feed: a white card with the shop on top, the photo, then title and price, and one
 * row of actions (like, save, share on the left, "C'est dispo ?" on the right). About two cards fit
 * on a screen.
 */
export function FeedCard({ item, onOpen, onOpenShop, onLike, onSave, onFollow, onMore, onAsk }: FeedCardProps) {
  const cover = item.media[0];
  const price = formatPrice(item.price_cents, item.price_mode);
  const share = () => void Share.share({ message: fr.feed.shareText(item.title, price, item.shop_slug, APP_NAME) }).catch(() => {});

  return (
    <View style={styles.card} testID="feed-card">
      <CutShape color={colors.surface} cut="lg" radius={radius.md} />

      <View style={styles.head}>
        <Pressable accessibilityRole="button" accessibilityLabel={item.shop_name} onPress={onOpenShop} style={styles.shop}>
          <Avatar name={item.shop_name} uri={item.shop_avatar_url} size={34} />
          <View style={styles.shopText}>
            <View style={styles.nameRow}>
              <Text variant="bodyStrong" numberOfLines={1} style={styles.name}>
                {item.shop_name}
              </Text>
              {item.shop_is_founder ? (
                <View accessibilityLabel={fr.status.founder} accessibilityRole="image">
                  <BizzMark color={colors.accent} size={12} />
                </View>
              ) : null}
            </View>
            <Text variant="caption" tone="secondary" style={styles.where} numberOfLines={1}>
              {item.city_name}
              {item.distance_km !== null && item.distance_km > 0 ? ` · ${fr.feed.kmAway(item.distance_km)}` : ''}
            </Text>
          </View>
        </Pressable>
        <PillButton label={item.following ? fr.feed.following : fr.feed.follow} size="sm" variant={item.following ? 'secondary' : 'primary'} onPress={onFollow} testID="feed-follow" />
        <IconButton variant="plain" size={32} label={fr.feed.more} icon={<Ellipsis color={colors.text} size={20} />} onPress={onMore} testID="feed-more" />
      </View>

      <Pressable accessibilityRole="button" accessibilityLabel={`${item.title}, ${price}`} onPress={onOpen} style={styles.photo} testID="feed-open">
        {cover ? <Image source={{ uri: publicUrl('post-media', cover.storage_path) }} style={styles.image} contentFit="cover" transition={150} /> : null}
        <CutCorner color={colors.surface} cut="lg" />
        {item.media.length > 1 ? (
          <View style={styles.dots} pointerEvents="none">
            {item.media.slice(0, 6).map((m, i) => (
              <View key={m.storage_path} style={[styles.dot, i === 0 && styles.dotActive]} />
            ))}
          </View>
        ) : null}
      </Pressable>

      <Pressable accessibilityRole="button" accessibilityLabel={item.title} onPress={onOpen} style={styles.titleRow}>
        <Text variant="title" numberOfLines={2} style={styles.flex}>
          {item.title}
        </Text>
        <Text variant="price">{price}</Text>
      </Pressable>
      {item.hashtags.length > 0 ? (
        <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.tags}>
          {item.hashtags.map((t) => `#${t}`).join(' ')}
        </Text>
      ) : null}

      <View style={styles.actions}>
        <Action
          testID="feed-like"
          label={item.liked ? fr.feed.unlike : fr.feed.like}
          count={item.likes_count}
          onPress={onLike}
          active={item.liked}
          icon={<Heart color={item.liked ? colors.accent : colors.text} fill={item.liked ? colors.accent : 'transparent'} size={22} />}
        />
        <Action
          testID="feed-save"
          label={item.saved ? fr.feed.unsave : fr.feed.save}
          onPress={onSave}
          active={item.saved}
          icon={<Bookmark color={colors.text} fill={item.saved ? colors.text : 'transparent'} size={22} />}
        />
        <Action label={fr.feed.share} onPress={share} icon={<Share2 color={colors.text} size={22} />} />
        <View style={styles.flex} />
        <PillButton label={fr.post.askAvailable} size="sm" variant="accent" onPress={onAsk} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: spacing.md, padding: spacing.md },
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingRight: spacing.sm },
  shop: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  shopText: { flexShrink: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  name: { flexShrink: 1, fontSize: 14, lineHeight: 18 },
  where: { fontSize: 12, lineHeight: 15 },
  // top-right corner square: it is hidden by the cut, and a rounded clip would leave an arc beside it
  photo: { marginTop: spacing.md, aspectRatio: 1.4, borderRadius: radius.md, borderTopRightRadius: 0, overflow: 'hidden', backgroundColor: colors.tile },
  image: { width: '100%', height: '100%' },
  dots: { position: 'absolute', bottom: spacing.sm, alignSelf: 'center', flexDirection: 'row', gap: 4 },
  dot: { width: 6, height: 4, backgroundColor: 'rgba(255, 255, 255, 0.6)' },
  dotActive: { backgroundColor: colors.surface, width: 14 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, marginTop: spacing.md },
  tags: { marginTop: 2 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginTop: spacing.sm },
  action: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 38 },
  count: { color: colors.text },
});
