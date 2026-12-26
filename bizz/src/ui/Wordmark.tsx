import { View } from 'react-native';

import { APP_NAME } from '@/config/brand';
import { colors } from '@/theme/theme';
import { BizzMark } from '@/ui/icons';

/**
 * The logo as a header: the symbol, read as the app name. `size` is the height of the letters the
 * text logo had; the symbol is drawn a third taller so it weighs about the same.
 */
export function Wordmark({ size = 26, color = colors.text }: { size?: number; color?: string }) {
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={APP_NAME}>
      <BizzMark size={Math.round(size * 1.35)} color={color} />
    </View>
  );
}
