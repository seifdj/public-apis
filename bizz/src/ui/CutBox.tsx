import type { PropsWithChildren } from 'react';
import { StyleSheet, View, type ViewProps, type ViewStyle } from 'react-native';

import { cut as cutSizes, shadows } from '@/theme/theme';

export type CutSize = keyof typeof cutSizes | number;
const px = (size: CutSize): number => (typeof size === 'number' ? size : cutSizes[size]);

export interface CutShapeProps {
  color: string;
  /** Scale of the block: sets its corner radius. */
  cut?: CutSize;
  /** Kept for callers of the previous look (radius of the uncut corners); ignored. */
  radius?: number;
  /** Hairline around the block (white cards on a white page). */
  borderColor?: string;
  /** Soft lift under the block (a white card on a white page). */
  lifted?: boolean;
}

/**
 * Filled rounded block drawn behind the content of its parent. In the previous look this was "the
 * cut", a rectangle with a clipped corner; the names stayed so that every screen picked up the new
 * shape without being edited.
 */
export function CutShape({ color, cut = 'md', borderColor, lifted }: CutShapeProps) {
  return (
    <View pointerEvents="none" style={[styles.fill, { backgroundColor: color, borderRadius: px(cut) }, borderColor ? { borderWidth: StyleSheet.hairlineWidth * 2, borderColor } : null, lifted ? shadows.card : null]} />
  );
}

/** The previous look hid the top-right corner of photos with a triangle. Photos are simply rounded now. */
export function CutCorner(_props: { color: string; cut?: CutSize }) {
  return null;
}

export interface CutBoxProps extends Omit<ViewProps, 'children'>, PropsWithChildren {
  color: string;
  cut?: CutSize;
  radius?: number;
  style?: ViewStyle | (ViewStyle | false | null | undefined)[];
}

/** A view whose background is the rounded block. Give it padding and size through `style`, never a backgroundColor. */
export function CutBox({ color, cut, style, children, ...rest }: CutBoxProps) {
  return (
    <View {...rest} style={style}>
      <CutShape color={color} cut={cut} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  // zIndex -1: stays under every sibling, including SVG icons, which the web does not stack like views
  fill: { ...StyleSheet.absoluteFill, zIndex: -1 },
});
