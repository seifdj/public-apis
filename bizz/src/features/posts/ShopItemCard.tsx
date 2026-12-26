import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { effectiveStatus, type PostWithMedia } from '@/features/posts/api';
import { coverUrl } from '@/features/posts/PostTile';
import { VideoBadge } from '@/features/video/VideoBadge';
import { postStatusLabel } from '@/features/posts/statusLabel';
import { cardShape } from '@/features/studio/cardShape';
import { useShopInk } from '@/features/studio/ink';
import { isVideo } from '@/lib/media';
import type { CardShape } from '@/lib/shopStyle';
import { colors, fonts, fontScale, radius } from '@/theme/theme';
import { formatPrice, PressableScale, StatusBadge, Text } from '@/ui';

/** Shop page, large grid (two per row): the photo in the shape the shop chose, the status when it is not "available", then the title and the price under it. */
export function ShopItemCard({ post, onPress, shape = 'rounded' }: { post: PostWithMedia; onPress?: () => void; shape?: CardShape }) {
  const ink = useShopInk();
  const look = cardShape(shape, ink.text);
  const text = look.print ? colors.text : ink.text;
  const status = effectiveStatus(post);
  const uri = coverUrl(post);
  const price = formatPrice(post.price_cents, post.price_mode);
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`${post.title}, ${price}`} onPress={onPress} haptic="none" pressedScale={0.97} style={[styles.root, look.card]} testID="shop-item">
      <View style={[styles.photo, look.photo]}>
        {uri ? <Image source={{ uri }} style={styles.image} contentFit="cover" transition={150} /> : null}
        {status !== 'available' ? <View style={styles.dim} /> : null}
        {isVideo(post.post_media[0]) ? <VideoBadge durationS={post.post_media[0]?.duration_s} /> : null}
        {status !== 'available' ? (
          <View style={styles.status}>
            <StatusBadge kind={status} label={postStatusLabel(status, post.type)} solid />
          </View>
        ) : null}
      </View>
      <Text variant="bodyStrong" numberOfLines={1} style={[styles.title, { color: text }]}>
        {post.title}
      </Text>
      <Text style={[styles.price, { color: text }]}>{price}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  photo: { aspectRatio: 4 / 5, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.tile, borderWidth: 1, borderColor: colors.hairline },
  image: { width: '100%', height: '100%' },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: colors.veil },
  status: { position: 'absolute', top: 8, left: 8 },
  title: { ...fontScale.s14, marginTop: 8 },
  price: { fontFamily: fonts.display, ...fontScale.s16, letterSpacing: -0.3, fontVariant: ['tabular-nums'] },
});
