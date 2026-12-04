import { StyleSheet, View } from 'react-native';

import { fr } from '@/i18n/fr';
import type { ShopDelivery } from '@/lib/delivery';
import { colors, spacing } from '@/theme/theme';
import { Text } from '@/ui';
import { Package, Store, Truck } from '@/ui/icons';

/** The ways a shop hands over its orders, as short sentences. */
export function deliveryLabels(shop: ShopDelivery): string[] {
  return [shop.pickup ? fr.delivery.linePickup : null, shop.delivery_km !== null ? fr.delivery.lineLocal(shop.delivery_km) : null, shop.ships ? fr.delivery.lineShips : null].filter((l): l is string => l !== null);
}

/** Shop page: one line per way, then the seller's note. */
export function DeliveryLines({ shop }: { shop: ShopDelivery }) {
  const rows = [
    shop.pickup ? { key: 'pickup', icon: <Store color={colors.textSecondary} size={15} />, label: fr.delivery.linePickup } : null,
    shop.delivery_km !== null ? { key: 'local', icon: <Truck color={colors.textSecondary} size={15} />, label: fr.delivery.lineLocal(shop.delivery_km) } : null,
    shop.ships ? { key: 'ships', icon: <Package color={colors.textSecondary} size={15} />, label: fr.delivery.lineShips } : null,
  ].filter((r) => r !== null);
  if (rows.length === 0) return null;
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
      {shop.delivery_note ? (
        <Text variant="caption" tone="secondary" testID="shop-delivery-note">
          {shop.delivery_note}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 4, marginTop: spacing.sm },
  rows: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
});
