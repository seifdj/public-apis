import { StyleSheet, View } from 'react-native';

import { fr } from '@/i18n/fr';
import { spacing } from '@/theme/theme';
import { Chip, Text } from '@/ui';

type RegulatedKey = keyof typeof fr.moderation.regulated.items;
const KEYS = Object.keys(fr.moderation.regulated.items) as RegulatedKey[];

export interface RegulatedReasonsProps {
  /** Current reason text: the chip whose text it is shows as selected. */
  value: string;
  onPick: (text: string) => void;
}

/** Ready-made reasons for the regulated goods and services of the CGU. A tap fills the reason, which stays editable. */
export function RegulatedReasons({ value, onPick }: RegulatedReasonsProps) {
  return (
    <View style={styles.root} testID="regulated-reasons">
      <Text variant="label" tone="secondary">
        {fr.moderation.regulated.label}
      </Text>
      <Text variant="caption" tone="secondary">
        {fr.moderation.regulated.hint}
      </Text>
      <View style={styles.chips}>
        {KEYS.map((k) => {
          const item = fr.moderation.regulated.items[k];
          return <Chip key={k} label={item.label} selected={value.trim() === item.text} onPress={() => onPick(item.text)} testID={`regulated-${k}`} />;
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { marginTop: spacing.lg, gap: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
});
