import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AdminHeader } from '@/features/admin/AdminHeader';
import type { TeamMember } from '@/features/admin/api';
import { useAdminActions, useAdminOverview, useTeam } from '@/features/admin/hooks';
import { fr } from '@/i18n/fr';
import { confirmAction, say } from '@/lib/dialog';
import { toUserMessage } from '@/lib/errors';
import { colors, spacing } from '@/theme/theme';
import { Avatar, type Column, DataTable, EmptyState, GlassCard, ListRow, LoadingShapes, PillButton, Screen, StatusBadge, Text } from '@/ui';
import { Clock, Plus } from '@/ui/icons';
import { useDesktop } from '@/ui/useDesktop';

function MemberCard({ member, onZone, onRemove }: { member: TeamMember; onZone: () => void; onRemove: () => void }) {
  const zone = member.is_moderator ? fr.admin.zoneLabel(member.moderation_scope, member.moderation_zone, member.zone_city) : fr.admin.adminZone;
  return (
    <GlassCard style={styles.card} testID="team-member">
      <View style={styles.head}>
        <Avatar name={member.display_name} uri={member.avatar_url} size={44} />
        <View style={styles.flex}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {member.display_name}
          </Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            @{member.username} · {zone}
          </Text>
          <Text variant="caption" tone="muted">
            {fr.admin.decisions30(member.decisions_30d)}
          </Text>
        </View>
        {member.is_admin ? <StatusBadge kind="founder" label={fr.admin.isAdmin} /> : null}
      </View>
      {member.is_moderator ? (
        <View style={styles.actions}>
          <PillButton label={fr.admin.changeZone} variant="secondary" size="sm" onPress={onZone} style={styles.flex} testID="team-zone" />
          <PillButton label={fr.admin.remove} variant="ghost" size="sm" onPress={onRemove} style={styles.flex} testID="team-remove" />
        </View>
      ) : null}
    </GlassCard>
  );
}

/** Équipe de modération : nommer, changer la zone, retirer. Et l'accès au journal des décisions et aux contestations. */
export default function TeamScreen() {
  const router = useRouter();
  const query = useTeam();
  const overview = useAdminOverview().data;
  const { removeModerator } = useAdminActions();
  const team = query.data ?? [];

  const desktop = useDesktop();
  const confirmRemove = (member: TeamMember) =>
    confirmAction({
      title: fr.admin.removeTitle(member.display_name),
      message: fr.admin.removeBody,
      confirmLabel: fr.admin.remove,
      cancelLabel: fr.common.cancel,
      destructive: true,
      onConfirm: () => removeModerator.mutate(member.id, { onError: (e) => say(toUserMessage(e)) }),
    });
  const openZone = (member: TeamMember) => router.push({ pathname: '/admin-moderator', params: { id: member.id, name: member.display_name, username: member.username } });
  // a computer screen: the team as a table
  const columns: Column<TeamMember>[] = [
    {
      key: 'member',
      title: fr.admin.columns.member,
      flex: 3,
      render: (m) => (
        <View style={styles.head}>
          <Avatar name={m.display_name} uri={m.avatar_url} size={36} />
          <View style={styles.flex}>
            <Text variant="bodyStrong" numberOfLines={1}>
              {m.display_name}
            </Text>
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              @{m.username}
            </Text>
          </View>
        </View>
      ),
    },
    { key: 'role', title: fr.admin.columns.role, width: 130, render: (m) => <StatusBadge kind="founder" label={m.is_admin ? fr.admin.isAdmin : fr.accounts.moderator} /> },
    { key: 'zone', title: fr.admin.columns.zone, flex: 2, render: (m) => (m.is_moderator ? fr.admin.zoneLabel(m.moderation_scope, m.moderation_zone, m.zone_city) : fr.admin.adminZone) },
    { key: 'decisions', title: fr.admin.columns.decisions, width: 150, render: (m) => String(m.decisions_30d) },
    {
      key: 'actions',
      title: '',
      width: 250,
      align: 'right',
      render: (m) =>
        m.is_moderator ? (
          <View style={styles.rowActions}>
            <PillButton label={fr.admin.changeZone} variant="secondary" size="sm" onPress={() => openZone(m)} testID="team-zone" />
            <PillButton label={fr.admin.remove} variant="ghost" size="sm" onPress={() => confirmRemove(m)} testID="team-remove" />
          </View>
        ) : null,
    },
  ];

  return (
    <Screen withTabBar>
      <AdminHeader title={fr.admin.teamTitle} />
      <PillButton
        label={fr.admin.name}
        variant="accent"
        fullWidth={!desktop}
        style={desktop ? styles.addWide : undefined}
        icon={<Plus color={colors.textOnAccent} size={16} strokeWidth={2.8} />}
        onPress={() => router.push('/admin-moderator')}
        testID="team-add"
      />
      <GlassCard style={styles.block} padding={spacing.md}>
        <ListRow first icon={<Clock color={colors.primary} size={20} />} label={fr.admin.journal} value={fr.admin.journalHint(overview?.pending_appeals ?? 0)} onPress={() => router.push('/(moderation)/history')} />
      </GlassCard>
      <View style={styles.block}>
        {query.isPending ? (
          <LoadingShapes kind="list" />
        ) : query.isError ? (
          <EmptyState title={fr.admin.notAllowed} description={toUserMessage(query.error)} />
        ) : (
          <>
            {desktop ? (
              <DataTable columns={columns} rows={team} rowKey={(m) => m.id} rowTestID="team-member" testID="team-table" />
            ) : (
              team.map((member) => <MemberCard key={member.id} member={member} onZone={() => openZone(member)} onRemove={() => confirmRemove(member)} />)
            )}
            {team.every((m) => !m.is_moderator) ? (
              <Text tone="secondary" align="center" style={styles.empty}>
                {fr.admin.teamEmpty}
              </Text>
            ) : null}
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { marginTop: spacing.lg },
  card: { marginBottom: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, minWidth: 0 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  empty: { marginTop: spacing.md },
  addWide: { alignSelf: 'flex-start' },
  rowActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
