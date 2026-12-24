import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { Frame } from '@/lib/shopStyle';
import { colors, shadows } from '@/theme/theme';
import { Avatar } from '@/ui';

/** Scalloped badge (12 bumps) on a 100 x 100 grid. */
const FLOWER = (() => {
  const n = 12;
  const pts: string[] = [];
  for (let i = 0; i <= n * 2; i++) {
    const a = (Math.PI * i) / n - Math.PI / 2;
    const r = i % 2 === 0 ? 50 : 43;
    pts.push(`${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join(' L')}Z`;
})();

export interface FramedAvatarProps {
  name: string;
  uri: string | null;
  size: number;
  frame: Frame;
  color: string;
  color2?: string | null;
  /** Colour of the page behind the picture (the thin gap between the ring and the photo). */
  paper?: string;
}

/** The shop picture in its frame: a ring (gradient with two colours), a rounded square, a leaf, an arch, a flower badge or a tilted sticker. */
export function FramedAvatar({ name, uri, size, frame, color, color2, paper = colors.background }: FramedAvatarProps) {
  const ring = color2 ? [color, color2] : [color, color];
  if (frame === 'flower') {
    const outer = size + 22;
    return (
      <View style={{ width: outer, height: outer, alignItems: 'center', justifyContent: 'center' }} testID="frame-flower">
        <Svg width={outer} height={outer} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
          <Path d={FLOWER} fill={color} />
        </Svg>
        {color2 ? <View style={[styles.flowerInner, { width: size + 6, height: size + 6, borderRadius: (size + 6) / 2, backgroundColor: color2 }]} /> : null}
        <Avatar name={name} uri={uri} size={size - 2} />
      </View>
    );
  }
  if (frame === 'sticker') {
    return (
      <View style={{ width: size + 12, height: size + 12, transform: [{ rotate: '-5deg' }] }} testID="frame-sticker">
        <View style={[styles.stickerBack, { width: size + 8, height: size + 8, backgroundColor: color2 ?? color }]} />
        <View style={[styles.sticker, shadows.floating]}>
          <Avatar name={name} uri={uri} size={size} shape="squircle" />
        </View>
      </View>
    );
  }
  const shape = frame === 'squircle' ? 'squircle' : frame === 'cut' ? 'leaf' : frame === 'arch' ? 'arch' : 'round';
  const outerRadius = shape === 'round' || shape === 'arch' ? 999 : (size + 10) * 0.3;
  const corners =
    shape === 'leaf'
      ? { borderRadius: outerRadius, borderBottomLeftRadius: 6 }
      : shape === 'arch'
        ? { borderTopLeftRadius: outerRadius, borderTopRightRadius: outerRadius, borderBottomLeftRadius: (size + 10) * 0.16, borderBottomRightRadius: (size + 10) * 0.16 }
        : { borderRadius: outerRadius };
  return (
    <LinearGradient colors={ring as [string, string]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.ring, corners]} testID={`frame-${frame}`}>
      <View style={[styles.gap, corners, { backgroundColor: paper }]}>
        <Avatar name={name} uri={uri} size={size} shape={shape} />
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  ring: { padding: 2.5 },
  gap: { padding: 2.5, backgroundColor: colors.background },
  flowerInner: { position: 'absolute' },
  stickerBack: { position: 'absolute', left: 8, top: 8, borderRadius: 26 },
  sticker: { padding: 4, backgroundColor: colors.surface, borderRadius: 28 },
});
