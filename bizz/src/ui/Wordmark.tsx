import { View } from 'react-native';

import { APP_NAME } from '@/config/brand';
import { colors } from '@/theme/theme';
import { BizzLogo } from '@/ui/icons';

/** The logo as a header. `size` is its height. */
export function Wordmark({ size = 26, color = colors.text }: { size?: number; color?: string }) {
  return (
    <View accessibilityRole="header" accessibilityLabel={APP_NAME}>
      <BizzLogo size={size} color={color} />
    </View>
  );
}
