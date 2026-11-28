import { Image } from 'expo-image';
import { type ReactNode, useEffect } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withSequence, withSpring } from 'react-native-reanimated';

import { APP_NAME } from '@/config/brand';
import type { FeedItem } from '@/features/social/api';
import { fr } from '@/i18n/fr';
import { publicUrl } from '@/lib/media';
import { colors, motion, radius, spacing } from '@/theme/theme';
import { Avatar, CutShape, formatPrice, GlassCard, PillButton, PressableScale, StatusBadge, Text } from '@/ui';
import { ArrowRight, Bookmark, Ellipsis, Heart, MapPin, Share2 } from '@/ui/icons';

/** One tile of the action column. `active` (liked, saved) makes the icon pop when it turns on. */
function Action({ label, icon, count, onPress, testID, active = false }: { label: string; icon: ReactNode; count?: number; onPress: () => void; testID?: string; active?: boolean }) {
  const scale = useSharedValue(1);
  useEffect(() => {
    if (active) scale.set(withSequence(withSpring(1.35, motion.pop), withSpring(1, motion.pop)));
  }, [active, scale]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} haptic="light" pressedScale={0.9} style={styles.action} testID={testID}>
      <CutShape color={colors.overPhoto} cut="sm" />
      <Animated.View style={pop}>{icon}</Animated.View>
      {count !== undefined && count > 0 ? (
        <Text variant="label" style={styles.count}>
          {count > 999 ? `${(count / 1000).toFixed(1).replace('.', ',')}k` : count}
        </Text>
      ) : null}
    </PressableScale>
  );
}

export interface FeedCardProps {
  item: FeedItem;
  height: number;
  onOpen: () => void;
  onOpenShop: () => void;
  onLike: () => void;
  onSave: () => void;
  onFollow: () => void;
  onMore: () => void;
  onAsk: () => void;
}

/**
 * One post = one page of the feed: photo filling the card, shop chip on top, action column on
 * the right (like, save, share, more), and a translucent cut panel with the title in big condensed
 * capitals, the price and the "C'est dispo ?" button.
 */
export function FeedCard({ item, height, onOpen, onOpenShop, onLike, onSave, onFollow, onMore, onAsk }: FeedCardProps) {
  const cover = item.media[0];
  const price = formatPrice(item.price_cents, item.price_mode);
  const share = () => void Share.share({ message: fr.feed.shareText(item.title, price, item.shop_slug, APP_NAME) }).catch(() => {});

  return (
    <View style={[styles.page, { height }]} testID="feed-card">
      <View style={styles.card}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${item.title}, ${price}`} onPress={onOpen} style={StyleSheet.absoluteFill}>
          {cover ? <Image source={{ uri: publicUrl('post-media', cover.storage_path) }} style={styles.image} contentFit="cover" transition={150} /> : null}
        </Pressable>

        <View style={styles.top} pointerEvents="box-none">
          <Pressable accessibilityRole="button" accessibilityLabel={item.shop_name} onPress={onOpenShop} style={styles.shop}>
            <CutShape color={colors.overPhoto} cut="sm" />
            <Avatar name={item.shop_name} uri={item.shop_avatar_url} size={34} />
            <View style={styles.shopText}>
              <Text variant="label" numberOfLines={1}>
                {item.shop_name}
              </Text>
              <Text variant="caption" tone="secondary" style={styles.small} numberOfLines={1}>
                {item.city_name}
                {item.distance_km !== null && item.distance_km > 0 ? ` · ${fr.feed.kmAway(item.distance_km)}` : ''}
              </Text>
            </View>
          </Pressable>
          <PillButton label={item.following ? fr.feed.following : fr.feed.follow} size="sm" variant={item.following ? 'light' : 'accent'} onPress={onFollow} style={styles.follow} testID="feed-follow" />
        </View>

        {item.media.length > 1 ? (
          <View style={styles.dots} pointerEvents="none">
            {item.media.slice(0, 6).map((m, i) => (
              <View key={m.storage_path} style={[styles.dot, i === 0 && styles.dotActive]} />
            ))}
          </View>
        ) : null}

        <View style={styles.actions} pointerEvents="box-none">
          <Action
            testID="feed-like"
            label={item.liked ? fr.feed.unlike : fr.feed.like}
            count={item.likes_count}
            onPress={onLike}
            active={item.liked}
            icon={<Heart color={item.liked ? colors.accent : colors.primary} fill={item.liked ? colors.accent : 'transparent'} size={22} />}
          />
          <Action
            testID="feed-save"
            label={item.saved ? fr.feed.unsave : fr.feed.save}
            onPress={onSave}
            active={item.saved}
            icon={<Bookmark color={colors.primary} fill={item.saved ? colors.primary : 'transparent'} size={22} />}
          />
          <Action label={fr.feed.share} onPress={share} icon={<Share2 color={colors.primary} size={22} />} />
          <Action testID="feed-more" label={fr.feed.more} onPress={onMore} icon={<Ellipsis color={colors.primary} size={22} />} />
        </View>

        <Animated.View entering={FadeInDown.duration(320)} style={styles.info}>
          <GlassCard padding={spacing.lg} opaque={false}>
            <View style={styles.metaRow}>
              {item.shop_is_founder ? <StatusBadge kind="founder" /> : null}
              {item.hashtags.length > 0 ? (
                <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.flex}>
                  {item.hashtags.map((t) => `#${t}`).join(' ')}
                </Text>
              ) : (
                <View style={styles.city}>
                  <MapPin color={colors.textSecondary} size={13} />
                  <Text variant="caption" tone="secondary">
                    {item.city_name}
                  </Text>
                </View>
              )}
            </View>
            <Text variant="h2" numberOfLines={2} style={styles.title}>
              {item.title}
            </Text>
            <View style={styles.buyRow}>
              <Text variant="price" style={styles.price}>
                {price}
              </Text>
              <PillButton label={fr.post.askAvailable} onPress={onAsk} style={styles.flex} iconRight={<ArrowRight color={colors.accent} size={18} strokeWidth={2.6} />} />
            </View>
          </GlassCard>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  card: { flex: 1, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.tile },
  image: { width: '100%', height: '100%' },
  flex: { flex: 1 },
  top: { position: 'absolute', top: spacing.md, left: spacing.md, right: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  shop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingRight: spacing.lg, paddingLeft: 5, paddingVertical: 5, flexShrink: 1 },
  shopText: { flexShrink: 1 },
  small: { fontSize: 11, lineHeight: 14 },
  follow: { marginLeft: 'auto' },
  dots: { position: 'absolute', top: 68, alignSelf: 'center', flexDirection: 'row', gap: 4 },
  dot: { width: 6, height: 4, backgroundColor: 'rgba(255, 255, 255, 0.6)' },
  dotActive: { backgroundColor: colors.surface, width: 16 },
  actions: { position: 'absolute', right: spacing.md, bottom: 196, gap: spacing.sm, alignItems: 'center' },
  action: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingVertical: 6 },
  count: { fontSize: 10, lineHeight: 13, letterSpacing: 0 },
  info: { position: 'absolute', left: spacing.md, right: spacing.md, bottom: spacing.md },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingRight: spacing.xl },
  title: { marginTop: spacing.sm },
  buyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginTop: spacing.md },
  price: { fontSize: 34, lineHeight: 36, color: colors.text },
  city: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
});
