import type { ViewStyle } from 'react-native';

import type { CardShape } from '@/lib/shopStyle';
import { colors, radius, shadows } from '@/theme/theme';

/**
 * How an article is drawn on a shop page, from the shape the seller chose:
 * `card` goes around the photo and its text, `photo` on the photo itself.
 *  - rounded: soft corners (the look of the app)
 *  - square: almost sharp corners
 *  - polaroid: a white print with the title on its margin
 *  - relief: an ink outline standing on a thick base
 */
/** Only what a photo and a plain block both accept. */
interface PhotoShape {
  borderRadius?: number;
  borderWidth?: number;
  borderBottomWidth?: number;
  borderColor?: string;
}

export function cardShape(shape: CardShape): { card: ViewStyle; photo: PhotoShape } {
  switch (shape) {
    case 'square':
      return { card: {}, photo: { borderRadius: 4 } };
    case 'polaroid':
      return { card: { backgroundColor: colors.surface, borderRadius: 6, padding: 6, paddingBottom: 10, ...shadows.card }, photo: { borderRadius: 3, borderWidth: 0 } };
    case 'relief':
      return { card: {}, photo: { borderRadius: radius.md, borderWidth: 2, borderBottomWidth: 5, borderColor: colors.text } };
    default:
      return { card: {}, photo: {} };
  }
}
