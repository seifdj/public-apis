import type { Database } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export type ShopReview = Database['public']['Functions']['shop_reviews']['Returns'][number];

/** Why I can or cannot review a shop, and the review I already wrote. */
export interface ReviewStatus {
  can_review: boolean;
  reason: 'ok' | 'own_shop' | 'no_message' | 'no_reply';
  review: { id: string; rating: number; body: string | null; created_at: string; visibility: string; editable: boolean } | null;
}

export async function fetchShopReviews(shopId: string): Promise<ShopReview[]> {
  const { data, error } = await supabase.rpc('shop_reviews', { p_shop_id: shopId });
  if (error) throw error;
  return data ?? [];
}

export async function fetchReviewStatus(shopId: string): Promise<ReviewStatus> {
  const { data, error } = await supabase.rpc('review_status', { p_shop_id: shopId });
  if (error) throw error;
  return data as unknown as ReviewStatus;
}

export async function saveReview(shopId: string, rating: number, body: string): Promise<void> {
  const { error } = await supabase.rpc('save_review', { p_shop_id: shopId, p_rating: rating, p_body: body.trim() || undefined });
  if (error) throw error;
}

export async function deleteReview(reviewId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_review', { p_review_id: reviewId });
  if (error) throw error;
}

/** Average and number of reviews of several shops at once, for lists whose rows do not carry them. */
export async function fetchShopRatings(shopIds: string[]): Promise<Record<string, { avg: number | null; count: number }>> {
  if (shopIds.length === 0) return {};
  const { data, error } = await supabase.from('shops').select('id, rating_avg, rating_count').in('id', shopIds);
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((s) => [s.id, { avg: s.rating_avg, count: s.rating_count }]));
}

/** The shop's answer to a review (0062). An empty text removes it. Only the owner of the shop can. */
export async function replyToReview(reviewId: string, body: string): Promise<void> {
  const { error } = await supabase.rpc('reply_to_review', { p_review_id: reviewId, p_body: body });
  if (error) throw error;
}
