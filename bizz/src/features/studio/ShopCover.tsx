import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { radius, spacing } from '@/theme/theme';
import { Text } from '@/ui';

export interface ShopCoverProps {
  uri: string | null;
  tagline: string | null;
  name: string;
  color: string;
  color2: string | null;
  /** Slow zoom in and out on the photo (Bizz+). */
  zoom: boolean;
  height?: number;
}

/**
 * Top of the page: the cover photo (optionally breathing), or, without photo, a gradient of the
 * two shop colours when there are two. Nothing at all when there is neither photo nor second colour.
 */
export function ShopCover({ uri, tagline, name, color, color2, zoom, height = 132 }: ShopCoverProps) {
  const [scale] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!zoom || !uri) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scale, { toValue: 1.12, duration: 7000, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 7000, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [zoom, uri, scale]);
  if (!uri && !color2) return null;
  return (
    <View style={[styles.cover, { height }]} testID="shop-cover-view">
      {uri ? (
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale }] }]}>
          <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} accessibilityLabel={name} />
        </Animated.View>
      ) : (
        <LinearGradient colors={[color, color2 ?? color]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      )}
      {tagline && uri ? <LinearGradient pointerEvents="none" colors={['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.62)']} style={StyleSheet.absoluteFill} /> : null}
      {tagline ? (
        <Text variant="h2" numberOfLines={2} style={[styles.tagline, !uri && styles.taglineDark]} testID="shop-tagline-text">
          {tagline}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { borderRadius: radius.xl, overflow: 'hidden', justifyContent: 'flex-end', marginBottom: spacing.lg },
  tagline: { color: '#FFFFFF', padding: spacing.lg },
  taglineDark: { color: '#0A0A0A' },
});
