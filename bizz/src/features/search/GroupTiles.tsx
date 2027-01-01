import { StyleSheet, View } from 'react-native';

import { Art, type Drawing } from '@/features/art/Art';
import { fr } from '@/i18n/fr';
import type { OfferGroup } from '@/lib/offer';
import { colors, fonts, fontScale, radius, spacing, washes } from '@/theme/theme';
import { PressableScale, Text } from '@/ui';
import { ChevronDown } from '@/ui/icons';

/** A bag for what is bought, a calendar for what is booked. */
const TILES: { group: OfferGroup; art: Drawing; wash: string }[] = [
  { group: 'objects', art: 'bag', wash: washes.peach },
  { group: 'services', art: 'calendar', wash: washes.lilac },
];

/**
 * The two doors of the search home (maquette « grandes tuiles », 2026-12-24): « Objets » and « Services ».
 * Pressing one opens its categories under the pair, pressing it again closes them. One open at a time.
 */
export function GroupTiles({ value, onChange }: { value: OfferGroup | null; onChange: (group: OfferGroup | null) => void }) {
  return (
    <View style={styles.row} accessibilityLabel={fr.search.groupLabel} testID="search-groups">
      {TILES.map(({ group, art, wash }) => {
        const open = value === group;
        return (
          <PressableScale
            key={group}
            accessibilityRole="button"
            accessibilityLabel={`${fr.search.groups[group]}, ${fr.search.groupSubs[group]}`}
            aria-expanded={open}
            onPress={() => onChange(open ? null : group)}
            pressedScale={0.97}
            style={[styles.tile, { backgroundColor: open ? colors.primary : wash }]}
            testID={`search-group-${group}`}
          >
            <View style={styles.top}>
              <Art name={art} width={44} height={40} onBlack={open} />
              <View style={[styles.chevron, open && styles.flipped]}>
                <ChevronDown color={colors.text} size={18} strokeWidth={2.4} />
              </View>
            </View>
            <View style={styles.names}>
              <Text style={[styles.name, open && styles.onInk]} numberOfLines={1}>
                {fr.search.groups[group]}
              </Text>
              <Text variant="caption" style={[styles.sub, open ? styles.onInkSub : null]} numberOfLines={1}>
                {fr.search.groupSubs[group]}
              </Text>
            </View>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, minHeight: 88, borderRadius: 24, paddingVertical: spacing.md, paddingLeft: 14, paddingRight: spacing.md, justifyContent: 'space-between', gap: spacing.sm },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chevron: { width: 28, height: 28, borderRadius: radius.pill, backgroundColor: colors.overPhoto, alignItems: 'center', justifyContent: 'center' },
  flipped: { transform: [{ rotate: '180deg' }] },
  // the name keeps its size when the text is enlarged a little, and the caption drops under it rather than off the tile
  names: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 },
  name: { fontFamily: fonts.display, ...fontScale.s17, letterSpacing: -0.4, color: colors.text },
  sub: { color: colors.text, opacity: 0.72 },
  onInk: { color: colors.textOnPrimary },
  onInkSub: { color: colors.onInkSecondary, opacity: 1 },
});
