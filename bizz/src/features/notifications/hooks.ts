import { useQuery } from '@tanstack/react-query';

import { useUserId } from '@/features/auth/AuthProvider';
import { fetchNotifications } from '@/features/notifications/api';
import { queryKeys } from '@/lib/queryClient';

export function useNotifications() {
  const userId = useUserId();
  return useQuery({ queryKey: queryKeys.notifications, queryFn: fetchNotifications, enabled: !!userId, staleTime: 15_000 });
}
