import { type FeedItem, toFeedItem } from '@/features/social/api';
import type { Database, PostType, SearchAlert } from '@/lib/database.types';
import { groupTypes, type OfferGroup } from '@/lib/offer';
import { supabase } from '@/lib/supabase';
import { type Place, placeParams } from '@/store/place';
import type { SearchFilters } from '@/store/search';

export const SEARCH_PAGE_SIZE = 24;

export interface SearchPage {
  items: FeedItem[];
  /** Number of matching posts over all pages. */
  total: number;
}

/** The filters as `search_posts` takes them (paging apart). */
function searchParams(filters: SearchFilters, place: Place, radiusKm: number) {
  return {
    ...(filters.query.trim() ? { p_query: filters.query.trim() } : {}),
    ...(filters.categoryId !== null ? { p_category_id: filters.categoryId } : {}),
    ...(filters.subcategoryId !== null ? { p_subcategory_id: filters.subcategoryId } : {}),
    ...(filters.audience ? { p_audience: filters.audience } : {}),
    ...(filters.type ? { p_type: filters.type } : {}),
    ...(filters.group ? { p_types: groupTypes(filters.group)! } : {}),
    ...(filters.priceMinCents !== null ? { p_price_min: filters.priceMinCents } : {}),
    ...(filters.priceMaxCents !== null ? { p_price_max: filters.priceMaxCents } : {}),
    ...(filters.minRating !== null ? { p_min_rating: filters.minRating } : {}),
    ...(filters.nearbyOnly ? { p_radius_km: radiusKm } : {}),
    ...(filters.deliveryOnly ? { p_delivery: true } : {}),
    ...(filters.sinceHours !== null ? { p_since_hours: filters.sinceHours } : {}),
    ...(filters.network ? { p_network: filters.network } : {}),
    ...(filters.shopKind ? { p_kind: filters.shopKind } : {}),
    ...(filters.openNow ? { p_open_now: true } : {}),
    ...placeParams(place),
    p_sort: filters.sort,
  };
}

export async function searchPosts(filters: SearchFilters, place: Place, radiusKm: number, offset: number): Promise<SearchPage> {
  const { data, error } = await supabase.rpc('search_posts', { ...searchParams(filters, place, radiusKm), p_limit: SEARCH_PAGE_SIZE, p_offset: offset });
  if (error) throw error;
  const rows = data ?? [];
  return { items: rows.map(toFeedItem), total: rows[0]?.total_count ?? 0 };
}

/** How many posts a search would find, without fetching them: the figure on the button of a quick search. */
export async function searchCount(filters: SearchFilters, place: Place, radiusKm: number): Promise<number> {
  const { data, error } = await supabase.rpc('search_posts', { ...searchParams(filters, place, radiusKm), p_limit: 1, p_offset: 0 });
  if (error) throw error;
  return data?.[0]?.total_count ?? 0;
}

export interface CategorySuggestion {
  categoryId: number;
  label: string;
  count: number;
}

/** While typing: the categories where these words are found, with how many posts. */
export async function suggestCategories(query: string, group: OfferGroup | null): Promise<CategorySuggestion[]> {
  const { data, error } = await supabase.rpc('search_suggest', { p_query: query, ...(group ? { p_types: groupTypes(group)! } : {}) });
  if (error) throw error;
  return (data ?? []).map((r) => ({ categoryId: r.category_id, label: r.label, count: r.n }));
}

/** What the search also looked for when it put a word right (« gato » gives « gateau »), or null. */
export async function correctedQuery(query: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('search_corrected', { p_query: query });
  if (error) throw error;
  return data || null;
}

/** Search home: how many posts each category has around the place (radius only when the place is known). */
export async function categoryCounts(place: Place, radiusKm: number, group: OfferGroup | null): Promise<Map<number, number>> {
  const { data, error } = await supabase.rpc('search_category_counts', { ...placeParams(place), p_radius_km: radiusKm, ...(group ? { p_types: groupTypes(group)! } : {}) });
  if (error) throw error;
  return new Map((data ?? []).map((r) => [r.category_id, r.n]));
}

export interface SearchTrend {
  tag: string;
  count: number;
}

/** Search home: « Tendances près de toi », the hashtags with the most activity around the place. */
export async function searchTrends(place: Place, radiusKm: number, group: OfferGroup | null): Promise<SearchTrend[]> {
  const { data, error } = await supabase.rpc('search_trends', { ...placeParams(place), p_radius_km: radiusKm, p_limit: 5, ...(group ? { p_types: groupTypes(group)! } : {}) });
  if (error) throw error;
  return (data ?? []).map((r) => ({ tag: r.tag, count: r.n }));
}

export type DirectoryShop = Database['public']['Functions']['find_shops']['Returns'][number];

/**
 * Counts a search sent, with how much it found. No account is kept with it (0056): it tells which trades are
 * asked for and missing. Never blocks the search: a failure is ignored by the caller.
 */
export async function logSearch(query: string, categoryId: number | null, cityId: number | null, results: number): Promise<void> {
  const { error } = await supabase.rpc('log_search', {
    p_query: query,
    ...(categoryId !== null ? { p_category_id: categoryId } : {}),
    ...(cityId !== null ? { p_city_id: cityId } : {}),
    p_results: results,
  });
  if (error) throw error;
}

/** Without a query: shops around the place. With a query: shops matching the name anywhere, or what they say and sell around the place. */
export async function findShops(options: {
  query?: string;
  place: Place;
  radiusKm: number;
  categoryId?: number | null;
  type?: PostType | null;
  group?: OfferGroup | null;
  network?: string | null;
  kind?: string | null;
  openNow?: boolean;
  limit?: number;
}): Promise<DirectoryShop[]> {
  const { data, error } = await supabase.rpc('find_shops', {
    ...(options.query?.trim() ? { p_query: options.query.trim() } : {}),
    ...placeParams(options.place),
    p_radius_km: options.radiusKm,
    ...(options.categoryId ? { p_category_id: options.categoryId } : {}),
    ...(options.type ? { p_type: options.type } : {}),
    ...(options.group ? { p_types: groupTypes(options.group)! } : {}),
    ...(options.network ? { p_network: options.network } : {}),
    ...(options.kind ? { p_kind: options.kind } : {}),
    ...(options.openNow ? { p_open_now: true } : {}),
    p_limit: options.limit ?? 20,
  });
  if (error) throw error;
  return data ?? [];
}

export async function fetchAlerts(userId: string): Promise<SearchAlert[]> {
  const { data, error } = await supabase.from('search_alerts').select('*').eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

/** Saves the current search as an alert. The city is kept only when the search is restricted to a radius. */
export async function createAlert(userId: string, filters: SearchFilters, place: Place, radiusKm: number, profileCityId: number | null): Promise<void> {
  const cityId = !filters.nearbyOnly ? null : place.mode === 'city' ? place.city.id : profileCityId;
  const { error } = await supabase.from('search_alerts').insert({
    user_id: userId,
    query: filters.query.trim() || null,
    category_id: filters.categoryId,
    type: filters.type,
    city_id: cityId,
    radius_km: cityId ? radiusKm : null,
    price_min_cents: filters.priceMinCents,
    price_max_cents: filters.priceMaxCents,
  });
  if (error) throw error;
}

export async function deleteAlert(alertId: string): Promise<void> {
  const { error } = await supabase.from('search_alerts').delete().eq('id', alertId);
  if (error) throw error;
}

export async function setAlertActive(alertId: string, active: boolean): Promise<void> {
  const { error } = await supabase.from('search_alerts').update({ is_active: active }).eq('id', alertId);
  if (error) throw error;
}
