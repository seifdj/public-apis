import { searchPosts } from '@/features/search/api';
import type { FeedItem } from '@/features/social/api';
import { supabase } from '@/lib/supabase';
import type { Place } from '@/store/place';
import { emptyFilters } from '@/store/search';

/** A dish cooked around me: a search result, with its kind (« Burgers », « Tacos et wraps »…) when the seller gave one. */
export type Dish = FeedItem & { subcategory_id: number | null };

/**
 * What can be eaten around a place: the first page of each food category, then the kind of each dish (the search
 * does not return it).
 */
export async function fetchDishes(categoryIds: readonly number[], place: Place, radiusKm: number): Promise<Dish[]> {
  const pages = await Promise.all(categoryIds.map((categoryId) => searchPosts({ ...emptyFilters, categoryId, nearbyOnly: true }, place, radiusKm, 0)));
  const items = pages.flatMap((page) => page.items);
  if (items.length === 0) return [];
  const { data, error } = await supabase
    .from('posts')
    .select('id, subcategory_id')
    .in(
      'id',
      items.map((i) => i.id),
    );
  if (error) throw error;
  const kinds = new Map((data ?? []).map((row) => [row.id, row.subcategory_id]));
  return items.map((item) => ({ ...item, subcategory_id: kinds.get(item.id) ?? null }));
}
