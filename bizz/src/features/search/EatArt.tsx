import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { colors, illustration } from '@/theme/theme';

const SEEDS: [number, number, number][] = [
  [30, 48, -24],
  [46, 42, 8],
  [62, 47, 22],
  [38, 58, -6],
  [56, 59, 14],
  [73, 59, 30],
  [21, 60, -34],
];

/**
 * The drawing on the « Où manger ? » card: a burger in front of a cone of fries, in flat shapes and the colours of
 * the app, made for an ink background. Decorative: the card's own label says what it does.
 */
export function EatArt({ width = 132 }: { width?: number }) {
  return (
    <Svg width={width} height={(width * 118) / 132} viewBox="0 0 132 118" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {/* fries, behind */}
      <G transform="rotate(10 98 60)">
        <Rect x={80} y={20} width={7} height={44} rx={3.5} fill={illustration.cheese} />
        <Rect x={88.5} y={10} width={7} height={54} rx={3.5} fill={illustration.fry} />
        <Rect x={97} y={16} width={7} height={48} rx={3.5} fill={illustration.cheese} />
        <Rect x={105.5} y={24} width={7} height={40} rx={3.5} fill={illustration.fry} />
        <Path d="M75 46 H118 L112 88 Q111 93 106 93 H87 Q82 93 81 88 Z" fill={colors.accent} />
        <Circle cx={99} cy={70} r={6.5} fill={illustration.cream} />
      </G>
      {/* burger, in front: bottom bun, patty, cheese with its drip, lettuce, top bun and its seeds */}
      <G transform="rotate(-5 48 74)">
        <Path d="M9 98 H87 V102 Q87 112 77 112 H19 Q9 112 9 102 Z" fill={illustration.bun} />
        <Rect x={6} y={82} width={84} height={13} rx={6.5} fill={illustration.patty} />
        <Path d="M7 70 H89 V84 H72 L63 95 L54 84 H7 Z" fill={illustration.cheese} />
        <Path d="M4 68 H92 V73 Q87 83 81 76 Q75 70 69 76 Q63 83 57 76 Q51 70 45 76 Q39 83 33 76 Q27 70 21 76 Q15 83 9 76 Q6 72 4 73 Z" fill={colors.highlight} />
        <Path d="M8 70 C8 44 26 33 48 33 C70 33 88 44 88 70 Z" fill={illustration.bun} />
        {SEEDS.map(([x, y, turn]) => (
          <Ellipse key={`${x}-${y}`} cx={x} cy={y} rx={3.4} ry={1.7} fill={illustration.cream} transform={`rotate(${turn} ${x} ${y})`} />
        ))}
      </G>
      {/* sparks */}
      <Path d="M16 6 L18.6 13.4 L26 16 L18.6 18.6 L16 26 L13.4 18.6 L6 16 L13.4 13.4 Z" fill={colors.highlight} />
      <Circle cx={58} cy={14} r={3} fill={colors.accent} />
      <Circle cx={124} cy={108} r={3.5} fill={illustration.cream} />
    </Svg>
  );
}
