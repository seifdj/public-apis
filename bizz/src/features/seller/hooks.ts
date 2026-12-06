import { useQuery } from '@tanstack/react-query';

import { useUserId } from '@/features/auth/AuthProvider';
import { fetchDashboard, fetchPostStats } from '@/features/seller/api';

export function useDashboard() {
  const userId = useUserId();
  return useQuery({ queryKey: ['dashboard', userId], queryFn: fetchDashboard, enabled: !!userId, staleTime: 20_000, refetchInterval: 60_000 });
}

export function usePostStats(postId: string | undefined, enabled: boolean) {
  return useQuery({ queryKey: ['post-stats', postId], queryFn: () => fetchPostStats(postId!), enabled: enabled && !!postId, staleTime: 20_000 });
}
