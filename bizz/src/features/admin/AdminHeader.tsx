import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { fr } from '@/i18n/fr';
import { colors, spacing } from '@/theme/theme';
import { PillButton, Text } from '@/ui';
import { useDesktop } from '@/ui/useDesktop';
import { ChevronLeft } from '@/ui/icons';

/** Top of the admin tabs: where I am and the way back to the app. */
export function AdminHeader({ title }: { title: string }) {
  const router = useRouter();
  const desktop = useDesktop();
  if (desktop) {
    // the menu on the left already says where one is and how to leave
    return (
      <Text variant="h1" style={styles.desktop}>
        {title}
      </Text>
    );
  }
  return (
    <View style={styles.root}>
      {/* the way back on the top line, so the title keeps the full width */}
      <View style={styles.top}>
        <Text variant="label" tone="secondary" numberOfLines={1} style={styles.space}>
          {fr.admin.title}
        </Text>
        <PillButton label={fr.moderation.backToApp} variant="secondary" size="sm" icon={<ChevronLeft color={colors.text} size={16} strokeWidth={2.6} />} onPress={() => router.replace('/')} testID="admin-exit" />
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
  desktop: { marginTop: spacing.md, marginBottom: spacing.xl },
});
