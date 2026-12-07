import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AdminHeader } from '@/features/admin/AdminHeader';
import type { AdminUser, UserFilter } from '@/features/admin/api';
import { isFuture, shortDate } from '@/features/admin/format';
import { useAdminUsers, useUserCounts } from '@/features/admin/hooks';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';
import { isPlusActive } from '@/lib/shopStyle';
import { colors, radius, spacing } from '@/theme/theme';
import { Avatar, Chip, EmptyState, PillButton, Screen, StatusBadge, Text, TextField } from '@/ui';
import { ChevronRight, Search } from '@/ui/icons';

const FILTERS: UserFilter[] = ['all', 'sellers', 'clients', 'plus', 'suspended', 'new', 'staff'];

function UserRow({ user, onPress }: { user: AdminUser; onPress: () => void }) {
  const suspended = isFuture(user.suspended_until);
  const sub = [user.shop_name, user.city_name].filter(Boolean).join(' · ');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={user.display_name} onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]} testID="account-row">
      <Avatar name={user.display_name} uri={user.avatar_url} size={44} />
      <View style={styles.flex}>
        <View style={styles.nameLine}>
          <Text variant="bodyStrong" numberOfLines={1} style={styles.shrink}>
            {user.display_name}
          </Text>
          {isPlusActive(user.plus_until) ? <StatusBadge kind="plus" /> : null}
          {suspended ? <StatusBadge kind="hidden" label={fr.accounts.suspended} /> : null}
          {user.is_admin ? <StatusBadge kind="founder" label={fr.accounts.admin} /> : user.is_moderator ? <StatusBadge kind="founder" label={fr.accounts.moderator} /> : null}
        </View>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          @{user.username}
          {sub ? ` · ${sub}` : ''}
        </Text>
        <Text variant="caption" tone="muted">
          {fr.accounts.joined(shortDate(user.created_at))}
        </Text>
      </View>
      <ChevronRight color={colors.muted} size={18} />
    </Pressable>
  );
}

/** Comptes : tous les comptes, cherchés et filtrés ; un appui ouvre la fiche avec toutes les actions. */
export default function UsersScreen() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<UserFilter>('all');
  const counts = useUserCounts().data;
  const list = useAdminUsers(query.trim().length >= 2 ? query : '', filter);
  const users = list.data?.pages.flat() ?? [];

  return (
    <Screen withTabBar>
      <AdminHeader title={fr.accounts.title} />
      <TextField
        label={fr.admin.searchUser}
        value={query}
        onChangeText={setQuery}
        placeholder={fr.accounts.searchPlaceholder}
        autoCapitalize="none"
        autoCorrect={false}
        left={<Search color={colors.muted} size={18} />}
        testID="accounts-search"
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters} style={styles.filterBar}>
        {FILTERS.map((f) => (
          <Chip key={f} label={counts ? `${fr.accounts.filters[f]} ${counts[f]}` : fr.accounts.filters[f]} selected={filter === f} onPress={() => setFilter(f)} testID={`accounts-filter-${f}`} />
        ))}
      </ScrollView>
      {list.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : list.isError ? (
        <EmptyState title={fr.admin.notAllowed} description={toUserMessage(list.error)} />
      ) : users.length === 0 ? (
        <Text tone="secondary" align="center" style={styles.loader}>
          {fr.accounts.empty}
        </Text>
      ) : (
        <View style={styles.list} testID="accounts-list">
          {users.map((u) => (
            <UserRow key={u.id} user={u} onPress={() => router.push({ pathname: '/admin-user/[id]', params: { id: u.id } })} />
          ))}
          {list.hasNextPage ? <PillButton label={fr.accounts.more} variant="secondary" loading={list.isFetchingNextPage} onPress={() => void list.fetchNextPage()} style={styles.more} /> : null}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  loader: { marginTop: spacing.xl },
  filterBar: { marginHorizontal: -spacing.screen, marginTop: spacing.md, flexGrow: 0, flexShrink: 0 },
  filters: { gap: spacing.sm, paddingHorizontal: spacing.screen, alignItems: 'center' },
  list: { marginTop: spacing.md, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  pressed: { backgroundColor: colors.soft },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  more: { margin: spacing.md },
});
