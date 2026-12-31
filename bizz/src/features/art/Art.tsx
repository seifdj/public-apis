import { Image } from 'expo-image';

/**
 * The drawings of the app: a fine ink line, a light wash, the colours of the app only. They are drawn by
 * scripts/art/draw.mjs; `ratio` is the width of the picture over its height. `dark` is the same drawing with its
 * line in cream, for the ones shown on a black card.
 */
const DRAWINGS = {
  'eat-burger': { source: require('../../../assets/images/art/eat-burger.png'), dark: require('../../../assets/images/art/eat-burger-dark.png'), ratio: 480 / 344 },
  burger: { source: require('../../../assets/images/art/burger.png'), ratio: 360 / 279 },
  sandwich: { source: require('../../../assets/images/art/sandwich.png'), ratio: 360 / 204 },
  cup: { source: require('../../../assets/images/art/cup.png'), ratio: 244 / 360 },
  plate: { source: require('../../../assets/images/art/plate.png'), ratio: 360 / 240 },
  coin: { source: require('../../../assets/images/art/coin.png'), ratio: 345 / 360 },
  coins: { source: require('../../../assets/images/art/coins.png'), ratio: 360 / 235 },
  treat: { source: require('../../../assets/images/art/treat.png'), ratio: 360 / 319 },
  sneaker: { source: require('../../../assets/images/art/sneaker.png'), ratio: 360 / 213 },
  cake: { source: require('../../../assets/images/art/cake.png'), ratio: 360 / 237 },
  bag: { source: require('../../../assets/images/art/bag.png'), dark: require('../../../assets/images/art/bag-dark.png'), ratio: 360 / 350 },
  calendar: { source: require('../../../assets/images/art/calendar.png'), dark: require('../../../assets/images/art/calendar-dark.png'), ratio: 360 / 312 },
} as const;
export type Drawing = keyof typeof DRAWINGS;

export interface ArtProps {
  name: Drawing;
  /** The drawing fits in a box this wide and, when given, this tall. */
  width: number;
  height?: number;
  /** The drawing sits on a black card: its cream-line version is shown, when it has one. */
  onBlack?: boolean;
}

/** One drawing. Decorative: the card it sits on says what it does, so screen readers skip it. */
export function Art({ name, width, height, onBlack = false }: ArtProps) {
  const drawing = DRAWINGS[name];
  const source = onBlack && 'dark' in drawing ? drawing.dark : drawing.source;
  // the widest size that fits the box
  const w = height === undefined ? width : Math.min(width, height * drawing.ratio);
  return <Image source={source} style={{ width: w, height: w / drawing.ratio }} contentFit="contain" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />;
}
