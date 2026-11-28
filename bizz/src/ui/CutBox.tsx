import type { PropsWithChildren } from 'react';
import { StyleSheet, View, type ViewProps, type ViewStyle } from 'react-native';

import { cut as cutSizes, radius } from '@/theme/theme';

export type CutSize = keyof typeof cutSizes | number;
const px = (size: CutSize): number => (typeof size === 'number' ? size : cutSizes[size]);

export interface CutShapeProps {
  color: string;
  cut?: CutSize;
  /** Radius of the three uncut corners. */
  radius?: number;
}

/**
 * "The cut": a filled rectangle with its top-right corner clipped, drawn behind the content of its
 * parent. Built from three plain views (no clip-path, no measuring), so it renders the same on iOS,
 * Android and web, and any colour works, translucent ones included.
 */
export function CutShape({ color, cut = 'md', radius: r = radius.sm }: CutShapeProps) {
  const c = px(cut);
  return (
    <View pointerEvents="none" style={styles.fill}>
      <View style={[styles.flex, { backgroundColor: color, borderTopLeftRadius: r, borderBottomLeftRadius: r }]} />
      <View style={{ width: c }}>
        {/* zero-size view: its bottom border is the triangle that stays, its right border the part cut away */}
        <View style={{ width: 0, height: 0, borderBottomWidth: c, borderRightWidth: c, borderBottomColor: color, borderRightColor: 'transparent' }} />
        <View style={[styles.flex, { backgroundColor: color, borderBottomRightRadius: r }]} />
      </View>
    </View>
  );
}

/**
 * Hides the top-right corner of whatever is under it (a photo) with a triangle of the page colour.
 * Only for content sitting on a flat background of that colour.
 */
export function CutCorner({ color, cut = 'lg' }: { color: string; cut?: CutSize }) {
  const c = px(cut);
  return <View pointerEvents="none" style={[styles.corner, { borderTopWidth: c, borderLeftWidth: c, borderTopColor: color }]} />;
}

export interface CutBoxProps extends Omit<ViewProps, 'children'>, PropsWithChildren {
  color: string;
  cut?: CutSize;
  radius?: number;
  style?: ViewStyle | (ViewStyle | false | null | undefined)[];
}

/** A view whose background is the cut shape. Give it padding and size through `style`, never a backgroundColor. */
export function CutBox({ color, cut, radius: r, style, children, ...rest }: CutBoxProps) {
  return (
    <View {...rest} style={style}>
      <CutShape color={color} cut={cut} radius={r} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  // zIndex -1: stays under every sibling, including SVG icons, which the web does not stack like views
  fill: { ...StyleSheet.absoluteFill, flexDirection: 'row', zIndex: -1 },
  flex: { flex: 1 },
  corner: { position: 'absolute', top: 0, right: 0, width: 0, height: 0, borderLeftColor: 'transparent' },
});
