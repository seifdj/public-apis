import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { type ReactNode, useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { spacing } from '@/theme/theme';
import { Text } from '@/ui';

export interface ShopCoverProps {
  uri: string | null;
  tagline: string | null;
  name: string;
  color: string;
  color2: string | null;
  /** Slow zoom in and out on the photo (Bizz+). */
  zoom: boolean;
  height: number;
  /** Space at the bottom hidden by the page sheet that overlaps the cover. */
  overlap: number;
  /** Pattern drawn on the colour when there is no photo (Bizz+). */
  pattern?: ReactNode;
  /** Scrolling announcement across the bottom of the cover (Bizz+). */
  banner?: ReactNode;
  /** Drawn over the top of the cover (the round back, share and menu buttons). */
  children?: ReactNode;
}

/**
 * Top of a shop page, edge to edge: the cover photo (optionally breathing) or, without one, a block in the
 * shop colour (a gradient with the second colour) with two soft discs. The tagline sits at the bottom.
 */
export function ShopCover({ uri, tagline, name, color, color2, zoom, height, overlap, pattern, banner, children }: ShopCoverProps) {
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
  return (
    <View style={[styles.cover, { height, paddingBottom: overlap, backgroundColor: color }]} testID="shop-cover-view">
      {uri ? (
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale }] }]}>
          <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} accessibilityLabel={name} />
        </Animated.View>
      ) : (
        <>
          {color2 ? <LinearGradient colors={[color, color2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} /> : null}
          <View pointerEvents="none" style={[styles.disc, styles.discTop]} />
          <View pointerEvents="none" style={[styles.disc, styles.discBottom]} />
          {pattern}
        </>
      )}
      {tagline && uri ? <LinearGradient pointerEvents="none" colors={['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.55)']} style={StyleSheet.absoluteFill} /> : null}
      {tagline ? (
        <Text variant="h2" numberOfLines={2} style={[styles.tagline, uri ? styles.taglineLight : null]} testID="shop-tagline-text">
          {tagline}
        </Text>
      ) : null}
      {banner}
      {children ? (
        <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
          {children}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { overflow: 'hidden', justifyContent: 'flex-end' },
  // soft light discs on a plain colour, so the top of the page is never a flat block
  disc: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255, 255, 255, 0.24)' },
  discTop: { width: 220, height: 220, right: -40, top: -30 },
  discBottom: { width: 180, height: 180, left: 40, bottom: -70, backgroundColor: 'rgba(255, 255, 255, 0.16)' },
  tagline: { color: '#0A0A0A', paddingHorizontal: spacing.screen, paddingBottom: spacing.xl },
  taglineLight: { color: '#FFFFFF' },
});
