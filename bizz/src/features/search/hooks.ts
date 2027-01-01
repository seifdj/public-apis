import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useUserId } from '@/features/auth/AuthProvider';
import { categoryCounts, correctedQuery, createAlert, deleteAlert, fetchAlerts, findShops, SEARCH_PAGE_SIZE, searchCount, searchPosts, searchTrends, setAlertActive, suggestCategories } from '@/features/search/api';
import { placeKey, usePlaceStore } from '@/store/place';
import type { PostType } from '@/lib/database.types';
import type { OfferGroup } from '@/lib/offer';
import type { SearchFilters } from '@/store/search';

export function useSearchResults(filters: SearchFilters, enabled = true) {
  const userId = useUserId();
  const place = usePlaceStore((s) => s.place);
  const radiusKm = usePlaceStore((s) => s.radiusKm);
  return useInfiniteQuery({
    queryKey: ['search', filters, placeKey(place), filters.nearbyOnly ? radiusKm : 0],
    queryFn: ({ pageParam }) => searchPosts(filters, place, radiusKm, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.items.length === SEARCH_PAGE_SIZE ? pages.length * SEARCH_PAGE_SIZE : undefined),
    enabled: !!userId && enabled,
    staleTime: 30_000,
  });
}

/** How many posts these filters would find: shown on the button of a quick search while the answers change. */
export function useSearchCount(filters: SearchFilters, enabled = true) {
  const userId = useUserId();
  const place = usePlaceStore((s) => s.place);
  const radiusKm = usePlaceStore((s) => s.radiusKm);
  return useQuery({
    queryKey: ['search-count', filters, placeKey(place), filters.nearbyOnly ? radiusKm : 0],
    queryFn: () => searchCount(filters, place, radiusKm),
    enabled: !!userId && enabled,
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  });
}

/** Category suggestions for what is being typed (2 letters or more), cached per text. */
export function useCategorySuggestions(query: string, group: OfferGroup | null = null) {
  const userId = useUserId();
  const q = query.trim();
  return useQuery({
    queryKey: ['search-suggest', q.toLowerCase(), group ?? 'all'],
    queryFn: () => suggestCategories(q, group),
    enabled: !!userId && q.length >= 2,
    staleTime: 60_000,
    placeholderData: (previous) => previous,
  });
}

/** The words the search widened to after putting a misspelling right, or null. */
export function useCorrectedQuery(query: string) {
  const userId = useUserId();
  const q = query.trim();
  return useQuery({
    queryKey: ['search-corrected', q.toLowerCase()],
    queryFn: () => correctedQuery(q),
    // under four letters a word is never put right
    enabled: !!userId && q.length >= 4,
    staleTime: 5 * 60_000,
  });
}

/** Search home: posts per category around the place. */
export function useCategoryCounts(group: OfferGroup | null) {
  const userId = useUserId();
  const place = usePlaceStore((s) => s.place);
  const radiusKm = usePlaceStore((s) => s.radiusKm);
  return useQuery({
    queryKey: ['search-category-counts', placeKey(place), radiusKm, group ?? 'all'],
    queryFn: () => categoryCounts(place, radiusKm, group),
    enabled: !!userId,
    staleTime: 5 * 60_000,
  });
}

/** Search home: « Tendances près de toi ». */
export function useSearchTrends(group: OfferGroup | null) {
  const userId = useUserId();
  const place = usePlaceStore((s) => s.place);
  const radiusKm = usePlaceStore((s) => s.radiusKm);
  return useQuery({
    queryKey: ['search-trends', placeKey(place), radiusKm, group ?? 'all'],
    queryFn: () => searchTrends(place, radiusKm, group),
    enabled: !!userId,
    staleTime: 5 * 60_000,
  });
}

/** "Vendeurs près de toi" (no query) or shops matching a name (query). */
export function useShops(options: {
  query?: string;
  categoryId?: number | null;
  type?: PostType | null;
  group?: OfferGroup | null;
  network?: string | null;
  kind?: string | null;
  openNow?: boolean;
  limit?: number;
  enabled?: boolean;
}) {
  const userId = useUserId();
  const place = usePlaceStore((s) => s.place);
  const radiusKm = usePlaceStore((s) => s.radiusKm);
  return useQuery({
    queryKey: [
      'shops-directory',
      options.query ?? '',
      options.categoryId ?? 0,
      options.type ?? '',
      options.group ?? '',
      options.network ?? '',
      options.kind ?? '',
      options.openNow ?? false,
      placeKey(place),
      radiusKm,
      options.limit ?? 20,
    ],
    queryFn: () => findShops({ ...options, place, radiusKm }),
    enabled: !!userId && (options.enabled ?? true),
    staleTime: 60_000,
  });
}

export function useAlerts() {
  const userId = useUserId();
  return useQuery({ queryKey: ['search-alerts'], queryFn: () => fetchAlerts(userId!), enabled: !!userId });
}

export function useAlertActions() {
  const client = useQueryClient();
  const userId = useUserId();
  const place = usePlaceStore((s) => s.place);
  const radiusKm = usePlaceStore((s) => s.radiusKm);
  const refresh = () => client.invalidateQueries({ queryKey: ['search-alerts'] });
  const create = useMutation({
    mutationFn: ({ filters, profileCityId }: { filters: SearchFilters; profileCityId: number | null }) => createAlert(userId!, filters, place, radiusKm, profileCityId),
    onSuccess: refresh,
  });
  const remove = useMutation({ mutationFn: deleteAlert, onSuccess: refresh });
  const toggle = useMutation({ mutationFn: ({ id, active }: { id: string; active: boolean }) => setAlertActive(id, active), onSuccess: refresh });
  return { create, remove, toggle };
}
