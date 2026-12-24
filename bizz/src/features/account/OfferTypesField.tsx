import { Pressable, StyleSheet, View } from 'react-native';

import { fr } from '@/i18n/fr';
import type { PostType } from '@/lib/database.types';
import { OFFER_GROUPS, type OfferGroup, toggleOfferType } from '@/lib/offer';
import { colors, radius, spacing } from '@/theme/theme';
import { Text } from '@/ui';
import { Check, KeyRound, Package, Palette, Wrench } from '@/ui/icons';

const ICONS: Record<PostType, typeof Package> = { object: Package, service: Wrench, creation: Palette, rental: KeyRound };

const GROUPS: OfferGroup[] = ['objects', 'services'];

/**
 * "Ce que tu proposes": objects, creations, services, rentals, under the two sides the client searches by
 * (« à acheter », « à réserver »). Several at once, at least one.
 */
export function OfferTypesField({ value, onChange, error = false }: { value: PostType[]; onChange: (next: PostType[]) => void; error?: boolean }) {
  return (
    <View style={styles.root}>
      <View style={styles.head}>
        <Text variant="h3">{fr.offer.title}</Text>
        <Text variant="caption" tone="secondary">
          {fr.offer.hint}
        </Text>
      </View>
      {GROUPS.map((group) => (
        <View key={group} style={styles.group}>
          <Text variant="label" tone="secondary">
            {fr.offer.groups[group]}
          </Text>
          <View style={styles.grid} accessibilityRole="list">
            {OFFER_GROUPS[group].map((t) => {
              const selected = value.includes(t);
              const Icon = ICONS[t];
              return (
                <Pressable
                  key={t}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`${fr.offer.types[t]}, ${fr.offer.examples[t]}`}
                  onPress={() => onChange(toggleOfferType(value, t))}
                  style={({ pressed }) => [styles.card, selected && styles.cardSelected, pressed && styles.pressed]}
                  testID={`offer-${t}`}
                >
                  <View style={styles.cardTop}>
                    <Icon color={colors.text} size={22} />
                    <View style={[styles.box, selected && styles.boxSelected]}>{selected ? <Check color={colors.textOnPrimary} size={14} strokeWidth={3} /> : null}</View>
                  </View>
                  <Text variant="bodyStrong">{fr.offer.types[t]}</Text>
                  <Text variant="caption" tone="secondary" numberOfLines={2}>
                    {fr.offer.examples[t]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
      {error && value.length === 0 ? (
        <Text variant="caption" tone="danger" accessibilityLiveRegion="polite" testID="offer-error">
          {fr.offer.needOne}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  head: { gap: 2 },
  group: { gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  card: { flexBasis: '48%', flexGrow: 1, gap: 4, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  cardSelected: { borderColor: colors.text, borderWidth: 1.5, backgroundColor: colors.soft },
  pressed: { opacity: 0.7 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  box: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.fieldBorder, alignItems: 'center', justifyContent: 'center' },
  boxSelected: { backgroundColor: colors.text, borderColor: colors.text },
});
