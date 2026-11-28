import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import type { FeedItem } from '@/features/social/api';
import { fr } from '@/i18n/fr';
import { publicUrl } from '@/lib/media';
import { colors, radius, spacing } from '@/theme/theme';
import { CutCorner, formatPrice, PressableScale, Text } from '@/ui';

/** Search result: cover photo with the cut corner, then shop and place, title, and the price in big type. Two per row. */
export function ResultTile({ item, onPress }: { item: FeedItem; onPress: () => void }) {
  const cover = item.media[0];
  const price = formatPrice(item.price_cents, item.price_mode);
  const where = item.distance_km !== null && item.distance_km > 0 ? `${item.city_name} · ${fr.feed.kmAway(item.distance_km)}` : item.city_name;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`${item.title}, ${price}, ${item.shop_name}, ${where}`} onPress={onPress} haptic="none" pressedScale={0.97} style={styles.root} testID="result-tile">
      <View style={styles.photo}>
        {cover ? <Image source={{ uri: publicUrl('post-media', cover.storage_path) }} style={styles.image} contentFit="cover" transition={150} /> : null}
        <CutCorner color={colors.background} cut="lg" />
      </View>
      <Text variant="label" tone="secondary" numberOfLines={1} style={styles.shop}>
        {item.shop_name} · {where}
      </Text>
      <Text variant="bodyStrong" numberOfLines={1}>
        {item.title}
      </Text>
      <Text variant="price" style={styles.price}>
        {price}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  photo: { aspectRatio: 0.85, borderRadius: radius.md, borderTopRightRadius: 0, overflow: 'hidden', backgroundColor: colors.tile },
  image: { width: '100%', height: '100%' },
  shop: { marginTop: spacing.sm, fontSize: 10, lineHeight: 14 },
  price: { fontSize: 22, lineHeight: 24 },
});
