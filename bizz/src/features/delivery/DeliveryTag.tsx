import { StyleSheet, View } from 'react-native';

import { fr } from '@/i18n/fr';
import type { DeliveryReach } from '@/lib/delivery';
import { colors, fonts, radius } from '@/theme/theme';
import { Text } from '@/ui';
import { Truck } from '@/ui/icons';

/** Small mark: this shop can bring the order to you ('local') or send it ('ships'). `onPhoto` places it on a cover. */
export function DeliveryTag({ kind, onPhoto = false }: { kind: DeliveryReach | null | undefined; onPhoto?: boolean }) {
  if (!kind) return null;
  const label = kind === 'local' ? fr.delivery.tagLocal : fr.delivery.tagShips;
  return (
    <View style={[styles.root, onPhoto && styles.onPhoto]} pointerEvents="none" accessibilityLabel={label} testID={`delivery-tag-${kind}`}>
      <Truck color={colors.text} size={13} />
      <Text style={styles.text}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingVertical: 3, paddingHorizontal: 8, borderRadius: radius.pill, backgroundColor: colors.soft },
  onPhoto: { position: 'absolute', left: 8, bottom: 8, backgroundColor: colors.surface },
  text: { color: colors.text, fontFamily: fonts.bodySemibold, fontSize: 11, lineHeight: 14 },
});
