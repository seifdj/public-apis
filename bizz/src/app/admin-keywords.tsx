import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import type { Keyword, Severity } from '@/features/admin/api';
import { useAdminActions, useKeywords } from '@/features/admin/hooks';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';
import { colors, spacing } from '@/theme/theme';
import { Chip, EmptyState, GlassCard, IconButton, ListRow, PillButton, Screen, ScreenHeader, Text, TextField } from '@/ui';
import { Trash2 } from '@/ui/icons';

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

  const list = (title: string, items: Keyword[], testID: string) =>
    items.length === 0 ? null : (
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
                onPress={() => removeKeyword.mutate(k.id, { onError: (e) => Alert.alert(toUserMessage(e)) })}
                testID="keyword-remove"
              />
            }
          />
        ))}
      </GlassCard>
    );

  return (
    <Screen>
      <ScreenHeader title={fr.admin.keywordsTitle} />
      <GlassCard padding={spacing.md}>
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
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : query.isError ? (
        <EmptyState title={fr.admin.notAllowed} description={toUserMessage(query.error)} />
      ) : keywords.length === 0 ? (
        <Text tone="secondary" align="center" style={styles.loader}>
          {fr.admin.keywordsEmpty}
        </Text>
      ) : (
        <>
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
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: spacing.xxl },
  block: { marginTop: spacing.md },
  severities: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  add: { marginTop: spacing.md },
});
