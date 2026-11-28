import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { fr } from '@/i18n/fr';
import { colors, spacing } from '@/theme/theme';
import { PillButton, Text } from '@/ui';
import { ChevronLeft } from '@/ui/icons';

/** Top of the admin tabs: where I am and the way back to the app. */
export function AdminHeader({ title }: { title: string }) {
  const router = useRouter();
  return (
    <View style={styles.root}>
      <View style={styles.titles}>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {fr.admin.title}
        </Text>
        <Text variant="h1" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {title}
        </Text>
      </View>
      <PillButton label={fr.moderation.backToApp} variant="secondary" size="sm" icon={<ChevronLeft color={colors.text} size={16} strokeWidth={2.6} />} onPress={() => router.replace('/')} testID="admin-exit" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md, marginBottom: spacing.lg },
  titles: { flex: 1, minWidth: 0 },
});
