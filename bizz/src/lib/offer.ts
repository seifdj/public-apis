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

/** The sides a shop is on, from what it says it offers (« Créations » alone: the objects side). */
export function groupsOfTypes(types: readonly PostType[]): OfferGroup[] {
  return (Object.keys(OFFER_GROUPS) as OfferGroup[]).filter((group) => OFFER_GROUPS[group].some((type) => types.includes(type)));
}

/**
 * The categories a seller chooses from (0058): those of a side the shop is on. A shop that offers only services is not
 * shown « Mode et sneakers ». Categories already chosen (`keep`) stay in the list, so that they can still be removed
 * or kept; with no type known, every category is offered.
 */
export function categoriesForTypes<T extends { id: number; sides: readonly string[] }>(categories: readonly T[], types: readonly PostType[], keep: readonly (number | null | undefined)[] = []): T[] {
  const groups = groupsOfTypes(types);
  if (groups.length === 0) return [...categories];
  return categories.filter((c) => keep.includes(c.id) || groups.some((group) => c.sides.includes(group)));
}

/** The post types of a side, for the `p_types` parameter of the search functions; null = every type. */
export function groupTypes(group: OfferGroup | null): PostType[] | null {
  return group ? [...OFFER_GROUPS[group]] : null;
}
