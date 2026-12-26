/** How a shop hands over what it sells, and how it gets paid. Mirrors the `shops` columns (migrations 0029 and 0030). */
export interface ShopDelivery {
  pickup: boolean;
  /** Delivers, or travels, up to that distance from its place. Null: does not. */
  delivery_km: number | null;
  /** Sends parcels anywhere in France. */
  ships: boolean;
  delivery_note: string | null;
  /** 0 = free. Null = the seller did not say. */
  delivery_fee_cents: number | null;
  /** Delivery is free above that basket. */
  delivery_free_from_cents: number | null;
  delivery_delay: string | null;
}

/** 'local': the shop delivers where the customer is. 'ships': it can at least send a parcel. */
export type DeliveryReach = 'local' | 'ships';

export const DELIVERY_RADII = [5, 10, 20, 30, 50] as const;
export const DELIVERY_NOTE_MAX = 80;
const DEFAULT_RADIUS = 10;

export const DELIVERY_DELAYS = ['same_day', '24h', '48h', 'week', 'appointment'] as const;
export type DeliveryDelay = (typeof DELIVERY_DELAYS)[number];

export const PAYMENT_METHODS = ['cash', 'card', 'transfer', 'wero', 'paypal', 'lydia'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type FeeMode = 'unset' | 'free' | 'paid';

/** The form works on switches and chips; values are kept while their switch is off. */
export interface DeliveryDraft {
  pickup: boolean;
  local: boolean;
  km: number;
  ships: boolean;
  note: string;
  fee: FeeMode;
  feeCents: number | null;
  freeFromCents: number | null;
  delay: DeliveryDelay | null;
}

export const defaultDeliveryDraft: DeliveryDraft = { pickup: true, local: false, km: DEFAULT_RADIUS, ships: false, note: '', fee: 'unset', feeCents: null, freeFromCents: null, delay: null };

export function knownDelay(value: string | null | undefined): DeliveryDelay | null {
  return (DELIVERY_DELAYS as readonly string[]).includes(value ?? '') ? (value as DeliveryDelay) : null;
}

export function draftFromShop(shop: ShopDelivery): DeliveryDraft {
  const fee: FeeMode = shop.delivery_fee_cents === 0 ? 'free' : shop.delivery_fee_cents !== null || shop.delivery_free_from_cents !== null ? 'paid' : 'unset';
  return {
    pickup: shop.pickup,
    local: shop.delivery_km !== null,
    km: shop.delivery_km ?? DEFAULT_RADIUS,
    ships: shop.ships,
    note: shop.delivery_note ?? '',
    fee,
    feeCents: fee === 'paid' ? shop.delivery_fee_cents : null,
    freeFromCents: fee === 'paid' ? shop.delivery_free_from_cents : null,
    delay: knownDelay(shop.delivery_delay),
  };
}

/**
 * How the app talks about the handover. A shop that only offers services has nothing to « retirer » or to « livrer »:
 * the client comes, the seller travels, or it is done from a distance. Rentals are picked up like goods.
 */
export type HandoverVoice = 'goods' | 'service';

export function handoverVoice(types: readonly string[] | null | undefined): HandoverVoice {
  const list = types ?? [];
  return list.length > 0 && list.every((t) => t === 'service') ? 'service' : 'goods';
}

/** A shop must offer at least one way to hand over an order. */
export function hasHandover(draft: Pick<DeliveryDraft, 'pickup' | 'local' | 'ships'>): boolean {
  return draft.pickup || draft.local || draft.ships;
}

export function cleanDeliveryNote(text: string): string | null {
  const clean = text.replace(/\s+/g, ' ').trim().slice(0, DELIVERY_NOTE_MAX).trim();
  return clean === '' ? null : clean;
}

const within = (cents: number | null, min: number, max: number): number | null => (cents !== null && Number.isFinite(cents) && cents >= min && cents <= max ? Math.round(cents) : null);

/** What is written to the shop. Cost, delay and note only make sense when something is delivered or sent. */
export function toDeliveryPatch(draft: DeliveryDraft): ShopDelivery {
  const delivers = draft.local || draft.ships;
  return {
    pickup: draft.pickup,
    delivery_km: draft.local ? Math.min(Math.max(Math.round(draft.km), 1), 200) : null,
    ships: draft.ships,
    delivery_note: delivers ? cleanDeliveryNote(draft.note) : null,
    delivery_fee_cents: !delivers || draft.fee === 'unset' ? null : draft.fee === 'free' ? 0 : within(draft.feeCents, 1, 100_000),
    delivery_free_from_cents: delivers && draft.fee === 'paid' ? within(draft.freeFromCents, 100, 1_000_000) : null,
    delivery_delay: delivers ? draft.delay : null,
  };
}

/** Can this shop bring an order to someone `distanceKm` away? Local delivery wins over a parcel. */
export function deliveryReach(shop: Pick<ShopDelivery, 'delivery_km' | 'ships'>, distanceKm: number | null | undefined): DeliveryReach | null {
  if (shop.delivery_km !== null && distanceKm !== null && distanceKm !== undefined && distanceKm <= shop.delivery_km) return 'local';
  return shop.ships ? 'ships' : null;
}

/** Known methods only, once each, always in the same order. */
export function cleanPaymentMethods(list: readonly string[] | null | undefined): PaymentMethod[] {
  return PAYMENT_METHODS.filter((m) => (list ?? []).includes(m));
}

export function togglePaymentMethod(list: readonly PaymentMethod[], method: PaymentMethod): PaymentMethod[] {
  return cleanPaymentMethods(list.includes(method) ? list.filter((m) => m !== method) : [...list, method]);
}

/** 300 -> "3 €", 350 -> "3,50 €". */
export function formatEuros(cents: number): string {
  const euros = Math.floor(cents / 100);
  const rest = cents % 100;
  return `${rest === 0 ? euros : `${euros},${String(rest).padStart(2, '0')}`} €`;
}
