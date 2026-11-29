import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useUserId } from '@/features/auth/AuthProvider';
import { deleteReview, fetchReviewStatus, fetchShopReviews, saveReview } from '@/features/reviews/api';

export function useShopReviews(shopId: string | undefined) {
  const userId = useUserId();
  return useQuery({ queryKey: ['reviews', shopId ?? 'none'], queryFn: () => fetchShopReviews(shopId!), enabled: !!userId && !!shopId, staleTime: 30_000 });
}

export function useReviewStatus(shopId: string | undefined) {
  const userId = useUserId();
  return useQuery({ queryKey: ['reviews', shopId ?? 'none', 'status'], queryFn: () => fetchReviewStatus(shopId!), enabled: !!userId && !!shopId, staleTime: 30_000 });
}

/** A review changes the list, my status, and the average shown on the shop page. */
export function useReviewActions(shopId: string) {
  const client = useQueryClient();
  const refresh = () => Promise.all([client.invalidateQueries({ queryKey: ['reviews', shopId] }), client.invalidateQueries({ queryKey: ['shop'] })]);
  return {
    save: useMutation({ mutationFn: (v: { rating: number; body: string }) => saveReview(shopId, v.rating, v.body), onSuccess: refresh }),
    remove: useMutation({ mutationFn: (reviewId: string) => deleteReview(reviewId), onSuccess: refresh }),
  };
}
