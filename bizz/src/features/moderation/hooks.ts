import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useUserId } from '@/features/auth/AuthProvider';
import { appealAction, decideAppeal, type Decision, fetchModerationHistory, fetchModerationQueue, fetchMyDecisions, fetchReviewQueue, moderate, reviewPost, revertModeration } from '@/features/moderation/api';

const keys = {
  queue: ['moderation', 'queue'] as const,
  history: ['moderation', 'history'] as const,
  review: ['moderation', 'review'] as const,
  mine: (userId: string) => ['moderation', 'mine', userId] as const,
};

export function useModerationQueue(enabled = true) {
  const userId = useUserId();
  return useQuery({ queryKey: keys.queue, queryFn: fetchModerationQueue, enabled: enabled && !!userId, staleTime: 15_000, refetchInterval: 60_000 });
}

/** Posts waiting for validation in my zone. */
export function useReviewQueue() {
  const userId = useUserId();
  return useQuery({ queryKey: keys.review, queryFn: fetchReviewQueue, enabled: !!userId, staleTime: 15_000, refetchInterval: 60_000 });
}

export function useModerationHistory() {
  const userId = useUserId();
  return useQuery({ queryKey: keys.history, queryFn: fetchModerationHistory, enabled: !!userId, staleTime: 15_000 });
}

/** Decisions about me. Cheap: one indexed query, empty for almost everyone. */
export function useMyDecisions() {
  const userId = useUserId();
  return useQuery({ queryKey: keys.mine(userId ?? 'none'), queryFn: () => fetchMyDecisions(userId!), enabled: !!userId, staleTime: 60_000 });
}

function useRefreshModeration() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ['moderation'] });
}

export function useModerate() {
  const refresh = useRefreshModeration();
  return useMutation({ mutationFn: (v: { reportId: string; action: Decision; reason: string; days?: number }) => moderate(v.reportId, v.action, v.reason, v.days), onSuccess: refresh });
}

export function useReviewPost() {
  const refresh = useRefreshModeration();
  return useMutation({ mutationFn: (v: { postId: string; approve: boolean; reason?: string }) => reviewPost(v.postId, v.approve, v.reason), onSuccess: refresh });
}

export function useRevertModeration() {
  const refresh = useRefreshModeration();
  return useMutation({ mutationFn: (v: { actionId: string; reason: string }) => revertModeration(v.actionId, v.reason), onSuccess: refresh });
}

export function useDecideAppeal() {
  const refresh = useRefreshModeration();
  return useMutation({ mutationFn: (v: { actionId: string; verdict: 'upheld' | 'overturned'; note: string }) => decideAppeal(v.actionId, v.verdict, v.note), onSuccess: refresh });
}

export function useAppeal() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (v: { actionId: string; text: string }) => appealAction(v.actionId, v.text),
    onSuccess: () => client.invalidateQueries({ queryKey: ['moderation'] }),
  });
}
