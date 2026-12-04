import { useRouter } from 'expo-router';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import { AdminHeader } from '@/features/admin/AdminHeader';
import type { TeamMember } from '@/features/admin/api';
import { useAdminActions, useAdminOverview, useTeam } from '@/features/admin/hooks';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';
import { colors, spacing } from '@/theme/theme';
import { Avatar, EmptyState, GlassCard, ListRow, PillButton, Screen, StatusBadge, Text } from '@/ui';
import { Clock, Plus, Sparkles } from '@/ui/icons';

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

  const confirmRemove = (member: TeamMember) =>
    Alert.alert(fr.admin.removeTitle(member.display_name), fr.admin.removeBody, [
      { text: fr.common.cancel, style: 'cancel' },
      { text: fr.admin.remove, style: 'destructive', onPress: () => removeModerator.mutate(member.id, { onError: (e) => Alert.alert(toUserMessage(e)) }) },
    ]);

  return (
    <Screen withTabBar>
      <AdminHeader title={fr.admin.teamTitle} />
      <PillButton label={fr.admin.name} variant="accent" fullWidth icon={<Plus color={colors.textOnAccent} size={16} strokeWidth={2.8} />} onPress={() => router.push('/admin-moderator')} testID="team-add" />
      <GlassCard style={styles.block} padding={spacing.md}>
        <ListRow first icon={<Clock color={colors.primary} size={20} />} label={fr.admin.journal} value={fr.admin.journalHint(overview?.pending_appeals ?? 0)} onPress={() => router.push('/(moderation)/history')} />
        <ListRow icon={<Sparkles color={colors.primary} size={20} />} label={fr.admin.plusEntry} hint={fr.admin.plusEntryHint} onPress={() => router.push('/admin-plus')} testID="team-plus" />
      </GlassCard>
      <View style={styles.block}>
        {query.isPending ? (
          <ActivityIndicator color={colors.primary} style={styles.loader} />
        ) : query.isError ? (
          <EmptyState title={fr.admin.notAllowed} description={toUserMessage(query.error)} />
        ) : (
          <>
            {team.map((member) => (
              <MemberCard
                key={member.id}
                member={member}
                onZone={() => router.push({ pathname: '/admin-moderator', params: { id: member.id, name: member.display_name, username: member.username } })}
                onRemove={() => confirmRemove(member)}
              />
            ))}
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
  loader: { marginTop: spacing.xxl },
  block: { marginTop: spacing.lg },
  card: { marginBottom: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, minWidth: 0 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  empty: { marginTop: spacing.md },
});
