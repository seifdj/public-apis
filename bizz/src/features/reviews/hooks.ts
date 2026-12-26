import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useUserId } from '@/features/auth/AuthProvider';
import { deleteReview, fetchReviewStatus, fetchShopRatings, fetchShopReviews, saveReview, replyToReview } from '@/features/reviews/api';

export function useShopReviews(shopId: string | undefined) {
  const userId = useUserId();
  return useQuery({ queryKey: ['reviews', shopId ?? 'none'], queryFn: () => fetchShopReviews(shopId!), enabled: !!userId && !!shopId, staleTime: 30_000 });
}

export function useReviewStatus(shopId: string | undefined) {
  const userId = useUserId();
  return useQuery({ queryKey: ['reviews', shopId ?? 'none', 'status'], queryFn: () => fetchReviewStatus(shopId!), enabled: !!userId && !!shopId, staleTime: 30_000 });
}

/** Ratings of the shops of a list (home, search results), keyed by shop id. One request per distinct set of shops. */
export function useShopRatings(shopIds: string[]) {
  const userId = useUserId();
  const ids = [...new Set(shopIds)].sort();
  return useQuery({ queryKey: ['shop-ratings', ids.join(',')], queryFn: () => fetchShopRatings(ids), enabled: !!userId && ids.length > 0, staleTime: 5 * 60_000, placeholderData: (previous) => previous });
}

/** A review changes the list, my status, and the average shown on the shop page. */
export function useReviewActions(shopId: string) {
  const client = useQueryClient();
  const refresh = () => Promise.all([client.invalidateQueries({ queryKey: ['reviews', shopId] }), client.invalidateQueries({ queryKey: ['shop'] }), client.invalidateQueries({ queryKey: ['shop-ratings'] })]);
  return {
    save: useMutation({ mutationFn: (v: { rating: number; body: string }) => saveReview(shopId, v.rating, v.body), onSuccess: refresh }),
    remove: useMutation({ mutationFn: (reviewId: string) => deleteReview(reviewId), onSuccess: refresh }),
    reply: useMutation({ mutationFn: (v: { reviewId: string; body: string }) => replyToReview(v.reviewId, v.body), onSuccess: refresh }),
  };
}
