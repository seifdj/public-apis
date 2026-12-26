import { StyleSheet, View, type ViewStyle } from 'react-native';

import { useShopInk } from '@/features/studio/ink';
import { fr } from '@/i18n/fr';
import { replySpeed } from '@/lib/replyTime';
import { colors } from '@/theme/theme';
import { Text } from '@/ui';
import { Clock } from '@/ui/icons';

/** « Répond en moins d’1 h » with a small green clock, from `shops.reply_minutes`; nothing when it is slow or not known yet. */
export function ReplySpeedLine({ minutes, style, testID = 'reply-speed' }: { minutes: number | null | undefined; style?: ViewStyle; testID?: string }) {
  const ink = useShopInk();
  const speed = replySpeed(minutes);
  if (!speed) return null;
  return (
    <View style={[styles.row, style]} testID={testID}>
      <Clock color={ink.success} size={13} />
      <Text variant="caption" numberOfLines={1} style={[styles.text, { color: ink.text }]}>
        {fr.shop.replies[speed]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  text: { color: colors.text, flexShrink: 1 },
});
