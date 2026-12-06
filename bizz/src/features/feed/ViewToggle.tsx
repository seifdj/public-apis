import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { fr } from '@/i18n/fr';
import type { HomeView } from '@/store/ui';
import { colors, radius, shadows } from '@/theme/theme';
import { PressableScale } from '@/ui';

function GridGlyph({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      {[4, 13.5].flatMap((y) => [4, 13.5].map((x) => <Rect key={`${x}-${y}`} x={x} y={y} width={6.5} height={6.5} rx={1.8} stroke={color} strokeWidth={2} />))}
    </Svg>
  );
}

function FeedGlyph({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Rect x={5} y={4} width={14} height={11} rx={3} stroke={color} strokeWidth={2} />
      <Path d="M5 19.5h14" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

/** Two-position switch of the home: tiles in two columns, or one publication after the other. */
export function ViewToggle({ view, onChange }: { view: HomeView; onChange: (view: HomeView) => void }) {
  const options: { key: HomeView; label: string; Glyph: typeof GridGlyph }[] = [
    { key: 'grid', label: fr.feed.viewGrid, Glyph: GridGlyph },
    { key: 'feed', label: fr.feed.viewFeed, Glyph: FeedGlyph },
  ];
  return (
    <View style={styles.root} accessibilityRole="radiogroup" accessibilityLabel={fr.feed.viewLabel}>
      {options.map(({ key, label, Glyph }) => {
        const on = view === key;
        return (
          <PressableScale
            key={key}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            aria-selected={on}
            accessibilityLabel={label}
            onPress={() => onChange(key)}
            haptic="light"
            style={[styles.option, on && styles.on]}
            testID={`home-view-${key}`}
          >
            <Glyph color={on ? colors.text : colors.textSecondary} />
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', padding: 3, borderRadius: radius.pill, backgroundColor: colors.soft },
  option: { width: 46, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  on: { backgroundColor: colors.surface, ...shadows.card },
});
