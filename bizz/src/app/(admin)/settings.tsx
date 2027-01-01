import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AdminHeader } from '@/features/admin/AdminHeader';
import { priceDisplay, type Setting } from '@/features/admin/api';
import { useAdminActions, useSettings } from '@/features/admin/hooks';
import { ValueSheet } from '@/features/admin/ValueSheet';
import { fr } from '@/i18n/fr';
import { say } from '@/lib/dialog';
import { toUserMessage } from '@/lib/errors';
import { colors, spacing } from '@/theme/theme';
import { type Column, DataTable, EmptyState, GlassCard, ListRow, LoadingShapes, PillButton, Screen, Text, Toggle } from '@/ui';
import { Ban, LayoutGrid } from '@/ui/icons';
import { useDesktop } from '@/ui/useDesktop';

const label = (s: Setting) => s.description ?? s.key;

/** Réglages : quotas, prix affichés, fonctionnalités, seuils. Chaque valeur est vérifiée par le serveur et s'applique tout de suite. */
export default function SettingsScreen() {
  const router = useRouter();
  const query = useSettings();
  const { updateSetting } = useAdminActions();
  const [editing, setEditing] = useState<Setting | null>(null);
  const settings = query.data ?? [];
  const group = (prefix: string) => settings.filter((s) => s.key.startsWith(prefix));
  const numbers = (list: Setting[]) => list.filter((s) => typeof s.value === 'number');

  const desktop = useDesktop();
  // a computer screen: each group of settings as a table (the setting, its value, how to change it)
  const columns: Column<Setting>[] = [
    { key: 'setting', title: fr.admin.columns.setting, flex: 3, render: (s) => label(s) },
    { key: 'value', title: fr.admin.columns.value, flex: 1, render: (s) => (typeof s.value === 'boolean' ? (s.value ? fr.admin.on : fr.admin.off) : (priceDisplay(s.value) ?? String(s.value))) },
    {
      key: 'change',
      title: '',
      width: 130,
      align: 'right',
      render: (s) =>
        typeof s.value === 'boolean' ? (
          <Toggle
            accessibilityLabel={label(s)}
            value={s.value}
            disabled={updateSetting.isPending}
            onValueChange={(next) => updateSetting.mutate({ key: s.key, value: next }, { onError: (e) => say(toUserMessage(e)) })}
            testID={`setting-${s.key}`}
          />
        ) : (
          <PillButton label={fr.admin.changeValue} variant="secondary" size="sm" onPress={() => setEditing(s)} testID={`setting-edit-${s.key}`} />
        ),
    },
  ];
  const section = (title: string, list: Setting[], note?: string) =>
    list.length === 0 ? null : desktop ? (
      <View style={styles.block} key={title}>
        <DataTable title={note ? `${title} · ${note}` : title} columns={columns} rows={list} rowKey={(s) => s.key} rowTestID="setting-row" />
      </View>
    ) : (
      <GlassCard style={styles.block} padding={spacing.md}>
        <Text variant="label" tone="secondary">
          {title}
        </Text>
        {note ? (
          <Text variant="caption" tone="secondary" style={styles.note}>
            {note}
          </Text>
        ) : null}
        {list.map((s, i) =>
          typeof s.value === 'boolean' ? (
            <ListRow
              key={s.key}
              first={i === 0}
              label={label(s)}
              right={
                <Toggle
                  accessibilityLabel={label(s)}
                  value={s.value}
                  disabled={updateSetting.isPending}
                  onValueChange={(next) => updateSetting.mutate({ key: s.key, value: next }, { onError: (e) => say(toUserMessage(e)) })}
                  testID={`setting-${s.key}`}
                />
              }
            />
          ) : (
            <ListRow key={s.key} first={i === 0} label={label(s)} value={priceDisplay(s.value) ?? String(s.value)} onPress={() => setEditing(s)} />
          ),
        )}
      </GlassCard>
    );

  return (
    <Screen withTabBar>
      <AdminHeader title={fr.admin.settingsTitle} />
      {query.isPending ? (
        <LoadingShapes kind="list" />
      ) : query.isError ? (
        <EmptyState title={fr.admin.notAllowed} description={toUserMessage(query.error)} />
      ) : (
        <View testID="admin-settings">
          <Text variant="caption" tone="secondary">
            {fr.admin.appliesNow}
          </Text>
          {section(fr.admin.quotas, numbers(group('quota.')))}
          {section(fr.admin.prices, group('pricing.'), fr.admin.pricesNote)}
          {section(fr.admin.features, group('features.'))}
          {section(fr.admin.feedRanking, numbers(group('feed.')), fr.admin.feedRankingNote)}
          {section(fr.admin.rules, [...group('moderation.'), ...numbers(group('showcase.')), ...numbers(group('reviews.'))])}
          {desktop ? null : (
            <GlassCard style={styles.block} padding={spacing.md}>
              <Text variant="label" tone="secondary">
                {fr.admin.content}
              </Text>
              <ListRow first icon={<LayoutGrid color={colors.primary} size={20} />} label={fr.admin.categories} onPress={() => router.push('/admin-categories')} />
              <ListRow icon={<Ban color={colors.primary} size={20} />} label={fr.admin.keywords} onPress={() => router.push('/admin-keywords')} />
            </GlassCard>
          )}
        </View>
      )}
      {editing ? (
        <ValueSheet
          key={editing.key}
          title={label(editing)}
          hint={priceDisplay(editing.value) !== null ? fr.admin.pricesNote : fr.admin.appliesNow}
          label={priceDisplay(editing.value) !== null ? fr.admin.editPrice : fr.admin.editValue}
          initial={priceDisplay(editing.value) ?? String(editing.value)}
          numeric={typeof editing.value === 'number'}
          maxLength={24}
          onClose={() => setEditing(null)}
          onConfirm={async (text) => {
            try {
              await updateSetting.mutateAsync({ key: editing.key, value: typeof editing.value === 'number' ? Number(text) : text });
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
  block: { marginTop: spacing.md },
  note: { marginTop: spacing.xs, marginBottom: spacing.xs },
});
