import { ChevronDown, X } from '@/ui/icons';
import { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCategories } from '@/features/posts/hooks';
import { fr } from '@/i18n/fr';
import type { Category, PostType } from '@/lib/database.types';
import { categoriesForTypes } from '@/lib/offer';
import { colors, radius, spacing, tintAt } from '@/theme/theme';
import { CutShape, Halos, IconButton, Text } from '@/ui';
import { CategoryGlyph } from '@/ui/categoryIcons';

/** The drawing of a category (`categories.icon`), see `src/ui/categoryIcons.tsx`. */
export function CategoryIcon({ name, color = colors.primary, size = 22 }: { name: string; color?: string; size?: number }) {
  return <CategoryGlyph name={name} color={color} size={size} />;
}

export interface CategoryPickerProps {
  value: number | null;
  onChange: (category: Category) => void;
  error?: string | null;
  /** What the shop offers: only the categories of its sides are listed (0058), plus the one already chosen. */
  types?: readonly PostType[];
}

export function CategoryPicker({ value, onChange, error, types = [] }: CategoryPickerProps) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const all = useCategories().data ?? [];
  const selected = all.find((c) => c.id === value) ?? null;
  const categories = categoriesForTypes(all, types, [value]);

  return (
    <View style={styles.root}>
      <Text variant="label" tone="secondary" style={styles.label}>
        {fr.post.category}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${fr.post.category}${selected ? `, ${selected.label}` : ''}`}
        onPress={() => setOpen(true)}
        style={[styles.box, !!error && styles.boxError]}
        testID="category-field"
      >
        {selected ? <CategoryIcon name={selected.icon} size={18} /> : null}
        <Text variant="bodyStrong" tone={selected ? 'default' : 'muted'} style={styles.flex} numberOfLines={1}>
          {selected?.label ?? fr.post.categoryPlaceholder}
        </Text>
        <ChevronDown color={colors.muted} size={18} />
      </Pressable>
      {error ? (
        <Text variant="caption" tone="danger">
          {error}
        </Text>
      ) : null}

      <Modal visible={open} animationType={Platform.OS === 'web' ? 'none' : 'slide'} onRequestClose={() => setOpen(false)} presentationStyle="pageSheet">
        <View style={[styles.modal, { paddingTop: insets.top + spacing.lg }]}>
          <Halos />
          <View style={styles.modalHeader}>
            <Text variant="h2" style={styles.flex}>
              {fr.post.category}
            </Text>
            <IconButton label={fr.common.close} icon={<X color={colors.primary} size={20} />} onPress={() => setOpen(false)} />
          </View>
          <ScrollView contentContainerStyle={[styles.grid, { paddingBottom: insets.bottom + spacing.xl }]} showsVerticalScrollIndicator={false}>
            {categories.map((category, index) => {
              const active = category.id === value;
              return (
                <Pressable
                  key={category.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    onChange(category);
                    setOpen(false);
                  }}
                  style={({ pressed }) => [styles.cell, active && styles.cellActive, pressed && styles.pressed]}
                  testID={`category-${category.slug}`}
                >
                  <View style={styles.cellIcon}>
                    <CutShape color={active ? colors.primary : tintAt(index)} cut="md" />
                    <CategoryIcon name={category.icon} color={active ? colors.textOnPrimary : colors.primary} size={24} />
                  </View>
                  <Text variant="caption" align="center" numberOfLines={2}>
                    {category.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 6 },
  label: { paddingHorizontal: 4 },
  flex: { flex: 1 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.glassOpaque,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  boxError: { borderColor: colors.danger },
  modal: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screen },
  modalHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  cell: {
    width: '30.5%',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.lg,
    backgroundColor: colors.glassOpaque,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  cellActive: { borderColor: colors.primary },
  cellIcon: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
});
