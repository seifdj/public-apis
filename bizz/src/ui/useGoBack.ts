import { useRouter } from 'expo-router';
import { useCallback } from 'react';

/**
 * The back button of a screen. With a previous screen it goes back to it. Without one (the screen was opened from
 * a notification, a link, or a page refresh) it goes home, which sends each person to their own space: a screen
 * must never be a dead end.
 */
export function useGoBack(): () => void {
  const router = useRouter();
  return useCallback(() => (router.canGoBack() ? router.back() : router.replace('/')), [router]);
}
