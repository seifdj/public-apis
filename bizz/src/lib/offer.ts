import type { PostType } from '@/lib/database.types';

/** Same order as the `post_type` enum, which is the order the server keeps them in. */
export const OFFER_TYPES: readonly PostType[] = ['object', 'service', 'creation', 'rental'];

/** Known types, once each, in the fixed order (the server stores them the same way). */
export function cleanOfferTypes(list: readonly string[] | null | undefined): PostType[] {
  return OFFER_TYPES.filter((t) => (list ?? []).includes(t));
}

export function toggleOfferType(list: readonly PostType[], type: PostType): PostType[] {
  return cleanOfferTypes(list.includes(type) ? list.filter((t) => t !== type) : [...list, type]);
}

/**
 * Types offered by the publish form: the shop's own first, then the one the post already has (editing).
 * Empty means "no restriction" (shop not loaded): the form then offers every type.
 */
export function formTypes(shopTypes: readonly string[] | null | undefined, current?: PostType): PostType[] {
  const own = cleanOfferTypes(shopTypes);
  if (own.length === 0) return [...OFFER_TYPES];
  return current && !own.includes(current) ? cleanOfferTypes([...own, current]) : own;
}

/**
 * The two sides of the search (2026-12-06, maquette D): « Objets », what you buy (objects and creations),
 * and « Prestations », what you book (services and rentals).
 */
export type OfferGroup = 'objects' | 'services';
export const OFFER_GROUPS: Record<OfferGroup, readonly PostType[]> = { objects: ['object', 'creation'], services: ['service', 'rental'] };

/** The post types of a side, for the `p_types` parameter of the search functions; null = every type. */
export function groupTypes(group: OfferGroup | null): PostType[] | null {
  return group ? [...OFFER_GROUPS[group]] : null;
}
