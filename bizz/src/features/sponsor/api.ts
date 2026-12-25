import type { Database } from '@/lib/database.types';
import type { AnyMedia } from '@/lib/media';
import { supabase } from '@/lib/supabase';
import { type Place, placeParams } from '@/store/place';

type Row = Database['public']['Functions']['sponsored_shop']['Returns'][number];
/** The shop put forward around where I look, with the covers of its three latest articles. */
export type SponsoredShop = Omit<Row, 'covers'> & { covers: AnyMedia[] };
export type MySponsorship = Database['public']['Functions']['my_sponsorship']['Returns'][number];

/** One spot per city, shown within 30 km of the shop: null when nobody is put forward here. */
export async function fetchSponsoredShop(place: Place): Promise<SponsoredShop | null> {
  const { data, error } = await supabase.rpc('sponsored_shop', placeParams(place));
  if (error) throw error;
  const row = data?.[0];
  return row ? { ...row, covers: (row.covers as unknown as AnyMedia[]) ?? [] } : null;
}

/** Counts that the card was seen, or that the shop was opened from it. Never blocks what the person does. */
export function recordSponsorEvent(id: string, kind: 'view' | 'visit'): void {
  void supabase.rpc('record_sponsor_event', { p_id: id, p_kind: kind }).then(
    () => {},
    () => {},
  );
}

/** The spot of my own shop while it runs, with what it brought so far. */
export async function fetchMySponsorship(): Promise<MySponsorship | null> {
  const { data, error } = await supabase.rpc('my_sponsorship');
  if (error) throw error;
  return data?.[0] ?? null;
}
