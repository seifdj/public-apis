import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { colors, sizes, tintAt } from '@/theme/theme';
import { Text } from '@/ui/Text';

export interface AvatarProps {
  uri?: string | null;
  name: string;
  size?: number;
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
export function Avatar({ uri, name, size = sizes.avatarMd }: AvatarProps) {
  const r = size / 2; // round, like every profile picture of the app
  if (uri) return <Image source={{ uri }} style={{ width: size, height: size, borderRadius: r }} accessibilityLabel={name} contentFit="cover" transition={150} />;
  return (
    <View style={[styles.fallback, { width: size, height: size, borderRadius: r, backgroundColor: tintFor(name) }]} accessibilityLabel={name}>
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
