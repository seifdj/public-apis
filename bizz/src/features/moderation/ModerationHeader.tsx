import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useMyProfile } from '@/features/account/hooks';
import { fr } from '@/i18n/fr';
import { colors, spacing } from '@/theme/theme';
import { PillButton, Text } from '@/ui';
import { ChevronLeft } from '@/ui/icons';

/** Top of every moderator screen: where I am, the zone I cover, and the way back to the app. */
export function ModerationHeader({ title }: { title: string }) {
  const router = useRouter();
  const profile = useMyProfile().data;
  const zone =
    profile?.is_admin || profile?.moderation_scope === 'all'
      ? fr.moderation.zoneAll
      : profile?.moderation_scope === 'department' && profile.moderation_zone
        ? fr.moderation.zoneDepartment(profile.moderation_zone)
        : profile?.moderation_scope === 'city'
          ? fr.moderation.zoneCity
          : '';
  return (
    <View style={styles.root}>
      <View style={styles.titles}>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {fr.moderation.title}
          {zone ? ` · ${zone}` : ''}
        </Text>
        <Text variant="h1" numberOfLines={1}>
          {title}
        </Text>
      </View>
      <PillButton label={fr.moderation.backToApp} variant="secondary" size="sm" icon={<ChevronLeft color={colors.text} size={16} strokeWidth={2.6} />} onPress={() => router.replace('/')} testID="moderation-exit" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md, marginBottom: spacing.lg },
  titles: { flex: 1, minWidth: 0 },
});
