import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import type { CityLite } from '@/features/account/api';
import { CityPicker } from '@/features/account/CityPicker';
import type { ModerationScope, Zone } from '@/features/admin/api';
import { useAdminActions, useFoundUsers } from '@/features/admin/hooks';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';
import { colors, spacing } from '@/theme/theme';
import { Avatar, Chip, GlassCard, ListRow, PillButton, Screen, ScreenHeader, Text, TextField } from '@/ui';
import { Search } from '@/ui/icons';

const SCOPES: ModerationScope[] = ['all', 'department', 'city'];

/**
 * Nommer un modérateur : chercher la personne, puis choisir sa zone (toute la France, un département, une ville).
 * Opened with `id` to change the zone of someone already in the team.
 */
export default function AdminModeratorScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; name?: string; username?: string }>();
  const editing = !!params.id;
  const [person, setPerson] = useState<{ id: string; name: string; username: string } | null>(params.id ? { id: params.id, name: params.name ?? '', username: params.username ?? '' } : null);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<ModerationScope>('department');
  const [department, setDepartment] = useState('');
  const [city, setCity] = useState<CityLite | null>(null);
  const [error, setError] = useState<string | null>(null);
  const found = useFoundUsers(person ? '' : query);
  const { setModerator } = useAdminActions();

  const zone: Zone | null = scope === 'all' ? { scope } : scope === 'department' ? (department.trim() ? { scope, code: department } : null) : city ? { scope, city } : null;

  const submit = () => {
    if (!person || !zone) return;
    setError(null);
    setModerator.mutate({ userId: person.id, zone }, { onSuccess: () => router.back(), onError: (e) => setError(toUserMessage(e)) });
  };

  return (
    <Screen>
      <ScreenHeader title={editing ? fr.admin.zoneTitle : fr.admin.nameTitle} />

      {person ? (
        <GlassCard padding={spacing.md} testID="moderator-person">
          <Text variant="label" tone="secondary">
            {fr.admin.chosen}
          </Text>
          <View style={styles.person}>
            <Avatar name={person.name} size={40} />
            <View style={styles.flex}>
              <Text variant="bodyStrong" numberOfLines={1}>
                {person.name}
              </Text>
              <Text variant="caption" tone="secondary">
                @{person.username}
              </Text>
            </View>
            {editing ? null : <PillButton label={fr.admin.change} variant="ghost" size="sm" onPress={() => setPerson(null)} />}
          </View>
        </GlassCard>
      ) : (
        <>
          <TextField
            label={fr.admin.searchUser}
            value={query}
            onChangeText={setQuery}
            placeholder={fr.admin.searchPlaceholder}
            hint={query.trim().length < 2 ? fr.admin.searchHint : undefined}
            autoCapitalize="none"
            autoCorrect={false}
            left={<Search color={colors.muted} size={18} />}
            testID="moderator-search"
          />
          {query.trim().length >= 2 ? (
            <GlassCard style={styles.block} padding={spacing.md} testID="moderator-results">
              {found.isPending ? (
                <ActivityIndicator color={colors.primary} />
              ) : (found.data ?? []).length === 0 ? (
                <Text tone="secondary" align="center">
                  {fr.admin.noUser}
                </Text>
              ) : (
                (found.data ?? []).map((u, i) => (
                  <ListRow
                    key={u.id}
                    first={i === 0}
                    icon={<Avatar name={u.display_name} uri={u.avatar_url} size={36} />}
                    label={`${u.display_name} · @${u.username}`}
                    value={u.is_admin ? fr.admin.isAdmin : u.is_moderator ? fr.admin.already : (u.city_name ?? undefined)}
                    onPress={() => setPerson({ id: u.id, name: u.display_name, username: u.username })}
                  />
                ))
              )}
            </GlassCard>
          ) : null}
        </>
      )}

      {person ? (
        <>
          <Text variant="label" tone="secondary" style={styles.section}>
            {fr.admin.zone}
          </Text>
          <View style={styles.scopes}>
            {SCOPES.map((s) => (
              <Chip key={s} label={fr.admin.scopes[s]} selected={scope === s} onPress={() => setScope(s)} onBackground testID={`scope-${s}`} />
            ))}
          </View>
          {scope === 'department' ? (
            <View style={styles.block}>
              <TextField
                label={fr.admin.department}
                value={department}
                onChangeText={(t) => setDepartment(t.replace(/[^0-9a-zA-Z]/g, '').slice(0, 3))}
                placeholder={fr.admin.departmentPlaceholder}
                autoCapitalize="characters"
                autoCorrect={false}
                testID="zone-department"
              />
            </View>
          ) : null}
          {scope === 'city' ? (
            <View style={styles.block}>
              <CityPicker label={fr.admin.city} value={city} onChange={setCity} />
            </View>
          ) : null}
          {error ? (
            <Text variant="caption" tone="danger" style={styles.block}>
              {error}
            </Text>
          ) : null}
          <PillButton
            label={editing ? fr.admin.confirmZone : fr.admin.confirmName}
            size="lg"
            fullWidth
            loading={setModerator.isPending}
            disabled={!zone}
            onPress={submit}
            style={styles.submit}
            testID="moderator-submit"
          />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  block: { marginTop: spacing.md },
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm },
  section: { marginTop: spacing.xl },
  scopes: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  submit: { marginTop: spacing.xl },
});
