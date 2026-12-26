import { useQuery } from '@tanstack/react-query';

import { useUserId } from '@/features/auth/AuthProvider';
import { fetchMySponsorship, fetchSponsoredShop } from '@/features/sponsor/api';
import { placeKey, usePlaceStore } from '@/store/place';

export function useSponsoredShop() {
  const userId = useUserId();
  const place = usePlaceStore((s) => s.place);
  return useQuery({ queryKey: ['sponsored-shop', placeKey(place)], queryFn: () => fetchSponsoredShop(place), enabled: !!userId, staleTime: 5 * 60_000 });
}

export function useMySponsorship(enabled: boolean) {
  const userId = useUserId();
  return useQuery({ queryKey: ['shop', 'my-sponsorship', userId], queryFn: fetchMySponsorship, enabled: !!userId && enabled, staleTime: 60_000 });
}
