import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';

const SOURCE = require('../../../assets/images/art/eat-burger.png');
/** Width / height of the picture. */
const RATIO = 420 / 331;

/**
 * The drawing on the « Où manger ? » card: a hungry burger, hand-inked, cut out like a sticker and tilted a little,
 * looking at the button beside it (drawn by scripts/art/eat-burger.mjs). Decorative: the card's label says what it does.
 */
export function EatArt({ width = 132 }: { width?: number }) {
  return <Image source={SOURCE} style={[styles.tilt, { width, height: width / RATIO }]} contentFit="contain" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />;
}

const styles = StyleSheet.create({
  tilt: { transform: [{ rotate: '-5deg' }] },
});
