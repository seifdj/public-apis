import { useId } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Circle, Defs, Path, Pattern, Rect } from 'react-native-svg';

import type { Backdrop } from '@/lib/shopStyle';

/** `#RRGGBB` + opacity. */
export const alpha = (hex: string, a: number) =>
  `${hex}${Math.round(Math.min(Math.max(a, 0), 1) * 255)
    .toString(16)
    .padStart(2, '0')}`;

/**
 * Background of the top of a shop page, in the shop colours: plain, tinted, or one of the Bizz+ patterns
 * (dots, stripes, waves, grid, confetti). Drawn behind the content, never under the photo grid.
 */
export function ShopBackdrop({ kind, color, color2 }: { kind: Backdrop; color: string; color2?: string | null }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  if (kind === 'plain') return null;
  const second = color2 ?? color;
  const tile = (() => {
    switch (kind) {
      case 'dots':
        return { w: 18, h: 18, shapes: <Circle cx={9} cy={9} r={2.4} fill={alpha(color, 0.45)} /> };
      case 'stripes':
        return { w: 22, h: 22, shapes: <Path d="M-2 24L24 -2 M-13 13L13 -13 M9 35L35 9" stroke={alpha(color, 0.3)} strokeWidth={5} /> };
      case 'waves':
        return { w: 48, h: 20, shapes: <Path d="M0 10 Q12 2 24 10 T48 10" stroke={alpha(color, 0.4)} strokeWidth={2.5} fill="none" strokeLinecap="round" /> };
      case 'grid':
        return { w: 24, h: 24, shapes: <Path d="M0 0.75H24 M0.75 0V24" stroke={alpha(color, 0.38)} strokeWidth={1.5} /> };
      case 'confetti':
        return {
          w: 96,
          h: 96,
          shapes: (
            <>
              <Circle cx={12} cy={14} r={4} fill={alpha(color, 0.5)} />
              <Rect x={58} y={8} width={9} height={9} rx={2} fill={alpha(second, 0.55)} transform="rotate(20 62 12)" />
              <Path d="M30 52 q6 -8 12 0 t12 0" stroke={alpha(second, 0.6)} strokeWidth={3} fill="none" strokeLinecap="round" />
              <Path d="M78 46 l7 12 h-14 z" fill={alpha(color, 0.42)} />
              <Circle cx={70} cy={82} r={3} fill={alpha(second, 0.5)} />
              <Rect x={10} y={74} width={14} height={4} rx={2} fill={alpha(color, 0.45)} transform="rotate(-30 17 76)" />
            </>
          ),
        };
      default:
        return null;
    }
  })();
  return (
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
      <Rect x={0} y={0} width="100%" height="100%" fill={alpha(color, kind === 'tint' ? 0.16 : 0.1)} />
      {tile ? (
        <>
          <Defs>
            <Pattern id={`bd${id}`} patternUnits="userSpaceOnUse" width={tile.w} height={tile.h}>
              {tile.shapes}
            </Pattern>
          </Defs>
          <Rect x={0} y={0} width="100%" height="100%" fill={`url(#bd${id})`} />
        </>
      ) : null}
    </Svg>
  );
}
