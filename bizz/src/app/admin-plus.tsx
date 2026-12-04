import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import type { PlusMember } from '@/features/admin/api';
import { useAdminActions, usePlusLookup } from '@/features/admin/hooks';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';
import { isPlusActive } from '@/lib/shopStyle';
import { colors, spacing } from '@/theme/theme';
import { Avatar, GlassCard, PillButton, Screen, ScreenHeader, StatusBadge, Text, TextField } from '@/ui';
import { Search } from '@/ui/icons';

const dateFr = (iso: string) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));

function MemberCard({ member }: { member: PlusMember }) {
  const { grantPlus, endPlus } = useAdminActions();
  const active = isPlusActive(member.plus_until);
  const fromStore = active && member.plus_source === 'store';
  const busy = grantPlus.isPending || endPlus.isPending;
  const onError = (e: unknown) => Alert.alert(toUserMessage(e));
  const give = (days: number) => grantPlus.mutate({ userId: member.id, days }, { onError });
  const end = () =>
    Alert.alert(fr.admin.endPlusTitle(member.display_name), fr.admin.endPlusBody, [
      { text: fr.common.cancel, style: 'cancel' },
      { text: fr.admin.endPlus, style: 'destructive', onPress: () => endPlus.mutate(member.id, { onError }) },
    ]);
  return (
    <GlassCard style={styles.card} testID="plus-member">
      <View style={styles.head}>
        <Avatar name={member.display_name} uri={member.avatar_url} size={44} />
        <View style={styles.flex}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {member.shop_name ?? member.display_name}
          </Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            @{member.username}
          </Text>
          <Text variant="caption" tone={active ? 'default' : 'muted'} testID="plus-state">
            {active && member.plus_until ? `${fr.admin.plusUntil(dateFr(member.plus_until))} · ${fromStore ? fr.admin.plusStore : fr.admin.plusGift}` : fr.admin.plusNone}
          </Text>
        </View>
        {active ? <StatusBadge kind="plus" /> : null}
      </View>
      {fromStore ? null : (
        <View style={styles.actions}>
          <PillButton label={fr.admin.give30} variant="secondary" size="sm" disabled={busy} onPress={() => give(30)} style={styles.flex} testID="plus-give-30" />
          <PillButton label={fr.admin.give365} variant="secondary" size="sm" disabled={busy} onPress={() => give(365)} style={styles.flex} testID="plus-give-365" />
          {active ? <PillButton label={fr.admin.endPlus} variant="ghost" size="sm" disabled={busy} onPress={end} style={styles.flex} testID="plus-end" /> : null}
        </View>
      )}
    </GlassCard>
  );
}

/** Offrir Bizz+ (partenaires, gagnants, tests) en attendant les achats dans l'app. */
export default function AdminPlusScreen() {
  const [query, setQuery] = useState('');
  const found = usePlusLookup(query);
  const list = found.data ?? [];
  return (
    <Screen>
      <ScreenHeader title={fr.admin.plusTitle} />
      <Text tone="secondary" style={styles.note}>
        {fr.admin.plusNote}
      </Text>
      <TextField
        label={fr.admin.searchUser}
        value={query}
        onChangeText={setQuery}
        placeholder={fr.admin.searchPlaceholder}
        hint={query.trim().length < 2 ? fr.admin.searchHint : undefined}
        autoCapitalize="none"
        autoCorrect={false}
        left={<Search color={colors.muted} size={18} />}
        testID="plus-search"
      />
      {query.trim().length < 2 ? null : found.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : found.isError ? (
        <Text tone="danger" align="center" style={styles.loader}>
          {toUserMessage(found.error)}
        </Text>
      ) : list.length === 0 ? (
        <Text tone="secondary" align="center" style={styles.loader}>
          {fr.admin.noUser}
        </Text>
      ) : (
        list.map((m) => <MemberCard key={m.id} member={m} />)
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  note: { marginBottom: spacing.lg },
  loader: { marginTop: spacing.xl },
  card: { marginTop: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
});
