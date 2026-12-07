import type { Database } from '@/lib/database.types';
import type { AnyMedia } from '@/lib/media';
import { supabase } from '@/lib/supabase';
import { type Place, placeParams } from '@/store/place';

type Row = Database['public']['Functions']['home_featured']['Returns'][number];

/** One picture of a featured shop: the first media of one of its latest posts. */
export interface FeaturedCover extends AnyMedia {
  post_id: string;
}

export type FeaturedShop = Omit<Row, 'covers'> & { covers: FeaturedCover[] };

/** « À la une »: the most active shops of the last 7 days around the place, each with the pictures of its latest posts. */
export async function fetchHomeFeatured(place: Place, radiusKm: number): Promise<FeaturedShop[]> {
  const { data, error } = await supabase.rpc('home_featured', { ...placeParams(place), p_radius_km: radiusKm, p_limit: 6 });
  if (error) throw error;
  return (data ?? []).map((row) => ({ ...row, covers: Array.isArray(row.covers) ? (row.covers as unknown as FeaturedCover[]) : [] }));
}
