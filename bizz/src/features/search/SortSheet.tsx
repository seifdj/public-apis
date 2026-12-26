import { StyleSheet, View } from 'react-native';

import { fr } from '@/i18n/fr';
import type { SearchSort } from '@/store/search';
import { colors, spacing } from '@/theme/theme';
import { PressableScale, Sheet, Text } from '@/ui';
import { Check } from '@/ui/icons';

export const SORTS: SearchSort[] = ['relevance', 'recent', 'price_asc', 'price_desc', 'distance'];

/** One tap to change the order of the results. "Distance" only makes sense around a place. */
export function SortSheet({ visible, sort, distanceAvailable, onChange, onClose }: { visible: boolean; sort: SearchSort; distanceAvailable: boolean; onChange: (sort: SearchSort) => void; onClose: () => void }) {
  const options = SORTS.filter((s) => s !== 'distance' || distanceAvailable);
  return (
    <Sheet visible={visible} onClose={onClose} title={fr.search.sort}>
      <View accessibilityRole="radiogroup">
        {options.map((s, i) => {
          const on = s === sort;
          return (
            <PressableScale
              key={s}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => onChange(s)}
              haptic="light"
              pressedScale={0.99}
              style={[styles.row, i > 0 && styles.separated]}
              testID={`sort-${s}`}
            >
              <Text variant={on ? 'bodyStrong' : 'body'} style={styles.label}>
                {fr.search.sorts[s]}
              </Text>
              {on ? <Check color={colors.text} size={20} /> : null}
            </PressableScale>
          );
        })}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52, gap: spacing.md },
  separated: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  label: { flex: 1 },
});
