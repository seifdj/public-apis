import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { deliveryLabels, deliveryTerms, paymentLabel } from '@/features/delivery/DeliveryLines';
import { fr } from '@/i18n/fr';
import type { ShopDelivery } from '@/lib/delivery';
import { colors, fonts, fontScale, radius, spacing } from '@/theme/theme';
import { Text } from '@/ui';
import { Clock, Store, Wallet } from '@/ui/icons';

/**
 * Shop page and publication: how the orders are handed over, what it costs and how to pay, as up to three
 * small cards (only those the seller filled in), then the seller's own note in a line. Side by side while
 * every text fits in two lines of its card; otherwise one card per line, full width. A text is never cut.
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
  // about how many characters a card holds per line on a phone, side by side
  const perLine = cards.length >= 3 ? 12 : cards.length === 2 ? 19 : 40;
  const stacked = cards.some((c) => c.value.length > perLine * 2);
  return (
    <View style={styles.root} testID="shop-info">
      {cards.length > 0 ? (
        <View style={stacked ? styles.stack : styles.cards}>
          {cards.map((c) => (
            <View key={c.key} style={[styles.card, !stacked && styles.cardSide]} testID={`shop-${c.key}`} accessible accessibilityLabel={`${c.label} : ${c.value}`}>
              <View style={styles.head}>
                {c.icon}
                <Text variant="caption" tone="secondary" style={styles.label}>
                  {c.label}
                </Text>
              </View>
              <Text variant="label" style={styles.value}>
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
  stack: { gap: spacing.sm },
  cardSide: { flex: 1 },
  card: { gap: 4, paddingVertical: 10, paddingHorizontal: spacing.md, borderRadius: radius.lg, backgroundColor: colors.soft },
  head: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  label: { ...fontScale.s12 },
  value: { ...fontScale.s13, fontFamily: fonts.bodySemibold, color: colors.text },
});
