import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { type ReactNode, useEffect, useState } from 'react';
import { type GestureResponderEvent, Pressable, Share, type StyleProp, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { APP_NAME } from '@/config/brand';
import type { FeedItem } from '@/features/social/api';
import { fr } from '@/i18n/fr';
import { postLink } from '@/lib/links';
import { publicUrl } from '@/lib/media';
import { colors, motion, radius, spacing } from '@/theme/theme';
import { Avatar, CutShape, formatPrice, PillButton, PressableScale, Text } from '@/ui';
import { ArrowRight, BizzMark, Bookmark, Ellipsis, Heart, Share2 } from '@/ui/icons';

/** Time one photo stays on screen before the story moves to the next. */
const STORY_MS = 4500;
const ON_PHOTO = '#FFFFFF';
const ON_PHOTO_SOFT = 'rgba(255, 255, 255, 0.82)';
const TILE_ON_PHOTO = 'rgba(10, 10, 10, 0.42)';

/** Black fade, so white text stays readable on any photo. */
function Fade({ stops, style }: { stops: readonly [string, string, ...string[]]; style: StyleProp<ViewStyle> }) {
  return <LinearGradient pointerEvents="none" colors={stops} style={style} />;
}

/** Story bars: one segment per photo; the current one fills while its photo is shown. */
function StoryBars({ count, index, running }: { count: number; index: number; running: boolean }) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(0);
    if (running) progress.set(withTiming(1, { duration: STORY_MS, easing: Easing.linear }));
  }, [index, running, progress]);
  const fill = useAnimatedStyle(() => ({ width: `${progress.get() * 100}%` }));
  return (
    <View style={styles.bars} pointerEvents="none">
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={styles.bar}>
          {i < index ? <View style={styles.barFull} /> : i === index ? <Animated.View style={[styles.barFill, fill]} /> : null}
        </View>
      ))}
    </View>
  );
}

/** One tile of the action column. `active` (liked, saved) makes the icon pop when it turns on. */
function Action({ label, icon, count, onPress, testID, active = false }: { label: string; icon: ReactNode; count?: number; onPress: () => void; testID?: string; active?: boolean }) {
  const scale = useSharedValue(1);
  useEffect(() => {
    if (active) scale.set(withSequence(withSpring(1.4, motion.pop), withSpring(1, motion.pop)));
  }, [active, scale]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} haptic="light" pressedScale={0.88} style={styles.action} testID={testID}>
      <CutShape color={TILE_ON_PHOTO} cut="sm" />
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
  /** Height of one page: the whole screen. */
  height: number;
  /** This page is the one on screen: its story runs. */
  active: boolean;
  /** Space taken by the header at the top and the tab bar at the bottom, which float over the photo. */
  topInset: number;
  bottomInset: number;
  onOpen: () => void;
  onOpenShop: () => void;
  onLike: () => void;
  onSave: () => void;
  onFollow: () => void;
  onMore: () => void;
  onAsk: () => void;
}

/**
 * One post = one full screen, like a reel. Its photos play like a story: bars on top, automatic
 * advance, tap on the right for the next photo and on the left for the previous one. Shop, title
 * and price are written straight on the photo; the actions are stacked on the right.
 */
export function FeedCard({ item, height, active, topInset, bottomInset, onOpen, onOpenShop, onLike, onSave, onFollow, onMore, onAsk }: FeedCardProps) {
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const count = item.media.length;
  const photo = item.media[Math.min(index, Math.max(count - 1, 0))];
  const uri = photo ? publicUrl('post-media', photo.storage_path) : null;
  const price = formatPrice(item.price_cents, item.price_mode);
  const share = () => void Share.share({ message: `${fr.feed.shareText(item.title, price, item.shop_slug, APP_NAME)}\n${postLink(item.id)}` }).catch(() => {});

  // Story: next photo after STORY_MS, back to the first after the last.
  useEffect(() => {
    if (!active || count < 2) return;
    const timer = setTimeout(() => setIndex((i) => (i + 1) % count), STORY_MS);
    return () => clearTimeout(timer);
  }, [active, count, index]);

  // A photo much wider than the screen (a landscape shot, a flyer) is shown whole over its own blur.
  const ratio = photo?.width && photo.height ? photo.width / photo.height : null;
  const whole = ratio !== null && height > 0 && ratio > (width / height) * 1.35;

  const onTap = (e: GestureResponderEvent) => {
    if (count < 2) return onOpen();
    if (e.nativeEvent.locationX < width * 0.3) setIndex((i) => (i - 1 + count) % count);
    else setIndex((i) => (i + 1) % count);
  };

  return (
    <View style={[styles.page, { height }]} testID="feed-card">
      <Pressable accessibilityRole="button" accessibilityLabel={count > 1 ? fr.feed.nextPhoto : `${item.title}, ${price}`} onPress={onTap} style={StyleSheet.absoluteFill} testID="feed-photo">
        {uri && whole ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={40} /> : null}
        {uri && whole ? <View style={styles.dim} /> : null}
        {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit={whole ? 'contain' : 'cover'} transition={180} /> : null}
      </Pressable>
      <Fade stops={['rgba(0, 0, 0, 0.55)', 'rgba(0, 0, 0, 0)']} style={[styles.fadeTop, { height: topInset + 70 }]} />
      <Fade stops={['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.62)', 'rgba(0, 0, 0, 0.92)']} style={styles.fadeBottom} />

      <View style={[styles.info, { bottom: bottomInset + spacing.md }]} pointerEvents="box-none">
        <View style={styles.shopRow}>
          <Pressable accessibilityRole="button" accessibilityLabel={item.shop_name} onPress={onOpenShop} style={styles.shop}>
            <Avatar name={item.shop_name} uri={item.shop_avatar_url} size={38} />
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
              <Text variant="caption" numberOfLines={1} style={styles.where}>
                {item.city_name}
                {item.distance_km !== null && item.distance_km > 0 ? ` · ${fr.feed.kmAway(item.distance_km)}` : ''}
              </Text>
            </View>
          </Pressable>
          <PillButton label={item.following ? fr.feed.following : fr.feed.follow} size="sm" variant={item.following ? 'light' : 'accent'} onPress={onFollow} testID="feed-follow" />
        </View>

        <Pressable accessibilityRole="button" accessibilityLabel={`${item.title}, ${price}`} onPress={onOpen} testID="feed-open">
          <Text variant="title" numberOfLines={2} style={styles.title}>
            {item.title}
          </Text>
          {item.hashtags.length > 0 ? (
            <Text variant="caption" numberOfLines={1} style={styles.tags}>
              {item.hashtags.map((t) => `#${t}`).join(' ')}
            </Text>
          ) : null}
        </Pressable>

        <View style={styles.buyRow}>
          <Text variant="price" style={styles.price}>
            {price}
          </Text>
          <PillButton label={fr.post.askAvailable} variant="accent" onPress={onAsk} style={styles.flex} iconRight={<ArrowRight color={colors.textOnAccent} size={18} strokeWidth={2.6} />} />
        </View>
      </View>

      <View style={[styles.actions, { bottom: bottomInset + spacing.md + 64 }]} pointerEvents="box-none">
        <Action
          testID="feed-like"
          label={item.liked ? fr.feed.unlike : fr.feed.like}
          count={item.likes_count}
          onPress={onLike}
          active={item.liked}
          icon={<Heart color={item.liked ? colors.accent : ON_PHOTO} fill={item.liked ? colors.accent : 'transparent'} size={24} />}
        />
        <Action testID="feed-save" label={item.saved ? fr.feed.unsave : fr.feed.save} onPress={onSave} active={item.saved} icon={<Bookmark color={ON_PHOTO} fill={item.saved ? ON_PHOTO : 'transparent'} size={24} />} />
        <Action label={fr.feed.share} onPress={share} icon={<Share2 color={ON_PHOTO} size={24} />} />
        <Action testID="feed-more" label={fr.feed.more} onPress={onMore} icon={<Ellipsis color={ON_PHOTO} size={24} />} />
      </View>

      {count > 1 ? (
        <View style={[styles.barsWrap, { top: topInset }]} pointerEvents="none" testID="story-bars">
          <StoryBars count={count} index={index} running={active} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', backgroundColor: '#0A0A0A', overflow: 'hidden' },
  flex: { flex: 1 },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(10, 10, 10, 0.35)' },
  fadeTop: { position: 'absolute', top: 0, left: 0, right: 0 },
  fadeBottom: { position: 'absolute', bottom: 0, left: 0, right: 0, height: '62%' },
  barsWrap: { position: 'absolute', left: spacing.md, right: spacing.md },
  bars: { flexDirection: 'row', gap: 4 },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255, 255, 255, 0.35)', overflow: 'hidden' },
  barFull: { flex: 1, backgroundColor: ON_PHOTO },
  barFill: { height: '100%', backgroundColor: ON_PHOTO },
  info: { position: 'absolute', left: spacing.lg, right: spacing.lg, gap: spacing.md },
  shopRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingRight: 64 },
  shop: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  shopText: { flexShrink: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  name: { flexShrink: 1, color: ON_PHOTO },
  where: { color: ON_PHOTO_SOFT },
  title: { color: ON_PHOTO, fontSize: 20, lineHeight: 25, paddingRight: 64 },
  tags: { color: ON_PHOTO_SOFT, marginTop: 2, paddingRight: 64 },
  buyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  price: { color: ON_PHOTO, fontSize: 38, lineHeight: 40 },
  actions: { position: 'absolute', right: spacing.md, gap: spacing.sm, alignItems: 'center' },
  action: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingVertical: 6, borderRadius: radius.sm },
  count: { color: ON_PHOTO, fontSize: 10, lineHeight: 13, letterSpacing: 0 },
});
