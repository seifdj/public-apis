import { useQuery } from '@tanstack/react-query';

import { useUserId } from '@/features/auth/AuthProvider';
import { fetchHomeFeatured } from '@/features/home/api';
import { placeKey, usePlaceStore } from '@/store/place';

export function useHomeFeatured() {
  const userId = useUserId();
  const place = usePlaceStore((s) => s.place);
  const radiusKm = usePlaceStore((s) => s.radiusKm);
  return useQuery({
    queryKey: ['home-featured', placeKey(place), radiusKm],
    queryFn: () => fetchHomeFeatured(place, radiusKm),
    enabled: !!userId,
    staleTime: 5 * 60_000,
  });
}
