import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useUserId } from '@/features/auth/AuthProvider';
import { fetchLinkQueue, fetchShopLink, reportShopLink, reviewShopLink, setShopLink } from '@/features/links/api';

export const linkKeys = {
  shop: (shopId: string) => ['shop-link', shopId] as const,
  queue: ['moderation', 'links'] as const,
};

/** The link of a shop. While it is being checked, asks again every 4 seconds (the check takes about a minute). */
export function useShopLink(shopId: string | undefined) {
  const userId = useUserId();
  return useQuery({
    queryKey: linkKeys.shop(shopId ?? 'none'),
    queryFn: () => fetchShopLink(shopId!),
    enabled: !!shopId && !!userId,
    staleTime: 60_000,
    refetchInterval: (q) => (q.state.data?.status === 'pending' ? 4000 : false),
  });
}

export function useSetShopLink(shopId: string | undefined) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (url: string | null) => setShopLink(url),
    onSuccess: () => client.invalidateQueries({ queryKey: linkKeys.shop(shopId ?? 'none') }),
  });
}

export function useReportShopLink() {
  return useMutation({ mutationFn: (v: { shopId: string; details: string }) => reportShopLink(v.shopId, v.details) });
}

export function useLinkQueue() {
  const userId = useUserId();
  return useQuery({ queryKey: linkKeys.queue, queryFn: fetchLinkQueue, enabled: !!userId, staleTime: 15_000, refetchInterval: 60_000 });
}

export function useReviewShopLink() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (v: { shopId: string; approve: boolean; reason?: string }) => reviewShopLink(v.shopId, v.approve, v.reason),
    onSuccess: (_d, v) => {
      void client.invalidateQueries({ queryKey: ['moderation'] });
      void client.invalidateQueries({ queryKey: linkKeys.shop(v.shopId) });
    },
  });
}
