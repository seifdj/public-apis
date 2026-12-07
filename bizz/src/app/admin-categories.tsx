import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet } from 'react-native';

import type { AdminCategory } from '@/features/admin/api';
import { useAdminActions, useAdminCategories } from '@/features/admin/hooks';
import { ValueSheet } from '@/features/admin/ValueSheet';
import { CategoryIcon } from '@/features/posts/CategoryPicker';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';
import { colors, spacing } from '@/theme/theme';
import { EmptyState, GlassCard, ListRow, PillButton, Screen, ScreenHeader, Text, Toggle } from '@/ui';
import { Plus } from '@/ui/icons';

/** Catégories : ajouter, renommer, activer ou désactiver. Jamais supprimer : des articles y sont rangés. */
export default function AdminCategoriesScreen() {
  const query = useAdminCategories();
  const { saveCategory } = useAdminActions();
  // 'new' = the sheet creates a category; a category = the sheet renames it
  const [editing, setEditing] = useState<AdminCategory | 'new' | null>(null);
  const categories = query.data ?? [];

  return (
    <Screen>
      <ScreenHeader title={fr.admin.categoriesTitle} />
      <PillButton label={fr.admin.addCategory} variant="accent" fullWidth icon={<Plus color={colors.textOnAccent} size={16} strokeWidth={2.8} />} onPress={() => setEditing('new')} testID="category-add" />
      <Text variant="caption" tone="secondary" style={styles.note}>
        {fr.admin.categoryNote}
      </Text>
      {query.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : query.isError ? (
        <EmptyState title={fr.admin.notAllowed} description={toUserMessage(query.error)} />
      ) : (
        <GlassCard padding={spacing.md} testID="category-list">
          {categories.map((c, i) => (
            <ListRow
              key={c.id}
              first={i === 0}
              icon={<CategoryIcon name={c.icon} color={c.is_active ? colors.primary : colors.muted} size={20} />}
              label={c.label}
              value={c.is_active ? fr.admin.categoryPosts(c.posts) : fr.admin.categoryHidden}
              onPress={() => setEditing(c)}
              right={
                <Toggle
                  accessibilityLabel={c.label}
                  value={c.is_active}
                  disabled={saveCategory.isPending}
                  onValueChange={(next) => saveCategory.mutate({ id: c.id, label: c.label, isActive: next }, { onError: (e) => Alert.alert(toUserMessage(e)) })}
                  testID={`category-toggle-${c.slug}`}
                />
              }
            />
          ))}
        </GlassCard>
      )}
      {editing ? (
        <ValueSheet
          key={editing === 'new' ? 'new' : editing.id}
          title={editing === 'new' ? fr.admin.addCategory : fr.admin.renameCategory}
          label={fr.admin.categoryName}
          initial={editing === 'new' ? '' : editing.label}
          maxLength={40}
          onClose={() => setEditing(null)}
          onConfirm={async (text) => {
            try {
              await saveCategory.mutateAsync(editing === 'new' ? { id: null, label: text, isActive: true } : { id: editing.id, label: text, isActive: editing.is_active });
            } catch (e) {
              throw new Error(toUserMessage(e));
            }
          }}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: spacing.xxxl },
  note: { marginVertical: spacing.md },
});
