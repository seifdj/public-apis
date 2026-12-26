import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { deliveryLabels, deliveryTerms, paymentLabel } from '@/features/delivery/DeliveryLines';
import { useShopInk } from '@/features/studio/ink';
import { fr } from '@/i18n/fr';
import type { HandoverVoice, ShopDelivery } from '@/lib/delivery';
import { colors, fonts, fontScale, radius, spacing } from '@/theme/theme';
import { Text } from '@/ui';
import { Clock, MessageCircle, Store, Wallet } from '@/ui/icons';

/**
 * Shop page and publication: how the orders are handed over, what it costs and how to pay, then the seller's
 * own note. One quiet block with a line per subject (only those the seller filled in), separated by
 * hairlines: it reads like a list, takes little height, and leaves the room to what the shop sells. An icon
 * says the subject; its name is read out to a screen reader. A text is never cut.
 */
export function ShopInfoCards({ shop, voice = 'goods', style }: { shop: ShopDelivery & { payment_methods?: string[] | null }; voice?: HandoverVoice; style?: StyleProp<ViewStyle> }) {
  const ink = useShopInk();
  const ways = deliveryLabels(shop, voice);
  const terms = deliveryTerms(shop, voice);
  const payment = paymentLabel(shop.payment_methods);
  interface Line {
    key: string;
    icon: ReactNode;
    label: string;
    value: string;
    quiet?: boolean;
  }
  const lines: Line[] = [
    ways.length > 0 ? { key: 'delivery', icon: <Store color={ink.text} size={16} />, label: fr.shop.info.delivery, value: ways.join(' · ') } : null,
    terms.length > 0 ? { key: 'delivery-terms', icon: <Clock color={ink.text} size={16} />, label: fr.shop.info.terms, value: terms.join(' · ') } : null,
    payment ? { key: 'payment', icon: <Wallet color={ink.text} size={16} />, label: fr.shop.info.payment, value: payment } : null,
    shop.delivery_note ? { key: 'delivery-note', icon: <MessageCircle color={ink.secondary} size={16} />, label: fr.shop.info.note, value: shop.delivery_note, quiet: true } : null,
  ].filter((l) => l !== null);
  if (lines.length === 0) return null;
  return (
    <View style={[styles.root, { backgroundColor: ink.panel }, style]} testID="shop-info">
      {lines.map((l, i) => (
        <View key={l.key} style={[styles.line, i > 0 && styles.divider, i > 0 && { borderTopColor: ink.hairline }]} testID={`shop-${l.key}`} accessible accessibilityLabel={`${l.label} : ${l.value}`}>
          <View style={styles.icon}>{l.icon}</View>
          <Text variant="label" style={[styles.value, l.quiet && styles.quiet, { color: l.quiet ? ink.secondary : ink.text }]}>
            {l.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { marginTop: spacing.lg, paddingHorizontal: spacing.md, borderRadius: radius.lg, backgroundColor: colors.primarySoft },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, paddingVertical: 10 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  // the icon sits on the first line of its text
  icon: { height: 18, justifyContent: 'center' },
  value: { flex: 1, ...fontScale.s13, fontFamily: fonts.bodySemibold, color: colors.text },
  quiet: { fontFamily: fonts.body, color: colors.textSecondary },
});
