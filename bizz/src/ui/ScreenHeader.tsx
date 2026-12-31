import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { fr } from '@/i18n/fr';
import { colors, sizes, spacing } from '@/theme/theme';
import { IconButton } from '@/ui/IconButton';
import { ChevronLeft } from '@/ui/icons';
import { Text } from '@/ui/Text';
import { useGoBack } from '@/ui/useGoBack';

export interface ScreenHeaderProps {
  title?: string;
  /** Defaults to the previous screen, or home when there is none. Pass `null` to hide the button. */
  onBack?: (() => void) | null;
  right?: ReactNode;
}

export function ScreenHeader({ title, onBack, right }: ScreenHeaderProps) {
  const goBack = useGoBack();
  // always there unless a screen asks for none: without a previous screen it leads home (it used to disappear)
  const showBack = onBack !== null;
  return (
    <View style={styles.root}>
      <View style={styles.side}>{showBack ? <IconButton label={fr.common.back} icon={<ChevronLeft color={colors.text} size={22} strokeWidth={2.4} />} onPress={onBack ?? goBack} /> : null}</View>
      {title ? (
        <Text variant="h3" align="center" style={styles.title} numberOfLines={1}>
          {title}
        </Text>
      ) : (
        <View style={styles.title} />
      )}
      <View style={[styles.side, styles.right]}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'center', minHeight: sizes.touchMin, marginBottom: spacing.lg },
  side: { minWidth: sizes.touchMin, minHeight: sizes.touchMin, justifyContent: 'center' },
  right: { alignItems: 'flex-end' },
  title: { flex: 1, marginHorizontal: spacing.sm },
});
