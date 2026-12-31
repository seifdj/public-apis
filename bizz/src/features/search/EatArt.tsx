import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';

const SOURCE = require('../../../assets/images/art/eat-burger.png');
/** Width / height of the picture. */
const RATIO = 480 / 350;

/**
 * The drawing on the « Où manger ? » card: a hungry burger and its fries, hand-inked, cut out like stickers and
 * tilted a little, the burger looking at the button beside it (drawn by scripts/art/eat-burger.mjs). Decorative: the card's label says what it does.
 */
export function EatArt({ width = 150 }: { width?: number }) {
  return <Image source={SOURCE} style={[styles.tilt, { width, height: width / RATIO }]} contentFit="contain" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />;
}

const styles = StyleSheet.create({
  tilt: { transform: [{ rotate: '-5deg' }] },
});
