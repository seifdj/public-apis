/** What a shop page can still gain, in the order it is suggested to the seller. */
export const SHOP_GAPS = ['avatar', 'article', 'specialties', 'bio', 'cover', 'links', 'payment'] as const;
export type ShopGap = (typeof SHOP_GAPS)[number];

export interface ShopCompletionInput {
  avatar_url: string | null;
  bio: string | null;
  cover_url: string | null;
  instagram: string | null;
  snapchat: string | null;
  tiktok: string | null;
  whatsapp: string | null;
  payment_methods: readonly string[] | null;
  specialties?: readonly number[] | null;
}

const filled = (value: string | null | undefined) => !!value && value.trim().length > 0;

/**
 * How complete a shop page is, for the « Ta boutique est complète à 80 % » bar of the Boutique tab:
 * a photo, a first article (a page with nothing to see is not complete), its specialties (what makes it findable in the
 * directory, 0057), a bio, a cover, at least one network and the accepted payments. `hasSite` counts the website link
 * (kept in another table) as a network; `hasArticle` says whether the shop has anything online, showcase included.
 */
export function shopCompletion(shop: ShopCompletionInput, hasSite = false, hasArticle = false): { percent: number; missing: ShopGap[] } {
  const done: Record<ShopGap, boolean> = {
    avatar: filled(shop.avatar_url),
    article: hasArticle,
    specialties: (shop.specialties ?? []).length > 0,
    bio: filled(shop.bio),
    cover: filled(shop.cover_url),
    links: hasSite || filled(shop.instagram) || filled(shop.snapchat) || filled(shop.tiktok) || filled(shop.whatsapp),
    payment: (shop.payment_methods ?? []).length > 0,
  };
  const missing = SHOP_GAPS.filter((gap) => !done[gap]);
  return { percent: Math.round(((SHOP_GAPS.length - missing.length) / SHOP_GAPS.length) * 100), missing };
}
