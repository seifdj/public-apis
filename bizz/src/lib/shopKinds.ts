/** What a shop is (shops.kinds, 0057): a place to walk into, online only, or at the client's home. A shop can be several. */
export const SHOP_KINDS = ['store', 'online', 'home'] as const;
export type ShopKind = (typeof SHOP_KINDS)[number];

/** The networks a seller already sells on (read from the shop links): shown on the shop, and a filter of the search. */
export const SHOP_NETWORKS = ['snapchat', 'instagram', 'tiktok', 'whatsapp'] as const;
export type ShopNetwork = (typeof SHOP_NETWORKS)[number];

/** A shop declares at most this many specialties. */
export const MAX_SPECIALTIES = 3;

export const cleanKinds = (kinds: readonly string[] | null | undefined): ShopKind[] => SHOP_KINDS.filter((k) => (kinds ?? []).includes(k));
export const cleanNetworks = (networks: readonly string[] | null | undefined): ShopNetwork[] => SHOP_NETWORKS.filter((n) => (networks ?? []).includes(n));
