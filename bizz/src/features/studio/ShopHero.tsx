import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { BannerTicker } from '@/features/studio/BannerTicker';
import { useNameFont } from '@/features/studio/fonts';
import { FramedAvatar } from '@/features/studio/FramedAvatar';
import { shopInk, ShopInkContext } from '@/features/studio/ink';
import { ShopBackdrop } from '@/features/studio/ShopBackdrop';
import { ShopCover } from '@/features/studio/ShopCover';
import { ShopTags } from '@/features/studio/ShopTags';
import type { ShopStyle } from '@/lib/shopStyle';
import { colors, fontScale, spacing } from '@/theme/theme';
import { Text } from '@/ui';

/** How far the white sheet of the page climbs over the cover. */
const OVERLAP = 28;

export interface ShopHeroProps {
  name: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  tagline: string | null;
  /** Hex colours, already resolved from the shop look. */
  color: string;
  color2: string | null;
  style: ShopStyle;
  /** Drawn over the top of the cover (the round buttons of the page). */
  top?: ReactNode;
  /** On the right of the picture (follow, or the owner's buttons). */
  action?: ReactNode;
  /** Right after the name (founder and Bizz+ badges). */
  badges?: ReactNode;
  /** Under the name and tags (rating line, bio, links, delivery…). */
  children?: ReactNode;
  avatarSize?: number;
  /** Height of the cover, the part hidden under the sheet included. */
  coverHeight?: number;
}

/**
 * Top of a shop page in its chosen look: the cover edge to edge (photo, or the shop colour), a sheet in the
 * colour of the page with rounded corners climbing over it, the framed picture straddling both, the name in
 * its font and the tags. Three layouts: the picture on the left with the button beside it (classic), the
 * picture and the name in the middle with the button under them (centered), or a larger cover (tall).
 * The same component draws the page and the live preview of the studio, so they never differ.
 */
export function ShopHero({ name, avatarUrl, coverUrl, tagline, color, color2, style, top, action, badges, children, avatarSize = 80, coverHeight = 236 }: ShopHeroProps) {
  const font = useNameFont(style.font);
  const nameStyle = font.fontFamily ? { fontFamily: font.fontFamily, fontSize: Math.round(24 * font.scale), lineHeight: Math.round(24 * font.scale * (style.font === 'script' ? 1.6 : 1.3)), letterSpacing: 0 } : null;
  // the picture straddles the edge of the sheet: a little more than its half sits on the cover
  const lift = Math.round(avatarSize * 0.55);
  const centered = style.header === 'centered';
  const ink = shopInk(style.paper, color);
  const paper = ink.paper;
  const height = style.header === 'tall' ? Math.round(coverHeight * 1.35) : coverHeight;
  return (
    <ShopInkContext.Provider value={ink}>
      <View testID="shop-hero">
        <ShopCover
          uri={coverUrl}
          tagline={tagline}
          name={name}
          color={color}
          color2={color2}
          zoom={style.coverZoom}
          height={height}
          overlap={OVERLAP + lift - 8}
          banner={style.banner ? <BannerTicker text={style.banner} color={color2 ?? color} /> : null}
          // the Bizz+ pattern is drawn in white on the coloured cover; the page under it stays plain white
          pattern={<ShopBackdrop kind={style.backdrop} color={colors.textOnPrimary} color2={colors.textOnPrimary} />}
        >
          {top}
        </ShopCover>
        <View style={[styles.sheet, { backgroundColor: paper }]}>
          <View style={[styles.identity, centered && styles.identityCentered, { marginTop: -lift }]}>
            <View style={[styles.avatarRing, style.frame === 'circle' ? styles.round : styles.soft, { backgroundColor: paper }]}>
              <FramedAvatar name={name} uri={avatarUrl} size={avatarSize} frame={style.frame} color={color} color2={color2} paper={paper} />
            </View>
            {action && !centered ? <View style={styles.action}>{action}</View> : null}
          </View>
          <View style={[styles.nameRow, centered && styles.nameRowCentered]}>
            <Text variant="h1" align={centered ? 'center' : undefined} style={[styles.name, nameStyle, { color: ink.text }]} testID="shop-name-text">
              {name}
            </Text>
            {badges}
          </View>
          <ShopTags tags={style.tags} color={color} centered={centered} />
          {action && centered ? <View style={styles.actionCentered}>{action}</View> : null}
          {children}
        </View>
      </View>
    </ShopInkContext.Provider>
  );
}

const styles = StyleSheet.create({
  sheet: { marginTop: -OVERLAP, paddingHorizontal: spacing.screen, paddingBottom: spacing.lg, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: colors.background, overflow: 'visible' },
  identity: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: spacing.md },
  identityCentered: { justifyContent: 'center' },
  // a ring in the colour of the page separates the picture from the cover behind it
  avatarRing: { padding: 4, backgroundColor: colors.background },
  round: { borderRadius: 999 },
  soft: { borderRadius: 32 },
  action: { flexDirection: 'row', gap: spacing.sm, paddingBottom: 2, flexShrink: 1 },
  actionCentered: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.md },
  nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: spacing.sm, marginTop: spacing.md },
  nameRowCentered: { justifyContent: 'center' },
  name: { ...fontScale.s28, flexShrink: 1 },
});
