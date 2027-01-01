import { type ReactNode, useEffect } from 'react';
import { type DimensionValue, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { fr } from '@/i18n/fr';
import { colors, media, radius, spacing } from '@/theme/theme';

/**
 * What a screen shows while its content loads: grey shapes laid out like the content to come (a list, a grid of
 * photos, a shop page…), instead of a wheel in the middle of an empty screen. The eye already knows where things
 * will be, and the wait feels shorter. One breathing animation for the whole set, not one per shape.
 */
export type LoadingKind = 'list' | 'grid' | 'cards' | 'form' | 'shop' | 'post' | 'chat' | 'top' | 'reel';

function Bone({ width = '100%', height = 14, round = false, style }: { width?: DimensionValue; height?: number; round?: boolean; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.bone, { width, height, borderRadius: round ? radius.pill : radius.sm }, style]} />;
}

const times = (n: number, render: (i: number) => ReactNode) => Array.from({ length: n }, (_, i) => render(i));

/** A picture tile with its two lines of text under it. */
function Tile() {
  return (
    <View style={styles.flex}>
      {/* its height comes from its width: the upright format of every photo of the app */}
      <View style={[styles.bone, styles.photo]} />
      <Bone width="60%" height={11} style={styles.gapSm} />
      <Bone width="85%" style={styles.gapXs} />
    </View>
  );
}

function Grid({ columns, rows }: { columns: number; rows: number }) {
  return (
    <View style={styles.grid}>
      {times(rows, (r) => (
        <View key={r} style={styles.row}>
          {times(columns, (c) => (
            <Tile key={c} />
          ))}
        </View>
      ))}
    </View>
  );
}

/** A line of a list: a round picture, a name, a quieter second line. */
function Rows({ n }: { n: number }) {
  return (
    <View style={styles.rows}>
      {times(n, (i) => (
        <View key={i} style={styles.line}>
          <Bone width={44} height={44} round />
          <View style={styles.lineText}>
            <Bone width={i % 2 ? '45%' : '60%'} />
            <Bone width={i % 2 ? '75%' : '55%'} height={11} />
          </View>
        </View>
      ))}
    </View>
  );
}

const SHAPES: Record<LoadingKind, (columns: number) => ReactNode> = {
  list: () => <Rows n={7} />,
  grid: (columns) => <Grid columns={columns} rows={2} />,
  cards: () => (
    <View style={styles.stack}>
      <Bone height={104} style={styles.card} />
      <View style={styles.row}>
        {times(3, (i) => (
          <Bone key={i} height={76} style={[styles.flex, styles.card]} />
        ))}
      </View>
      <Bone height={132} style={styles.card} />
      <Bone height={88} style={styles.card} />
    </View>
  ),
  form: () => (
    <View style={styles.stack}>
      {times(4, (i) => (
        <View key={i} style={styles.field}>
          <Bone width="35%" height={11} />
          <Bone height={50} style={styles.input} />
        </View>
      ))}
      <Bone height={52} round style={styles.gapMd} />
    </View>
  ),
  shop: () => (
    <View>
      <Bone height={150} style={styles.cover} />
      <Bone width={84} height={84} round style={styles.avatar} />
      <Bone width="65%" height={26} style={styles.gapMd} />
      <Bone width="45%" height={11} style={styles.gapSm} />
      <Bone width="90%" style={styles.gapMd} />
      <Bone width="70%" style={styles.gapXs} />
      <View style={styles.gapLg}>
        <Grid columns={2} rows={1} />
      </View>
    </View>
  ),
  post: () => (
    <View>
      <Bone height={420} style={styles.cover} />
      <Bone width="75%" height={26} style={styles.gapLg} />
      <Bone width={110} height={34} round style={styles.gapMd} />
      <Bone width="55%" height={11} style={styles.gapMd} />
      <Bone width="92%" style={styles.gapMd} />
      <Bone width="80%" style={styles.gapXs} />
    </View>
  ),
  chat: () => (
    <View style={styles.chat}>
      <Bone width="62%" height={46} style={styles.bubble} />
      <Bone width="48%" height={46} style={[styles.bubble, styles.mine]} />
      <Bone width="70%" height={64} style={styles.bubble} />
      <Bone width="40%" height={46} style={[styles.bubble, styles.mine]} />
    </View>
  ),
  top: () => (
    <View style={styles.stack}>
      <Bone height={190} style={styles.block} />
      <View style={styles.row}>
        <Bone height={160} style={[styles.flex, styles.card]} />
        <Bone height={160} style={[styles.flex, styles.card]} />
      </View>
      <Rows n={3} />
    </View>
  ),
  reel: () => (
    <View style={styles.reel}>
      <Bone width="45%" height={12} />
      <Bone width="80%" height={24} style={styles.gapSm} />
      <Bone width={90} height={30} round style={styles.gapMd} />
      <Bone width={190} height={44} round style={styles.gapMd} />
    </View>
  ),
};

export function LoadingShapes({ kind, columns = 2, style }: { kind: LoadingKind; columns?: number; style?: StyleProp<ViewStyle> }) {
  const opacity = useSharedValue(0.55);
  useEffect(() => {
    opacity.set(withRepeat(withTiming(1, { duration: 800, easing: Easing.inOut(Easing.ease) }), -1, true));
  }, [opacity]);
  const breathing = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <Animated.View accessibilityRole="progressbar" accessibilityLabel={fr.common.loading} style={[kind === 'reel' ? styles.fill : styles.root, breathing, style]} testID="loading-shapes">
      {SHAPES[kind](columns)}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { alignSelf: 'stretch', paddingTop: spacing.sm },
  fill: { flex: 1, alignSelf: 'stretch' },
  flex: { flex: 1 },
  bone: { backgroundColor: colors.mutedSoft },
  gapXs: { marginTop: 6 },
  gapSm: { marginTop: spacing.sm },
  gapMd: { marginTop: spacing.md },
  gapLg: { marginTop: spacing.xl },
  stack: { gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.md },
  grid: { gap: spacing.lg },
  photo: { aspectRatio: media.aspect, borderRadius: radius.lg },
  rows: { gap: spacing.lg },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  lineText: { flex: 1, gap: spacing.sm },
  card: { borderRadius: radius.lg },
  block: { borderRadius: radius.xl },
  field: { gap: spacing.sm },
  input: { borderRadius: radius.md },
  cover: { borderRadius: radius.lg },
  avatar: { marginTop: -42, marginLeft: spacing.sm, borderWidth: 3, borderColor: colors.background },
  chat: { gap: spacing.md, paddingTop: spacing.lg },
  bubble: { borderRadius: radius.lg },
  mine: { alignSelf: 'flex-end' },
  // the bottom left of a reel: where the shop, the title, the price and the button will be
  reel: { flex: 1, justifyContent: 'flex-end', padding: spacing.screen, paddingBottom: spacing.xl },
});
