import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, type ViewStyle } from 'react-native';

import { gradients, radius } from '@/theme/theme';

/**
 * Orange light in the lower left corner of an ink block (quota card, mode card, profile header).
 * It fades to nothing well before the top right, so the cut corner stays clean. Put it right after
 * the block's shape, and give it the block's corner radius when it is not the default.
 */
export function Ember({ corner = radius.md, style }: { corner?: number; style?: ViewStyle }) {
  return <LinearGradient pointerEvents="none" colors={gradients.ember} locations={[0, 0.45, 1]} start={{ x: 0, y: 1 }} end={{ x: 0.72, y: 0.1 }} style={[styles.root, { borderRadius: corner }, style]} />;
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, overflow: 'hidden', zIndex: -1 },
});
