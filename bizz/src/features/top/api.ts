import type { Database } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import { type Place, placeParams } from '@/store/place';

export type TopShop = Database['public']['Functions']['top_shops']['Returns'][number];
export type TopScope = 'nearby' | 'everywhere';

/** Shops ranked by their activity of the last 7 days, around the place (`nearby`) or in the whole country. */
export async function fetchTopShops(scope: TopScope, place: Place, radiusKm: number): Promise<TopShop[]> {
  const { data, error } = await supabase.rpc('top_shops', { ...placeParams(place), ...(scope === 'nearby' ? { p_radius_km: radiusKm } : {}), p_limit: 20 });
  if (error) throw error;
  return data ?? [];
}
