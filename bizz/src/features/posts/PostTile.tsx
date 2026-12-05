import { Image } from 'expo-image';
import { Images } from '@/ui/icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { effectiveStatus, type PostWithMedia } from '@/features/posts/api';
import { VideoBadge } from '@/features/video/VideoBadge';
import { isVideo, mediaCover } from '@/lib/media';
import { colors, fonts, media, radius } from '@/theme/theme';
import { formatPrice, StatusBadge, Text } from '@/ui';

export function coverUrl(post: PostWithMedia): string | null {
  // the photo, or the poster of the video once it is ready
  return mediaCover(post.post_media[0]);
}

/** Grid tile of a shop, three per row with a thin gap: cover photo, the price on it, and the status when it is not simply "available". */
export function PostTile({ post, onPress, rounded = false }: { post: PostWithMedia; onPress: () => void; rounded?: boolean }) {
  const status = effectiveStatus(post);
  const uri = coverUrl(post);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${post.title}, ${formatPrice(post.price_cents, post.price_mode)}`}
      onPress={onPress}
      style={({ pressed }) => [styles.root, rounded && styles.rounded, pressed && styles.pressed]}
    >
      {uri ? <Image source={{ uri }} style={styles.image} contentFit="cover" transition={150} /> : <View style={styles.image} />}
      {status !== 'available' ? <View style={styles.dim} /> : null}
      {isVideo(post.post_media[0]) ? <VideoBadge durationS={post.post_media[0]?.duration_s} /> : null}
      {post.post_media.length > 1 ? (
        <View style={styles.multi}>
          <Images color={colors.textOnPrimary} size={14} />
        </View>
      ) : null}
      {status !== 'available' ? (
        <View style={styles.status}>
          <StatusBadge kind={status} solid />
        </View>
      ) : null}
      <View style={styles.price}>
        <Text variant="label" style={styles.priceText}>
          {formatPrice(post.price_cents, post.price_mode)}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, aspectRatio: media.aspect, overflow: 'hidden', backgroundColor: colors.tile },
  // shop page: soft corners, the tiles a few points apart
  rounded: { borderRadius: radius.md },
  pressed: { opacity: 0.85 },
  image: { width: '100%', height: '100%' },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(255, 255, 255, 0.45)' },
  multi: { position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: radius.sm, backgroundColor: 'rgba(17, 17, 17, 0.6)', alignItems: 'center', justifyContent: 'center' },
  status: { position: 'absolute', top: 6, left: 6 },
  price: { position: 'absolute', left: 6, bottom: 6, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.surface },
  priceText: { color: colors.text, fontSize: 12, lineHeight: 16, fontFamily: fonts.bodySemibold },
});
