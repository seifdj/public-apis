import { StyleSheet, View } from 'react-native';

import { fr } from '@/i18n/fr';
import { cleanPaymentMethods, formatEuros, knownDelay, type ShopDelivery } from '@/lib/delivery';
import { colors, spacing } from '@/theme/theme';
import { Text } from '@/ui';
import { Package, Store, Truck, Wallet } from '@/ui/icons';

/** The ways a shop hands over its orders, as short sentences. */
export function deliveryLabels(shop: ShopDelivery): string[] {
  return [shop.pickup ? fr.delivery.linePickup : null, shop.delivery_km !== null ? fr.delivery.lineLocal(shop.delivery_km) : null, shop.ships ? fr.delivery.lineShips : null].filter((l): l is string => l !== null);
}

/** What delivery costs and how long it takes, when the seller said so: "Livraison gratuite · Sous 48 h". */
export function deliveryTerms(shop: ShopDelivery): string[] {
  if (shop.delivery_km === null && !shop.ships) return [];
  const delay = knownDelay(shop.delivery_delay);
  return [
    shop.delivery_fee_cents === 0 ? fr.delivery.termFree : shop.delivery_fee_cents !== null ? fr.delivery.termFee(formatEuros(shop.delivery_fee_cents)) : null,
    shop.delivery_free_from_cents !== null && shop.delivery_fee_cents !== 0 ? fr.delivery.termFreeFrom(formatEuros(shop.delivery_free_from_cents)) : null,
    delay ? fr.delivery.delays[delay] : null,
  ].filter((l): l is string => l !== null);
}

export function paymentLabel(methods: readonly string[] | null | undefined): string {
  return cleanPaymentMethods(methods)
    .map((m) => fr.payment.methods[m])
    .join(', ');
}

/** Shop page: one line per way, then cost and delay, the seller's note, and how to pay. */
export function DeliveryLines({ shop }: { shop: ShopDelivery & { payment_methods?: string[] | null } }) {
  const rows = [
    shop.pickup ? { key: 'pickup', icon: <Store color={colors.textSecondary} size={15} />, label: fr.delivery.linePickup } : null,
    shop.delivery_km !== null ? { key: 'local', icon: <Truck color={colors.textSecondary} size={15} />, label: fr.delivery.lineLocal(shop.delivery_km) } : null,
    shop.ships ? { key: 'ships', icon: <Package color={colors.textSecondary} size={15} />, label: fr.delivery.lineShips } : null,
  ].filter((r) => r !== null);
  const terms = deliveryTerms(shop).join(' · ');
  const payment = paymentLabel(shop.payment_methods);
  if (rows.length === 0 && !payment) return null;
  return (
    <View style={styles.root} testID="shop-delivery">
      <View style={styles.rows}>
        {rows.map((r) => (
          <View key={r.key} style={styles.row} testID={`shop-delivery-${r.key}`}>
            {r.icon}
            <Text variant="caption">{r.label}</Text>
          </View>
        ))}
      </View>
      {terms ? (
        <Text variant="caption" testID="shop-delivery-terms">
          {terms}
        </Text>
      ) : null}
      {shop.delivery_note ? (
        <Text variant="caption" tone="secondary" testID="shop-delivery-note">
          {shop.delivery_note}
        </Text>
      ) : null}
      {payment ? (
        <View style={styles.row} testID="shop-payment">
          <Wallet color={colors.textSecondary} size={15} />
          <Text variant="caption" style={styles.flex}>
            {fr.payment.line(payment)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 4, marginTop: spacing.sm },
  rows: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  flex: { flex: 1 },
});
