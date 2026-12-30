import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Share, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { APP_NAME } from '@/config/brand';
import type { FeedItem } from '@/features/social/api';
import { VideoPlayer } from '@/features/video/VideoPlayer';
import { fr } from '@/i18n/fr';
import { postLink } from '@/lib/links';
import { isVideo, mediaCover, playbackIdOf } from '@/lib/media';
import { useReelSound } from '@/store/sound';
import { colors, fonts, fontScale, gradients, motion, radius, spacing } from '@/theme/theme';
import { Avatar, formatPrice, PressableScale, Text } from '@/ui';
import { Bookmark, Ellipsis, Heart, MessageCircle, Plus, Share2, Truck, Volume, VolumeOff } from '@/ui/icons';

export interface ReelCardProps {
  item: FeedItem;
  /** Height of one reel: the whole screen above the tab bar. */
  height: number;
  /** This reel is the one on screen: its video plays (sound off until asked). */
  active: boolean;
  /** The publication is mine: no follow, and the button opens it instead of writing to myself. */
  mine: boolean;
  onOpen: () => void;
  onOpenShop: () => void;
  onLike: () => void;
  onSave: () => void;
  onFollow: () => void;
  onMore: () => void;
  onAsk: () => void;
}

/** One action of the right edge: an icon, and its count under it when there is one. */
function RailButton({ label, icon, count, onPress, testID }: { label: string; icon: React.ReactNode; count?: string; onPress: () => void; testID: string }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} pressedScale={0.88} style={styles.railButton} testID={testID}>
      <View style={styles.railIcon}>{icon}</View>
      {count ? <Text style={styles.railCount}>{count}</Text> : null}
    </PressableScale>
  );
}

const DOUBLE_PRESS_MS = 260;
const HEART = 96;

/** The heart that answers a double press, where the finger was: it springs in, holds a moment, rises and fades. */
function HeartBurst({ x, y }: { x: number; y: number }) {
  const scale = useSharedValue(0.6);
  const opacity = useSharedValue(0);
  const rise = useSharedValue(0);
  useEffect(() => {
    scale.set(withSpring(1, motion.spring));
    opacity.set(withSequence(withTiming(1, { duration: 90 }), withDelay(380, withTiming(0, { duration: 240 }))));
    rise.set(withDelay(470, withTiming(-28, { duration: 240 })));
  }, [scale, opacity, rise]);
  const animated = useAnimatedStyle(() => ({ opacity: opacity.get(), transform: [{ translateY: rise.get() }, { scale: scale.get() }] }));
  // the place of the press is not always known (a keyboard, some browsers): the middle of the reel then
  const place = x >= 0 && y >= 0 ? { left: x - HEART / 2, top: y - HEART / 2 } : styles.heartCentre;
  return (
    <Animated.View pointerEvents="none" style={[styles.heart, place, animated]} testID="reel-heart">
      <Heart color={colors.accent} fill={colors.accent} size={HEART} />
    </Animated.View>
  );
}

/**
 * Home, one publication on the whole screen (maquette A, 2026-12-25). The photo or the video edge to edge;
 * on the right the shop (with a plus to follow it), like, save, share and the menu; at the bottom the shop
 * and where it is, the title, the price, how it is handed over, and the button that starts a sale.
 * A picture that is not upright is shown whole over a blurred copy of itself instead of being cut.
 */
export function ReelCard({ item, height, active, mine, onOpen, onOpenShop, onLike, onSave, onFollow, onMore, onAsk }: ReelCardProps) {
  const cover = item.media[0];
  const uri = mediaCover(cover, 1080);
  const videoId = isVideo(cover) ? playbackIdOf(cover) : null;
  const soundOn = useReelSound((s) => s.on);
  const toggleSound = useReelSound((s) => s.toggle);
  const upright = !cover?.width || !cover.height || cover.width / cover.height <= 0.85;
  const price = formatPrice(item.price_cents, item.price_mode);
  const where = item.distance_km !== null && item.distance_km > 0 ? `${item.city_name} · ${fr.feed.kmAway(item.distance_km)}` : item.city_name;
  const delivery =
    item.delivery === 'local' ? (item.delivery_free ? fr.delivery.tagLocalFree : fr.delivery.tagLocal) : item.delivery === 'ships' ? (item.delivery_free ? fr.delivery.tagShipsFree : fr.delivery.tagShips) : null;
  // One press opens the publication, two quick ones like it (the gesture of every reel). The first press waits a
  // moment for a second one before it opens; a double press never takes a like back.
  const lastPress = useRef(0);
  const opening = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [burst, setBurst] = useState<{ x: number; y: number; key: number } | null>(null);
  useEffect(
    () => () => {
      if (opening.current) clearTimeout(opening.current);
    },
    [],
  );
  const onMediaPress = (e: GestureResponderEvent) => {
    const now = Date.now();
    if (now - lastPress.current < DOUBLE_PRESS_MS) {
      lastPress.current = 0;
      if (opening.current) clearTimeout(opening.current);
      opening.current = null;
      // the place on the screen, which is the place in the reel: the one that is pressed fills the screen from its
      // top left corner (the place inside the pressed element would be wrong, a cropped video is wider than the reel)
      const { pageX, pageY } = e.nativeEvent;
      setBurst({ x: Number.isFinite(pageX) ? pageX : -1, y: Number.isFinite(pageY) ? pageY : -1, key: now });
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      if (!item.liked && !mine) onLike();
      return;
    }
    lastPress.current = now;
    opening.current = setTimeout(() => {
      opening.current = null;
      onOpen();
    }, DOUBLE_PRESS_MS);
  };
  const share = () => void Share.share({ message: `${fr.feed.shareText(item.title, price, item.shop_slug, APP_NAME)}\n${postLink(item.id)}` }).catch(() => {});
  return (
    <View style={[styles.root, { height }]} testID="reel">
      <Pressable accessibilityRole="button" accessibilityLabel={item.title} accessibilityHint={fr.feed.reel.doubleTapHint} onPress={onMediaPress} style={StyleSheet.absoluteFill} testID="reel-media">
        {videoId && active ? (
          <VideoPlayer playbackId={videoId} active sound={soundOn} style={StyleSheet.absoluteFill} />
        ) : uri ? (
          <>
            {upright ? null : <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={40} />}
            <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit={upright ? 'cover' : 'contain'} transition={150} />
          </>
        ) : null}
      </Pressable>
      <LinearGradient pointerEvents="none" colors={gradients.reelTop} style={styles.fadeTop} />
      <LinearGradient pointerEvents="none" colors={gradients.reelBottom} style={styles.fadeBottom} />
      <LinearGradient pointerEvents="none" colors={gradients.reelSide} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.fadeSide} />

      {burst ? <HeartBurst key={burst.key} x={burst.x} y={burst.y} /> : null}

      <View style={styles.rail} pointerEvents="box-none">
        <View style={styles.shopButton}>
          <PressableScale accessibilityRole="button" accessibilityLabel={fr.feed.reel.openShop(item.shop_name)} onPress={onOpenShop} haptic="none" pressedScale={0.92} style={styles.avatar} testID="reel-shop">
            <Avatar name={item.shop_name} uri={item.shop_avatar_url} size={46} />
          </PressableScale>
          {mine || item.following ? null : (
            <PressableScale accessibilityRole="button" accessibilityLabel={fr.feed.reel.followShop(item.shop_name)} onPress={onFollow} hitSlop={8} pressedScale={0.85} style={styles.plus} testID="reel-follow">
              <Plus color={colors.textOnAccent} size={14} strokeWidth={3} />
            </PressableScale>
          )}
        </View>
        <RailButton
          label={item.liked ? fr.feed.unlike : fr.feed.like}
          icon={<Heart color={item.liked ? colors.accent : colors.textOnPrimary} fill={item.liked ? colors.accent : 'transparent'} size={29} />}
          count={item.likes_count > 0 ? fr.feed.reel.likes(item.likes_count) : undefined}
          onPress={onLike}
          testID="reel-like"
        />
        <RailButton
          label={item.saved ? fr.feed.unsave : fr.feed.save}
          icon={<Bookmark color={colors.textOnPrimary} fill={item.saved ? colors.textOnPrimary : 'transparent'} size={28} />}
          count={item.saves_count > 0 ? fr.feed.reel.likes(item.saves_count) : undefined}
          onPress={onSave}
          testID="reel-save"
        />
        <RailButton label={fr.feed.share} icon={<Share2 color={colors.textOnPrimary} size={27} />} onPress={share} testID="reel-share" />
        <RailButton label={fr.feed.more} icon={<Ellipsis color={colors.textOnPrimary} size={26} />} onPress={onMore} testID="reel-more" />
        {/* with the other buttons, in white over the video: under the player it sat beneath the dark fade and could not be seen */}
        {videoId ? (
          <RailButton
            label={soundOn ? fr.video.soundOff : fr.video.soundOn}
            icon={soundOn ? <Volume color={colors.textOnPrimary} size={26} /> : <VolumeOff color={colors.textOnPrimary} size={26} />}
            onPress={toggleSound}
            testID="video-sound"
          />
        ) : null}
      </View>

      <View style={styles.info} pointerEvents="box-none">
        <Pressable accessibilityRole="button" accessibilityLabel={`${item.title}, ${price}`} onPress={onOpen} testID="reel-open">
          <Text numberOfLines={1} style={styles.shopLine}>
            <Text style={styles.shopName}>{item.shop_name}</Text>
            {` · ${where}`}
          </Text>
          <Text variant="h2" numberOfLines={2} style={styles.title} testID="reel-title">
            {item.title}
          </Text>
        </Pressable>
        <View style={styles.tags}>
          <View style={styles.price} testID="reel-price">
            <Text style={styles.priceText}>{price}</Text>
          </View>
          {delivery ? (
            <View style={styles.tag}>
              <Truck color={colors.textOnPrimary} size={14} />
              <Text style={styles.tagText}>{delivery}</Text>
            </View>
          ) : null}
          {item.media.length > 1 ? (
            <View style={styles.tag}>
              <Text style={styles.tagText}>{fr.feed.reel.photos(item.media.length)}</Text>
            </View>
          ) : null}
        </View>
        {/* the way to the seller: a thin glass with a hairline, so the photo shows through; its words in orange */}
        <PressableScale accessibilityRole="button" accessibilityLabel={mine ? fr.feed.seeMine : fr.feed.reel.askShop} onPress={onAsk} pressedScale={0.96} style={styles.ask} testID="reel-ask">
          {mine ? null : <MessageCircle color={colors.accent} size={17} />}
          <Text variant="button" style={styles.askText}>
            {mine ? fr.feed.seeMine : fr.feed.reel.askShop}
          </Text>
        </PressableScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: '100%', overflow: 'hidden', backgroundColor: colors.tile },
  fadeTop: { position: 'absolute', left: 0, right: 0, top: 0, height: 220 },
  fadeBottom: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 400 },
  fadeSide: { position: 'absolute', right: 0, bottom: 0, width: 96, height: 460 },
  heart: { position: 'absolute', width: HEART, height: HEART },
  heartCentre: { left: '50%', top: '40%', marginLeft: -HEART / 2 },
  // the actions, along the right edge
  rail: { position: 'absolute', right: 10, bottom: 150, alignItems: 'center', gap: 14 },
  shopButton: { width: 50, height: 60, alignItems: 'center' },
  avatar: { borderRadius: radius.pill, borderWidth: 2, borderColor: colors.textOnPrimary },
  plus: { position: 'absolute', bottom: 0, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  railButton: { width: 50, alignItems: 'center', gap: 2 },
  railIcon: { width: 50, height: 44, alignItems: 'center', justifyContent: 'center' },
  railCount: { fontFamily: fonts.bodyBold, ...fontScale.s12, color: colors.textOnPrimary },
  // the shop, the title, the price and the button, at the bottom left
  info: { position: 'absolute', left: spacing.screen, right: 76, bottom: spacing.xl },
  shopLine: { fontFamily: fonts.body, ...fontScale.s14, color: colors.onInkStrong },
  shopName: { fontFamily: fonts.bodyBold, color: colors.textOnPrimary },
  title: { marginTop: 4, color: colors.textOnPrimary },
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  // the price as a figure on the photo, not a coloured tile
  price: { height: 34, justifyContent: 'center', marginRight: spacing.xs },
  priceText: { fontFamily: fonts.display, ...fontScale.s19, letterSpacing: -0.3, color: colors.textOnPrimary, fontVariant: ['tabular-nums'] },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 34, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.onInkFill },
  tagText: { fontFamily: fonts.bodyBold, ...fontScale.s13, color: colors.textOnPrimary },
  ask: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 44,
    marginTop: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.onInkMuted,
    backgroundColor: colors.onInkGlass,
  },
  // the one coloured word of the reel: the way to a sale, written in the brand's orange
  askText: { color: colors.accent },
});
