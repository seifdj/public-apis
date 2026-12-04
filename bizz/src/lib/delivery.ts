/** How a shop hands over what it sells. Mirrors the `shops` columns (migration 0029). */
export interface ShopDelivery {
  pickup: boolean;
  /** Delivers, or travels, up to that distance from its place. Null: does not. */
  delivery_km: number | null;
  /** Sends parcels anywhere in France. */
  ships: boolean;
  delivery_note: string | null;
}

/** 'local': the shop delivers where the customer is. 'ships': it can at least send a parcel. */
export type DeliveryReach = 'local' | 'ships';

export const DELIVERY_RADII = [5, 10, 20, 30, 50] as const;
export const DELIVERY_NOTE_MAX = 80;
const DEFAULT_RADIUS = 10;

/** The form works on switches; `km` keeps its value while local delivery is switched off. */
export interface DeliveryDraft {
  pickup: boolean;
  local: boolean;
  km: number;
  ships: boolean;
  note: string;
}

export const defaultDeliveryDraft: DeliveryDraft = { pickup: true, local: false, km: DEFAULT_RADIUS, ships: false, note: '' };

export function draftFromShop(shop: ShopDelivery): DeliveryDraft {
  return { pickup: shop.pickup, local: shop.delivery_km !== null, km: shop.delivery_km ?? DEFAULT_RADIUS, ships: shop.ships, note: shop.delivery_note ?? '' };
}

/** A shop must offer at least one way to hand over an order. */
export function hasHandover(draft: Pick<DeliveryDraft, 'pickup' | 'local' | 'ships'>): boolean {
  return draft.pickup || draft.local || draft.ships;
}

export function cleanDeliveryNote(text: string): string | null {
  const clean = text.replace(/\s+/g, ' ').trim().slice(0, DELIVERY_NOTE_MAX).trim();
  return clean === '' ? null : clean;
}

export function toDeliveryPatch(draft: DeliveryDraft): ShopDelivery {
  return { pickup: draft.pickup, delivery_km: draft.local ? Math.min(Math.max(Math.round(draft.km), 1), 200) : null, ships: draft.ships, delivery_note: cleanDeliveryNote(draft.note) };
}

/** Can this shop bring an order to someone `distanceKm` away? Local delivery wins over a parcel. */
export function deliveryReach(shop: Pick<ShopDelivery, 'delivery_km' | 'ships'>, distanceKm: number | null | undefined): DeliveryReach | null {
  if (shop.delivery_km !== null && distanceKm !== null && distanceKm !== undefined && distanceKm <= shop.delivery_km) return 'local';
  return shop.ships ? 'ships' : null;
}
