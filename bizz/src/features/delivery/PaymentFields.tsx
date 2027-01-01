import { StyleSheet, View } from 'react-native';

import { fr } from '@/i18n/fr';
import { PAYMENT_METHODS, type PaymentMethod, togglePaymentMethod } from '@/lib/delivery';
import { spacing } from '@/theme/theme';
import { Chip, Text } from '@/ui';

/** How the customer pays the seller. Information only: the payment itself never goes through the app. */
export function PaymentFields({ value, onChange }: { value: PaymentMethod[]; onChange: (next: PaymentMethod[]) => void }) {
  return (
    <View style={styles.root}>
      <View style={styles.head}>
        <Text variant="h3">{fr.payment.title}</Text>
        <Text variant="caption" tone="secondary">
          {fr.payment.hint}
        </Text>
      </View>
      <View style={styles.chips}>
        {PAYMENT_METHODS.map((m) => (
          <Chip key={m} label={fr.payment.methods[m]} selected={value.includes(m)} onPress={() => onChange(togglePaymentMethod(value, m))} testID={`payment-${m}`} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md, marginTop: spacing.sm },
  head: { gap: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
