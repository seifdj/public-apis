import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Keyword, Severity } from '@/features/admin/api';
import { useAdminActions, useKeywords } from '@/features/admin/hooks';
import { AdminHeader } from '@/features/admin/AdminHeader';
import { fr } from '@/i18n/fr';
import { say } from '@/lib/dialog';
import { toUserMessage } from '@/lib/errors';
import { colors, spacing } from '@/theme/theme';
import { Chip, type Column, DataTable, EmptyState, GlassCard, IconButton, ListRow, LoadingShapes, PillButton, Screen, ScreenHeader, Text, TextField } from '@/ui';
import { Trash2 } from '@/ui/icons';
import { useDesktop } from '@/ui/useDesktop';

const SEVERITIES: Severity[] = ['block', 'flag'];

/** Mots-clés interdits : « Bloquer » refuse la publication, « À vérifier » la laisse passer et l'envoie aux modérateurs. */
export default function AdminKeywordsScreen() {
  const query = useKeywords();
  const { addKeyword, removeKeyword } = useAdminActions();
  const [term, setTerm] = useState('');
  const [severity, setSeverity] = useState<Severity>('block');
  const [error, setError] = useState<string | null>(null);
  const keywords = query.data ?? [];

  const add = () => {
    setError(null);
    addKeyword.mutate({ term, severity }, { onSuccess: () => setTerm(''), onError: (e) => setError(toUserMessage(e)) });
  };

  const desktop = useDesktop();
  // a computer screen: each list of words as a table, the two side by side
  const columns: Column<Keyword>[] = [
    { key: 'term', title: fr.admin.columns.term, flex: 1, render: (k) => k.term },
    {
      key: 'remove',
      title: '',
      width: 60,
      align: 'right',
      render: (k) => (
        <IconButton
          label={fr.admin.removeKeyword(k.term)}
          size={36}
          variant="plain"
          icon={<Trash2 color={colors.danger} size={18} />}
          onPress={() => removeKeyword.mutate(k.id, { onError: (e) => say(toUserMessage(e)) })}
          testID="keyword-remove"
        />
      ),
    },
  ];
  const list = (title: string, items: Keyword[], testID: string) =>
    items.length === 0 ? null : desktop ? (
      <View style={styles.half} key={testID}>
        <DataTable title={`${title} · ${items.length}`} columns={columns} rows={items} rowKey={(k) => String(k.id)} rowHeight={48} testID={testID} />
      </View>
    ) : (
      <GlassCard style={styles.block} padding={spacing.md} testID={testID}>
        <Text variant="label" tone="secondary">
          {title} · {items.length}
        </Text>
        {items.map((k, i) => (
          <ListRow
            key={k.id}
            first={i === 0}
            label={k.term}
            right={
              <IconButton
                label={fr.admin.removeKeyword(k.term)}
                size={36}
                icon={<Trash2 color={colors.danger} size={18} />}
                onPress={() => removeKeyword.mutate(k.id, { onError: (e) => say(toUserMessage(e)) })}
                testID="keyword-remove"
              />
            }
          />
        ))}
      </GlassCard>
    );

  return (
    <Screen>
      {desktop ? <AdminHeader title={fr.admin.keywordsTitle} /> : <ScreenHeader title={fr.admin.keywordsTitle} />}
      <GlassCard padding={spacing.md} style={desktop ? styles.formWide : undefined}>
        <TextField
          label={fr.admin.keywordNew}
          value={term}
          onChangeText={(t) => {
            setTerm(t);
            if (error) setError(null);
          }}
          placeholder={fr.admin.keywordPlaceholder}
          error={error}
          hint={fr.admin.severityHints[severity]}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={60}
          testID="keyword-input"
        />
        <View style={styles.severities}>
          {SEVERITIES.map((s) => (
            <Chip key={s} label={fr.admin.severities[s]} selected={severity === s} onPress={() => setSeverity(s)} testID={`severity-${s}`} />
          ))}
        </View>
        <PillButton label={fr.admin.addKeyword} fullWidth loading={addKeyword.isPending} disabled={term.trim().length < 2} onPress={add} style={styles.add} testID="keyword-add" />
      </GlassCard>

      {query.isPending ? (
        <LoadingShapes kind="list" />
      ) : query.isError ? (
        <EmptyState title={fr.admin.notAllowed} description={toUserMessage(query.error)} />
      ) : keywords.length === 0 ? (
        <Text tone="secondary" align="center" style={styles.loader}>
          {fr.admin.keywordsEmpty}
        </Text>
      ) : (
        <View style={desktop ? styles.sideBySide : undefined}>
          {list(
            fr.admin.flagged,
            keywords.filter((k) => k.severity === 'flag'),
            'keywords-flag',
          )}
          {list(
            fr.admin.blocked,
            keywords.filter((k) => k.severity === 'block'),
            'keywords-block',
          )}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: spacing.xxl },
  block: { marginTop: spacing.md },
  severities: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  add: { marginTop: spacing.md },
  sideBySide: { flexDirection: 'row', gap: spacing.lg, alignItems: 'flex-start', marginTop: spacing.lg },
  half: { flex: 1 },
  // a form reads badly across a whole computer screen
  formWide: { maxWidth: 640 },
});
