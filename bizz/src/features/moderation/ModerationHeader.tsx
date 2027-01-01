import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useMyProfile } from '@/features/account/hooks';
import { fr } from '@/i18n/fr';
import { colors, spacing } from '@/theme/theme';
import { PillButton, Text } from '@/ui';
import { useDesktop } from '@/ui/useDesktop';
import { ChevronLeft } from '@/ui/icons';

/** Top of every moderator screen: where I am, the zone I cover, and the way back to the app. */
export function ModerationHeader({ title }: { title: string }) {
  const router = useRouter();
  const desktop = useDesktop();
  const profile = useMyProfile().data;
  const zone =
    profile?.is_admin || profile?.moderation_scope === 'all'
      ? fr.moderation.zoneAll
      : profile?.moderation_scope === 'department' && profile.moderation_zone
        ? fr.moderation.zoneDepartment(profile.moderation_zone)
        : profile?.moderation_scope === 'city'
          ? fr.moderation.zoneCity
          : '';
  if (desktop) {
    return (
      <View style={styles.desktop}>
        <Text variant="h1">{title}</Text>
        {zone ? (
          <Text variant="caption" tone="secondary">
            {zone}
          </Text>
        ) : null}
      </View>
    );
  }
  return (
    <View style={styles.root}>
      {/* the way back on the top line, so the title keeps the full width */}
      <View style={styles.top}>
        <Text variant="label" tone="secondary" numberOfLines={1} style={styles.space}>
          {fr.moderation.title}
          {zone ? ` · ${zone}` : ''}
        </Text>
        <PillButton label={fr.moderation.backToApp} variant="secondary" size="sm" icon={<ChevronLeft color={colors.text} size={16} strokeWidth={2.6} />} onPress={() => router.replace('/')} testID="moderation-exit" />
      </View>
      <Text variant="h1" numberOfLines={2}>
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.sm, marginBottom: spacing.lg },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  space: { flex: 1, minWidth: 0 },
  desktop: { marginTop: spacing.md, marginBottom: spacing.xl, gap: 2 },
});
