import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { AdminCategory } from '@/features/admin/api';
import { useAdminActions, useAdminCategories } from '@/features/admin/hooks';
import { ValueSheet } from '@/features/admin/ValueSheet';
import { CategoryIcon } from '@/features/posts/CategoryPicker';
import { AdminHeader } from '@/features/admin/AdminHeader';
import { fr } from '@/i18n/fr';
import { say } from '@/lib/dialog';
import { toUserMessage } from '@/lib/errors';
import { colors, spacing } from '@/theme/theme';
import { type Column, DataTable, EmptyState, GlassCard, ListRow, LoadingShapes, PillButton, Screen, ScreenHeader, Text, Toggle } from '@/ui';
import { Plus } from '@/ui/icons';
import { useDesktop } from '@/ui/useDesktop';

/** Catégories : ajouter, renommer, activer ou désactiver. Jamais supprimer : des articles y sont rangés. */
export default function AdminCategoriesScreen() {
  const query = useAdminCategories();
  const { saveCategory } = useAdminActions();
  // 'new' = the sheet creates a category; a category = the sheet renames it
  const [editing, setEditing] = useState<AdminCategory | 'new' | null>(null);
  const categories = query.data ?? [];
  const desktop = useDesktop();
  // a computer screen: the categories as a table
  const columns: Column<AdminCategory>[] = [
    {
      key: 'category',
      title: fr.admin.columns.category,
      flex: 3,
      render: (c) => (
        <View style={styles.name}>
          <CategoryIcon name={c.icon} color={c.is_active ? colors.primary : colors.muted} size={20} />
          <Text variant="bodyStrong" numberOfLines={1}>
            {c.label}
          </Text>
        </View>
      ),
    },
    { key: 'posts', title: fr.admin.columns.posts, width: 130, render: (c) => String(c.posts) },
    { key: 'state', title: fr.admin.columns.state, width: 210, render: (c) => (c.is_active ? fr.admin.categoryShown : fr.admin.categoryHidden) },
    {
      key: 'offered',
      title: fr.admin.columns.offered,
      width: 110,
      render: (c) => (
        <Toggle
          accessibilityLabel={c.label}
          value={c.is_active}
          disabled={saveCategory.isPending}
          onValueChange={(next) => saveCategory.mutate({ id: c.id, label: c.label, isActive: next }, { onError: (e) => say(toUserMessage(e)) })}
          testID={`category-toggle-${c.slug}`}
        />
      ),
    },
    { key: 'rename', title: '', width: 130, align: 'right', render: (c) => <PillButton label={fr.admin.renameShort} variant="secondary" size="sm" onPress={() => setEditing(c)} testID="category-rename" /> },
  ];

  return (
    <Screen>
      {/* on a computer screen the menu is the way back: a plain title, like the other pages */}
      {desktop ? <AdminHeader title={fr.admin.categoriesTitle} /> : <ScreenHeader title={fr.admin.categoriesTitle} />}
      <PillButton
        label={fr.admin.addCategory}
        variant="accent"
        fullWidth={!desktop}
        style={desktop ? styles.addWide : undefined}
        icon={<Plus color={colors.textOnAccent} size={16} strokeWidth={2.8} />}
        onPress={() => setEditing('new')}
        testID="category-add"
      />
      <Text variant="caption" tone="secondary" style={styles.note}>
        {fr.admin.categoryNote}
      </Text>
      {query.isPending ? (
        <LoadingShapes kind="list" />
      ) : query.isError ? (
        <EmptyState title={fr.admin.notAllowed} description={toUserMessage(query.error)} />
      ) : desktop ? (
        <DataTable columns={columns} rows={categories} rowKey={(c) => String(c.id)} rowTestID="category-row" testID="category-list" />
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
                  onValueChange={(next) => saveCategory.mutate({ id: c.id, label: c.label, isActive: next }, { onError: (e) => say(toUserMessage(e)) })}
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
  note: { marginVertical: spacing.md },
  addWide: { alignSelf: 'flex-start' },
  name: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
