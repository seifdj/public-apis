import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { colors, fonts, fontScale } from '@/theme/theme';
import { Text } from '@/ui';
import { Sparkles } from '@/ui/icons';

/** Scrolling announcement across the top of a Bizz+ shop page ("Nouvelle collection samedi"). */
export function BannerTicker({ text, color }: { text: string; color: string }) {
  const [width, setWidth] = useState(0);
  const [x] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!width) return;
    x.setValue(0);
    const loop = Animated.loop(Animated.timing(x, { toValue: -width, duration: Math.max(width * 28, 6000), easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [width, x]);
  const item = (key: string, onLayout?: (w: number) => void) => (
    <View key={key} style={styles.item} onLayout={onLayout ? (e) => onLayout(e.nativeEvent.layout.width) : undefined}>
      <Text style={styles.text} numberOfLines={1}>
        {text}
      </Text>
      <Sparkles color={colors.text} size={14} />
    </View>
  );
  return (
    <View style={[styles.band, { backgroundColor: color }]} accessibilityRole="text" accessibilityLabel={text} testID="shop-banner">
      <Animated.View style={[styles.track, { transform: [{ translateX: x }] }]}>
        {item('a', setWidth)}
        {item('b')}
        {item('c')}
        {item('d')}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  band: { height: 34, overflow: 'hidden', justifyContent: 'center' },
  track: { flexDirection: 'row' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingRight: 14 },
  text: { fontFamily: fonts.bodyBold, ...fontScale.s14, color: colors.text },
});
