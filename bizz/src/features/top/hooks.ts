import { useQuery } from '@tanstack/react-query';

import { useUserId } from '@/features/auth/AuthProvider';
import { fetchTopShops, type TopScope } from '@/features/top/api';
import { placeKey, usePlaceStore } from '@/store/place';

export function useTopShops(scope: TopScope) {
  const userId = useUserId();
  const place = usePlaceStore((s) => s.place);
  const radiusKm = usePlaceStore((s) => s.radiusKm);
  return useQuery({
    queryKey: ['top-shops', scope, placeKey(place), scope === 'nearby' ? radiusKm : 0],
    queryFn: () => fetchTopShops(scope, place, radiusKm),
    enabled: !!userId,
    staleTime: 60_000,
  });
}
