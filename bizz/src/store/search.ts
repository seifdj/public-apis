import { create } from 'zustand';

import type { PostType } from '@/lib/database.types';
import type { OfferGroup } from '@/lib/offer';

export type SearchSort = 'relevance' | 'recent' | 'price_asc' | 'price_desc' | 'distance';

export interface SearchFilters {
  query: string;
  categoryId: number | null;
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
  sort: SearchSort;
}

export const emptyFilters: SearchFilters = {
  query: '',
  categoryId: null,
  type: null,
  group: null,
  priceMinCents: null,
  priceMaxCents: null,
  minRating: null,
  nearbyOnly: false,
  deliveryOnly: false,
  sinceHours: null,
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
  setFilters: (patch) => set((s) => ({ filters: { ...s.filters, ...patch } })),
  start: (patch) => set({ filters: { ...emptyFilters, ...patch } }),
  homeGroup: null,
  setHomeGroup: (homeGroup) => set({ homeGroup }),
}));

/** Number of active filters shown on the "Filtres" chip (query and sort excluded). */
export function countActiveFilters(f: SearchFilters): number {
  return [f.categoryId !== null, f.group !== null, f.type !== null, f.priceMinCents !== null || f.priceMaxCents !== null, f.minRating !== null, f.nearbyOnly, f.deliveryOnly, f.sinceHours !== null].filter(Boolean).length;
}
