import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useUserId } from '@/features/auth/AuthProvider';
import { applyReferral, fetchMyReferral } from '@/features/referral/api';

export function useMyReferral() {
  const userId = useUserId();
  return useQuery({ queryKey: ['referral', userId ?? 'none'], queryFn: fetchMyReferral, enabled: !!userId, staleTime: 30_000 });
}

export function useApplyReferral() {
  const client = useQueryClient();
  return useMutation({ mutationFn: (code: string) => applyReferral(code), onSuccess: () => client.invalidateQueries({ queryKey: ['referral'] }) });
}
