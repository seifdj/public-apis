import { useQuery } from '@tanstack/react-query';

import { useUserId } from '@/features/auth/AuthProvider';
import { fetchVideoSettings } from '@/features/video/api';

/** Whether publishing a video is offered, and how long one may be. Off while the answer is not known. */
export function useVideoSettings() {
  const userId = useUserId();
  return useQuery({ queryKey: ['video-settings'], queryFn: fetchVideoSettings, enabled: !!userId, staleTime: 5 * 60_000 });
}
