import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { BannerTicker } from '@/features/studio/BannerTicker';
import { useNameFont } from '@/features/studio/fonts';
import { FramedAvatar } from '@/features/studio/FramedAvatar';
import { ShopBackdrop } from '@/features/studio/ShopBackdrop';
import { ShopCover } from '@/features/studio/ShopCover';
import { ShopTags } from '@/features/studio/ShopTags';
import type { ShopStyle } from '@/lib/shopStyle';
import { spacing } from '@/theme/theme';
import { Text } from '@/ui';

export interface ShopHeroProps {
  name: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  tagline: string | null;
  /** Hex colours, already resolved from the shop look. */
  color: string;
  color2: string | null;
  style: ShopStyle;
  /** Drawn on the backdrop, above the banner (the page top bar). */
  top?: ReactNode;
  /** Next to the picture (the counters). */
  aside?: ReactNode;
  /** Under the name and tags (offers, city, bio, actions…). */
  children?: ReactNode;
  avatarSize?: number;
  coverHeight?: number;
}

/**
 * Top of a shop page in its chosen look: backdrop, scrolling banner, cover, framed picture, name in its
 * font, tags. The same component draws the page and the live preview of the studio, so they never differ.
 */
export function ShopHero({ name, avatarUrl, coverUrl, tagline, color, color2, style, top, aside, children, avatarSize = 78, coverHeight }: ShopHeroProps) {
  const font = useNameFont(style.font);
  const coverShown = !!coverUrl || !!color2;
  const nameStyle = font.fontFamily ? { fontFamily: font.fontFamily, fontSize: Math.round(22 * font.scale), lineHeight: Math.round(22 * font.scale * (style.font === 'script' ? 1.6 : 1.3)), letterSpacing: 0 } : null;
  return (
    <View style={styles.root} testID="shop-hero">
      <ShopBackdrop kind={style.backdrop} color={color} color2={color2} />
      {top}
      {style.banner ? <BannerTicker text={style.banner} color={color2 ?? color} /> : null}
      <View style={styles.body}>
        {coverShown ? <View style={styles.coverGap} /> : null}
        <ShopCover uri={coverUrl} tagline={tagline} name={name} color={color} color2={color2} zoom={style.coverZoom} height={coverHeight} />
        <View style={styles.identity}>
          <FramedAvatar name={name} uri={avatarUrl} size={avatarSize} frame={style.frame} color={color} color2={color2} />
          {aside}
        </View>
        <Text variant="h1" style={[styles.name, nameStyle]} testID="shop-name-text">
          {name}
        </Text>
        <ShopTags tags={style.tags} color={color} />
        {tagline && !coverShown ? (
          <Text variant="bodyStrong" style={styles.tagline} testID="shop-tagline-text">
            {tagline}
          </Text>
        ) : null}
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { paddingBottom: spacing.lg, overflow: 'hidden' },
  body: { paddingHorizontal: spacing.screen },
  coverGap: { height: spacing.xs },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl, marginTop: spacing.xs },
  // default look: the shop name in extra-bold, the size of a page title
  name: { marginTop: spacing.md, fontSize: 26, lineHeight: 32 },
  tagline: { marginTop: spacing.xs },
});
