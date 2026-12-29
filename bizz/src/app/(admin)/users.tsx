import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AdminHeader } from '@/features/admin/AdminHeader';
import type { AdminUser, UserFilter } from '@/features/admin/api';
import { isFuture, shortDate } from '@/features/admin/format';
import { useAdminUsers, useUserCounts } from '@/features/admin/hooks';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';
import { isPlusActive } from '@/lib/shopStyle';
import { colors, radius, spacing } from '@/theme/theme';
import { Avatar, Chip, EmptyState, LoadingShapes, PillButton, Screen, StatusBadge, Text, TextField } from '@/ui';
import { ChevronRight, Search } from '@/ui/icons';
import { useDesktop } from '@/ui/useDesktop';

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

/** The same account as one line of a table, on a computer screen: who, the shop, the city, the status, since when. */
function UserLine({ user, onPress }: { user: AdminUser; onPress: () => void }) {
  const suspended = isFuture(user.suspended_until);
  const plus = isPlusActive(user.plus_until);
  const staff = user.is_admin || user.is_moderator;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={user.display_name}
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.line, (pressed || hovered) && styles.pressed]}
      testID="account-row"
    >
      <View style={[styles.cellAccount, styles.who]}>
        <Avatar name={user.display_name} uri={user.avatar_url} size={36} />
        <View style={styles.flex}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {user.display_name}
          </Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            @{user.username}
          </Text>
        </View>
      </View>
      <Text numberOfLines={1} style={styles.cell}>
        {user.shop_name ?? '–'}
      </Text>
      <Text numberOfLines={1} style={styles.cell}>
        {user.city_name ?? '–'}
      </Text>
      <View style={[styles.cell, styles.badges]}>
        {user.is_admin ? <StatusBadge kind="founder" label={fr.accounts.admin} /> : user.is_moderator ? <StatusBadge kind="founder" label={fr.accounts.moderator} /> : null}
        {plus ? <StatusBadge kind="plus" /> : null}
        {suspended ? <StatusBadge kind="hidden" label={fr.accounts.suspended} /> : null}
        {!staff && !plus && !suspended ? <Text tone="secondary">–</Text> : null}
      </View>
      <Text tone="secondary" numberOfLines={1} style={styles.cellDate}>
        {shortDate(user.created_at)}
      </Text>
      <ChevronRight color={colors.muted} size={18} />
    </Pressable>
  );
}

/** Comptes : tous les comptes, cherchés et filtrés ; un appui ouvre la fiche avec toutes les actions. */
export default function UsersScreen() {
  const router = useRouter();
  const desktop = useDesktop();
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
        <LoadingShapes kind="list" />
      ) : list.isError ? (
        <EmptyState title={fr.admin.notAllowed} description={toUserMessage(list.error)} />
      ) : users.length === 0 ? (
        <Text tone="secondary" align="center" style={styles.loader}>
          {fr.accounts.empty}
        </Text>
      ) : (
        <View style={styles.list} testID="accounts-list">
          {desktop ? (
            <View style={styles.head}>
              <Text variant="label" tone="secondary" style={styles.cellAccount}>
                {fr.accounts.columns.account}
              </Text>
              <Text variant="label" tone="secondary" style={styles.cell}>
                {fr.accounts.columns.shop}
              </Text>
              <Text variant="label" tone="secondary" style={styles.cell}>
                {fr.accounts.columns.city}
              </Text>
              <Text variant="label" tone="secondary" style={styles.cell}>
                {fr.accounts.columns.status}
              </Text>
              <Text variant="label" tone="secondary" style={styles.cellDate}>
                {fr.accounts.columns.joined}
              </Text>
              <View style={styles.chevron} />
            </View>
          ) : null}
          {users.map((u) => {
            const open = () => router.push({ pathname: '/admin-user/[id]', params: { id: u.id } });
            return desktop ? <UserLine key={u.id} user={u} onPress={open} /> : <UserRow key={u.id} user={u} onPress={open} />;
          })}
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
  // the table of a computer screen
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    height: 40,
    backgroundColor: colors.soft,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, height: 60, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  who: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  cellAccount: { flex: 3, minWidth: 0 },
  cell: { flex: 2, minWidth: 0 },
  cellDate: { width: 110 },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  chevron: { width: 18 },
});
