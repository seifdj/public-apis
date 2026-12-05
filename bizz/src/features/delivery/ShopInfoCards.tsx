import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { deliveryLabels, deliveryTerms, paymentLabel } from '@/features/delivery/DeliveryLines';
import { fr } from '@/i18n/fr';
import type { ShopDelivery } from '@/lib/delivery';
import { colors, fonts, radius, spacing } from '@/theme/theme';
import { Text } from '@/ui';
import { Clock, Store, Wallet } from '@/ui/icons';

/**
 * Shop page: how the orders are handed over, what it costs and how to pay, as up to three small cards side
 * by side (only those the seller filled in), then the seller's own note in a line.
 */
export function ShopInfoCards({ shop }: { shop: ShopDelivery & { payment_methods?: string[] | null } }) {
  const ways = deliveryLabels(shop);
  const terms = deliveryTerms(shop);
  const payment = paymentLabel(shop.payment_methods);
  interface Card {
    key: string;
    icon: ReactNode;
    label: string;
    value: string;
  }
  const cards: Card[] = [
    ways.length > 0 ? { key: 'delivery', icon: <Store color={colors.textSecondary} size={14} />, label: fr.shop.info.delivery, value: ways.join(' · ') } : null,
    terms.length > 0 ? { key: 'delivery-terms', icon: <Clock color={colors.textSecondary} size={14} />, label: fr.shop.info.terms, value: terms.join(' · ') } : null,
    payment ? { key: 'payment', icon: <Wallet color={colors.textSecondary} size={14} />, label: fr.shop.info.payment, value: payment } : null,
  ].filter((c) => c !== null);
  if (cards.length === 0 && !shop.delivery_note) return null;
  return (
    <View style={styles.root} testID="shop-delivery">
      {cards.length > 0 ? (
        <View style={styles.cards}>
          {cards.map((c) => (
            <View key={c.key} style={styles.card} testID={`shop-${c.key}`} accessible accessibilityLabel={`${c.label} : ${c.value}`}>
              <View style={styles.head}>
                {c.icon}
                <Text variant="caption" tone="secondary" style={styles.label}>
                  {c.label}
                </Text>
              </View>
              <Text variant="label" numberOfLines={3} style={styles.value}>
                {c.value}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {shop.delivery_note ? (
        <Text variant="caption" tone="secondary" testID="shop-delivery-note">
          {shop.delivery_note}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.sm, marginTop: spacing.lg },
  cards: { flexDirection: 'row', gap: spacing.sm },
  card: { flex: 1, gap: 4, paddingVertical: 10, paddingHorizontal: spacing.md, borderRadius: radius.lg, backgroundColor: colors.soft },
  head: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  label: { fontSize: 12, lineHeight: 16 },
  value: { fontSize: 13, lineHeight: 17, fontFamily: fonts.bodySemibold, color: colors.text },
});
