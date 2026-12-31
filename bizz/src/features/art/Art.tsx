import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';

/**
 * The drawings of the app, hand-inked and cut out like stickers (a cream border follows each one, so it reads on a
 * sand card and on a black one). They are drawn by scripts/art/draw.mjs; `ratio` is the width of the picture over
 * its height.
 */
const DRAWINGS = {
  'eat-burger': { source: require('../../../assets/images/art/eat-burger.png'), ratio: 480 / 350 },
  burger: { source: require('../../../assets/images/art/burger.png'), ratio: 360 / 284 },
  sandwich: { source: require('../../../assets/images/art/sandwich.png'), ratio: 360 / 209 },
  cup: { source: require('../../../assets/images/art/cup.png'), ratio: 252 / 360 },
  plate: { source: require('../../../assets/images/art/plate.png'), ratio: 360 / 240 },
  coin: { source: require('../../../assets/images/art/coin.png'), ratio: 359 / 360 },
  coins: { source: require('../../../assets/images/art/coins.png'), ratio: 360 / 232 },
  treat: { source: require('../../../assets/images/art/treat.png'), ratio: 360 / 320 },
  sneaker: { source: require('../../../assets/images/art/sneaker.png'), ratio: 360 / 213 },
  cake: { source: require('../../../assets/images/art/cake.png'), ratio: 360 / 238 },
  bag: { source: require('../../../assets/images/art/bag.png'), ratio: 360 / 357 },
  calendar: { source: require('../../../assets/images/art/calendar.png'), ratio: 360 / 317 },
} as const;
export type Drawing = keyof typeof DRAWINGS;

export interface ArtProps {
  name: Drawing;
  /** The drawing fits in a box this wide and, when given, this tall. */
  width: number;
  height?: number;
  /** Tilted a little, like a sticker put down by hand. */
  tilt?: boolean;
}

/** One drawing. Decorative: the card it sits on says what it does, so screen readers skip it. */
export function Art({ name, width, height, tilt = false }: ArtProps) {
  const { source, ratio } = DRAWINGS[name];
  // the widest size that fits the box
  const w = height === undefined ? width : Math.min(width, height * ratio);
  return <Image source={source} style={[{ width: w, height: w / ratio }, tilt && styles.tilt]} contentFit="contain" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />;
}

const styles = StyleSheet.create({
  tilt: { transform: [{ rotate: '-5deg' }] },
});
