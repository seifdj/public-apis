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
