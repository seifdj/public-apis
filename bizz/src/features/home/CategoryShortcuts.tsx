import { ScrollView, StyleSheet, View } from 'react-native';

import type { Category } from '@/lib/database.types';
import { fr } from '@/i18n/fr';
import { categoryTint, colors, fonts, fontScale, spacing } from '@/theme/theme';
import { PressableScale, Text } from '@/ui';
import { CategoryGlyph } from '@/ui/categoryIcons';
import { ChevronRight } from '@/ui/icons';

/**
 * Home (maquette I, 2026-12-06): the categories with the most posts around the place, as tinted pills
 * swiped sideways. A tap opens the results of that category nearby; the last pill opens the search home.
 */
export function CategoryShortcuts({ categories, onPick, onSeeAll }: { categories: Category[]; onPick: (category: Category) => void; onSeeAll: () => void }) {
  if (categories.length === 0) return null;
  return (
    <View accessibilityLabel={fr.feed.categories} testID="home-categories">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {categories.map((category) => (
          <PressableScale
            key={category.id}
            accessibilityRole="button"
            accessibilityLabel={category.label}
            onPress={() => onPick(category)}
            pressedScale={0.96}
            style={[styles.pill, { backgroundColor: categoryTint(category.slug) }]}
            testID={`home-category-${category.slug}`}
          >
            <View style={styles.disc}>
              <CategoryGlyph name={category.icon} color={colors.text} size={17} />
            </View>
            <Text style={styles.label}>{category.label}</Text>
          </PressableScale>
        ))}
        <PressableScale accessibilityRole="button" accessibilityLabel={fr.feed.allCategories} onPress={onSeeAll} pressedScale={0.96} style={[styles.pill, styles.all]} testID="home-category-all">
          <Text style={styles.label}>{fr.feed.allCategories}</Text>
          <ChevronRight color={colors.text} size={16} />
        </PressableScale>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: spacing.screen, gap: spacing.sm, paddingBottom: spacing.lg },
  pill: { height: 44, paddingLeft: 6, paddingRight: 15, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 8 },
  disc: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  label: { ...fontScale.s14, fontFamily: fonts.bodySemibold, color: colors.text },
  all: { paddingLeft: 16, paddingRight: 11, gap: 3, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.chipBorder },
});
