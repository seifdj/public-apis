import { create } from 'zustand';

import type { Audience, PostType } from '@/lib/database.types';
import type { OfferGroup } from '@/lib/offer';
import type { ShopKind, ShopNetwork } from '@/lib/shopKinds';

export type SearchSort = 'relevance' | 'recent' | 'price_asc' | 'price_desc' | 'distance';

export interface SearchFilters {
  query: string;
  categoryId: number | null;
  /** A detail of the category (« Baskets »); cleared when the category changes. */
  subcategoryId: number | null;
  /** « Femme » or « Homme » (each also shows what is for everyone), for clothes and jewellery. */
  audience: Audience | null;
  type: PostType | null;
  /** « Objets » or « Prestations » (null = both). */
  group: OfferGroup | null;
  priceMinCents: number | null;
  priceMaxCents: number | null;
  minRating: number | null;
  /** Restrict to the radius around the current place. Off = everywhere in France. */
  nearbyOnly: boolean;
  /** Only what can reach me: shops that deliver where I am, or that send parcels. */
  deliveryOnly: boolean;
  /** Only posts published (or put back on top) in the last N hours. */
  sinceHours: number | null;
  /** Only shops that also sell on this network (« vend sur Snapchat »). */
  network: ShopNetwork | null;
  /** Only shops of this kind: a physical shop, online, or at the client's home. */
  shopKind: ShopKind | null;
  /** Only shops that are open right now (0064). A shop that did not give its hours is left out. */
  openNow: boolean;
  sort: SearchSort;
}

export const emptyFilters: SearchFilters = {
  query: '',
  categoryId: null,
  subcategoryId: null,
  audience: null,
  type: null,
  group: null,
  priceMinCents: null,
  priceMaxCents: null,
  minRating: null,
  nearbyOnly: false,
  deliveryOnly: false,
  sinceHours: null,
  network: null,
  shopKind: null,
  openNow: false,
  sort: 'relevance',
};

interface SearchState {
  filters: SearchFilters;
  setFilters: (patch: Partial<SearchFilters>) => void;
  /** Starts a new search from the search home (query or category), other filters cleared. */
  start: (patch: Partial<SearchFilters>) => void;
  /** The side chosen on the search home (« Tout / Objets / Prestations »), kept while the app is open. */
  homeGroup: OfferGroup | null;
  setHomeGroup: (group: OfferGroup | null) => void;
}

export const useSearchStore = create<SearchState>((set) => ({
  filters: emptyFilters,
  setFilters: (patch) => set((s) => ({ filters: mergeFilters(s.filters, patch) })),
  start: (patch) => set({ filters: { ...emptyFilters, ...patch } }),
  homeGroup: null,
  setHomeGroup: (homeGroup) => set({ homeGroup }),
}));

/** Applies a change of filters. A new category drops the sub-category and « pour qui » of the old one, unless the change sets them too. */
export function mergeFilters(current: SearchFilters, patch: Partial<SearchFilters>): SearchFilters {
  const next = { ...current, ...patch };
  if (next.categoryId !== current.categoryId) {
    if (next.subcategoryId === current.subcategoryId) next.subcategoryId = null;
    if (next.audience === current.audience) next.audience = null;
  }
  return next;
}

/** Number of active filters shown on the "Filtres" chip (query and sort excluded). */
export function countActiveFilters(f: SearchFilters): number {
  return [
    f.categoryId !== null,
    f.group !== null,
    f.type !== null,
    f.priceMinCents !== null || f.priceMaxCents !== null,
    f.minRating !== null,
    f.nearbyOnly,
    f.deliveryOnly,
    f.sinceHours !== null,
    f.network !== null,
    f.shopKind !== null,
    f.openNow,
  ].filter(Boolean).length;
}
