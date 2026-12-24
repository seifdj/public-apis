import { fr } from '@/i18n/fr';
import { cleanPaymentMethods, formatEuros, type HandoverVoice, knownDelay, type ShopDelivery } from '@/lib/delivery';

/** The words of the handover: those of a shop that sells things, or those of a shop that only offers services. */
export function deliveryWords(voice: HandoverVoice) {
  return voice === 'service' ? { ...fr.delivery, ...fr.delivery.service } : fr.delivery;
}

/** The ways a shop hands over its orders, as short sentences. */
export function deliveryLabels(shop: ShopDelivery, voice: HandoverVoice = 'goods'): string[] {
  const words = deliveryWords(voice);
  return [shop.pickup ? words.linePickup : null, shop.delivery_km !== null ? words.lineLocal(shop.delivery_km) : null, shop.ships ? words.lineShips : null].filter((l): l is string => l !== null);
}

/** What delivery (or travelling) costs and how long it takes, when the seller said so: "Livraison gratuite · Sous 48 h". */
export function deliveryTerms(shop: ShopDelivery, voice: HandoverVoice = 'goods'): string[] {
  if (shop.delivery_km === null && !shop.ships) return [];
  const words = deliveryWords(voice);
  const delay = knownDelay(shop.delivery_delay);
  return [
    shop.delivery_fee_cents === 0 ? words.termFree : shop.delivery_fee_cents !== null ? words.termFee(formatEuros(shop.delivery_fee_cents)) : null,
    shop.delivery_free_from_cents !== null && shop.delivery_fee_cents !== 0 ? words.termFreeFrom(formatEuros(shop.delivery_free_from_cents)) : null,
    delay ? fr.delivery.delays[delay] : null,
  ].filter((l): l is string => l !== null);
}

export function paymentLabel(methods: readonly string[] | null | undefined): string {
  return cleanPaymentMethods(methods)
    .map((m) => fr.payment.methods[m])
    .join(', ');
}
