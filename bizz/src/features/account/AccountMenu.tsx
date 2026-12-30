import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Download, FileText, Flag, LayoutDashboard, LayoutGrid, LogOut, ShieldCheck, Smartphone, Trash2 } from '@/ui/icons';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import { exportMyData } from '@/features/account/api';
import { useAccountDeletion, useSmsEnabled } from '@/features/account/hooks';
import { saveExport } from '@/features/account/saveExport';
import { signOut } from '@/features/auth/api';
import { useMyDecisions } from '@/features/moderation/hooks';
import { fr } from '@/i18n/fr';
import type { Profile } from '@/lib/database.types';
import { toUserMessage } from '@/lib/errors';
import { colors, rhythm } from '@/theme/theme';
import { GlassCard, ListRow, StatusBadge, Text } from '@/ui';

/** Account section shared by the searcher profile and the seller Boutique tab. Staff get the way into the moderator space; anyone with a moderation decision gets the way to read and contest it. */
export function AccountMenu({ profile }: { profile: Profile }) {
  const router = useRouter();
  const { request } = useAccountDeletion();
  const decisions = useMyDecisions().data ?? [];
  const staff = profile.is_moderator || profile.is_admin;
  // « Vérifier mon numéro » only while SMS are switched on (features.sms); a verified number is always shown.
  const sms = useSmsEnabled();
  const phoneRow = profile.phone_verified || sms === true;
  const [exporting, setExporting] = useState(false);

  const exportData = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const json = await exportMyData();
      await saveExport(json, `bizz-donnees-${new Date().toISOString().slice(0, 10)}.json`, fr.profile.exportDataTitle);
    } catch (e) {
      Alert.alert(toUserMessage(e));
    } finally {
      setExporting(false);
    }
  };

  const confirmDelete = () => {
    Alert.alert(fr.profile.deleteTitle, fr.profile.deleteBody, [
      { text: fr.common.cancel, style: 'cancel' },
      {
        text: fr.profile.deleteConfirm,
        style: 'destructive',
        onPress: () => request.mutate(undefined, { onError: (e) => Alert.alert(toUserMessage(e)) }),
      },
    ]);
  };

  // three subjects, three cards: the account, the rules, and the two ways to leave
  return (
    <View style={styles.cards}>
      <GlassCard padding={16}>
        <Text variant="label" tone="secondary">
          {fr.profile.sectionAccount}
        </Text>
        {profile.phone_verified ? (
          <ListRow first icon={<Smartphone color={colors.primary} size={20} />} label={fr.profile.phoneVerified} right={<StatusBadge kind="available" label={fr.profile.phoneVerified} hideText />} />
        ) : phoneRow ? (
          <ListRow first icon={<Smartphone color={colors.primary} size={20} />} label={fr.profile.verifyPhone} onPress={() => router.push('/verify-phone')} />
        ) : null}
        {profile.is_admin ? <ListRow first={!phoneRow} icon={<LayoutDashboard color={colors.primary} size={20} />} label={fr.admin.space} onPress={() => router.push('/(admin)/overview')} /> : null}
        {staff ? <ListRow first={!phoneRow && !profile.is_admin} icon={<Flag color={colors.primary} size={20} />} label={fr.moderation.space} onPress={() => router.push('/(moderation)/queue')} /> : null}
        {decisions.length > 0 ? (
          <ListRow first={!phoneRow && !staff} icon={<ShieldCheck color={colors.primary} size={20} />} label={fr.decisions.menu} value={String(decisions.length)} onPress={() => router.push('/decisions')} />
        ) : null}
        <ListRow
          first={!phoneRow && !staff && decisions.length === 0}
          icon={<Download color={colors.primary} size={20} />}
          label={fr.profile.exportData}
          right={exporting ? <ActivityIndicator color={colors.primary} /> : undefined}
          onPress={() => void exportData()}
          testID="export-data"
        />
      </GlassCard>
      <GlassCard padding={16}>
        <Text variant="label" tone="secondary">
          {fr.profile.sectionRules}
        </Text>
        <ListRow first icon={<FileText color={colors.primary} size={20} />} label={fr.profile.terms} onPress={() => router.push('/legal/terms')} />
        <ListRow icon={<ShieldCheck color={colors.primary} size={20} />} label={fr.profile.privacy} onPress={() => router.push('/legal/privacy')} />
        {__DEV__ ? <ListRow icon={<LayoutGrid color={colors.primary} size={20} />} label={fr.profile.devGallery} onPress={() => router.push('/(gallery)/components')} /> : null}
      </GlassCard>
      <GlassCard padding={16}>
        <ListRow first icon={<LogOut color={colors.primary} size={20} />} label={fr.profile.signOut} onPress={() => void signOut().catch((e) => Alert.alert(toUserMessage(e)))} />
        <ListRow tone="danger" icon={<Trash2 color={colors.danger} size={20} />} label={fr.profile.deleteAccount} onPress={confirmDelete} />
      </GlassCard>
    </View>
  );
}

const styles = StyleSheet.create({
  cards: { gap: rhythm.block },
});
