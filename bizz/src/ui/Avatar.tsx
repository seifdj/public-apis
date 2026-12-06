import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { colors, sizes, tintAt } from '@/theme/theme';
import { Text } from '@/ui/Text';

export interface AvatarProps {
  uri?: string | null;
  name: string;
  size?: number;
  /** Round by default; the shop studio also offers rounded squares and a leaf (three round corners). */
  shape?: 'round' | 'squircle' | 'leaf';
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

/** Stable colour per name, so a shop keeps its tint everywhere. */
function tintFor(name: string): string {
  let sum = 0;
  for (let i = 0; i < name.length; i++) sum += name.charCodeAt(i);
  return tintAt(sum);
}

/** Square avatar with soft corners. Without a photo: initials on one of the theme tints. */
export function Avatar({ uri, name, size = sizes.avatarMd, shape = 'round' }: AvatarProps) {
  const r = shape === 'squircle' ? size * 0.3 : size / 2; // round, like every profile picture of the app
  const corners = shape === 'leaf' ? { borderRadius: r, borderBottomLeftRadius: size * 0.08 } : { borderRadius: r };
  if (uri) return <Image source={{ uri }} style={{ width: size, height: size, ...corners }} accessibilityLabel={name} contentFit="cover" transition={150} />;
  return (
    <View style={[styles.fallback, { width: size, height: size, backgroundColor: tintFor(name) }, corners]} accessibilityLabel={name}>
      <Text variant={size >= sizes.avatarLg ? 'h2' : 'bodyStrong'} style={[styles.initials, size < 40 && styles.small, size < 28 && styles.tiny]}>
        {initials(name)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: { alignItems: 'center', justifyContent: 'center' },
  initials: { color: colors.text },
  small: { fontSize: 12, lineHeight: 16 },
  tiny: { fontSize: 8.5, lineHeight: 11 },
});
