import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { fr } from '@/i18n/fr';
import type { HomeView, SearchView } from '@/store/ui';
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

function ListGlyph({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      {[4, 13.5].map((y) => (
        <Rect key={y} x={3.5} y={y} width={6.5} height={6.5} rx={1.8} stroke={color} strokeWidth={2} />
      ))}
      <Path d="M13.5 6h7 M13.5 9h4.5 M13.5 15.5h7 M13.5 18.5h4.5" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

type Option<T extends string> = { key: T; label: string; Glyph: typeof GridGlyph };

function TwoWay<T extends string>({ view, onChange, options, label, testPrefix }: { view: T; onChange: (view: T) => void; options: Option<T>[]; label: string; testPrefix: string }) {
  return (
    <View style={styles.root} accessibilityRole="radiogroup" accessibilityLabel={label}>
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
            testID={`${testPrefix}-${key}`}
          >
            <Glyph color={on ? colors.text : colors.textSecondary} />
          </PressableScale>
        );
      })}
    </View>
  );
}

/** Two-position switch of the home: tiles in two columns, or one publication after the other. */
export function ViewToggle({ view, onChange }: { view: HomeView; onChange: (view: HomeView) => void }) {
  const options: Option<HomeView>[] = [
    { key: 'grid', label: fr.feed.viewGrid, Glyph: GridGlyph },
    { key: 'feed', label: fr.feed.viewFeed, Glyph: FeedGlyph },
  ];
  return <TwoWay view={view} onChange={onChange} options={options} label={fr.feed.viewLabel} testPrefix="home-view" />;
}

/**
 * The same choice as one round button, for a row with no room for two: it shows the view a tap switches to,
 * and says it to a screen reader.
 */
export function ViewSwitch({ view, onChange }: { view: HomeView; onChange: (view: HomeView) => void }) {
  const next: HomeView = view === 'grid' ? 'feed' : 'grid';
  const Glyph = next === 'grid' ? GridGlyph : FeedGlyph;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={next === 'grid' ? fr.feed.viewGrid : fr.feed.viewFeed}
      onPress={() => onChange(next)}
      haptic="light"
      hitSlop={6}
      style={styles.single}
      testID="home-view-switch"
    >
      <Glyph color={colors.text} />
    </PressableScale>
  );
}

/** Same switch for search results: photos in two columns, or one row per result with its details. */
export function SearchViewToggle({ view, onChange }: { view: SearchView; onChange: (view: SearchView) => void }) {
  const options: Option<SearchView>[] = [
    { key: 'grid', label: fr.search.viewGrid, Glyph: GridGlyph },
    { key: 'list', label: fr.search.viewList, Glyph: ListGlyph },
  ];
  return <TwoWay view={view} onChange={onChange} options={options} label={fr.search.viewLabel} testPrefix="search-view" />;
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', padding: 3, borderRadius: radius.pill, backgroundColor: colors.soft },
  option: { width: 46, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  on: { backgroundColor: colors.surface, ...shadows.card },
  single: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.soft },
});
