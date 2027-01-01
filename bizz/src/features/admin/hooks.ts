import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  addKeyword,
  addNote,
  announce,
  type AnnounceInput,
  type Audience,
  audienceCount,
  endBanner,
  endPlus,
  endSponsorship,
  fetchAdminCategories,
  fetchAdminOverview,
  fetchAnnouncements,
  fetchKeywords,
  fetchSearchStats,
  fetchSettings,
  fetchShopSponsorship,
  fetchTeam,
  fetchUserCounts,
  fetchUserDetail,
  fetchUsers,
  findUsers,
  giveCredits,
  grantPlus,
  grantSponsorship,
  messageUser,
  type OpenTarget,
  removeKeyword,
  removeModerator,
  sanction,
  saveCategory,
  setModerator,
  type Severity,
  unsuspend,
  updateSetting,
  type UserFilter,
  type Zone,
} from '@/features/admin/api';
import { useUserId } from '@/features/auth/AuthProvider';
import { queryKeys } from '@/lib/queryClient';

export function useAdminOverview() {
  const userId = useUserId();
  return useQuery({ queryKey: ['admin', 'overview'], queryFn: fetchAdminOverview, enabled: !!userId, staleTime: 30_000 });
}

export function useSearchStats() {
  const userId = useUserId();
  return useQuery({ queryKey: ['admin', 'search-stats'], queryFn: () => fetchSearchStats(), enabled: !!userId, staleTime: 60_000 });
}

export function useTeam() {
  const userId = useUserId();
  return useQuery({ queryKey: ['admin', 'team'], queryFn: fetchTeam, enabled: !!userId, staleTime: 30_000 });
}

export function useFoundUsers(query: string) {
  const term = query.trim();
  return useQuery({ queryKey: ['admin', 'users', term], queryFn: () => findUsers(term), enabled: term.length >= 2, staleTime: 30_000 });
}

export function useSettings() {
  const userId = useUserId();
  return useQuery({ queryKey: ['admin', 'settings'], queryFn: fetchSettings, enabled: !!userId, staleTime: 30_000 });
}

export function useAdminCategories() {
  const userId = useUserId();
  return useQuery({ queryKey: ['admin', 'categories'], queryFn: fetchAdminCategories, enabled: !!userId, staleTime: 30_000 });
}

export function useKeywords() {
  const userId = useUserId();
  return useQuery({ queryKey: ['admin', 'keywords'], queryFn: fetchKeywords, enabled: !!userId, staleTime: 30_000 });
}

/** Every admin write refreshes the admin screens; some also change what the rest of the app shows. */
export function useAdminActions() {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: ['admin'] });
  return {
    setModerator: useMutation({ mutationFn: (v: { userId: string; zone: Zone }) => setModerator(v.userId, v.zone), onSuccess: refresh }),
    removeModerator: useMutation({ mutationFn: (userId: string) => removeModerator(userId), onSuccess: refresh }),
    updateSetting: useMutation({
      mutationFn: (v: { key: string; value: number | boolean | string }) => updateSetting(v.key, v.value),
      // quotas and the showcase size are shown on the publish screen
      onSuccess: () => Promise.all([refresh(), client.invalidateQueries({ queryKey: ['allowance'] }), client.invalidateQueries({ queryKey: ['showcase-allowance'] })]),
    }),
    saveCategory: useMutation({
      mutationFn: (v: { id: number | null; label: string; isActive: boolean }) => saveCategory(v),
      onSuccess: () => Promise.all([refresh(), client.invalidateQueries({ queryKey: queryKeys.categories })]),
    }),
    addKeyword: useMutation({ mutationFn: (v: { term: string; severity: Severity }) => addKeyword(v.term, v.severity), onSuccess: refresh }),
    removeKeyword: useMutation({ mutationFn: (id: number) => removeKeyword(id), onSuccess: refresh }),
  };
}

const PAGE = 30;

/** Accounts, 30 at a time. */
export function useAdminUsers(query: string, filter: UserFilter) {
  const term = query.trim();
  return useInfiniteQuery({
    queryKey: ['admin', 'users-list', term, filter],
    queryFn: ({ pageParam }) => fetchUsers(term, filter, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === PAGE ? pages.length * PAGE : undefined),
  });
}

export function useUserCounts() {
  return useQuery({ queryKey: ['admin', 'user-counts'], queryFn: fetchUserCounts, staleTime: 30_000 });
}

export function useUserDetail(userId: string | undefined) {
  return useQuery({ queryKey: ['admin', 'user', userId], queryFn: () => fetchUserDetail(userId!), enabled: !!userId });
}

export function useShopSponsorship(userId: string | undefined) {
  // its figures move while the spot runs: read again each time the page opens
  return useQuery({ queryKey: ['admin', 'sponsorship', userId], queryFn: () => fetchShopSponsorship(userId!), enabled: !!userId, refetchOnMount: 'always' });
}

/** Everything an admin does to one account; the account page and the lists refresh after each. */
export function useAccountActions(userId: string) {
  const client = useQueryClient();
  const refresh = () => Promise.all([client.invalidateQueries({ queryKey: ['admin'] }), client.invalidateQueries({ queryKey: ['shop'] }), client.invalidateQueries({ queryKey: ['sponsored-shop'] })]);
  return {
    grantPlus: useMutation({ mutationFn: (days: number) => grantPlus(userId, days), onSuccess: refresh }),
    endPlus: useMutation({ mutationFn: () => endPlus(userId), onSuccess: refresh }),
    grantSponsorship: useMutation({ mutationFn: (days: number) => grantSponsorship(userId, days), onSuccess: refresh }),
    endSponsorship: useMutation({ mutationFn: () => endSponsorship(userId), onSuccess: refresh }),
    giveCredits: useMutation({ mutationFn: (amount: number) => giveCredits(userId, amount), onSuccess: refresh }),
    message: useMutation({ mutationFn: (v: { title: string; body: string; open: OpenTarget | null }) => messageUser(userId, v.title, v.body, v.open), onSuccess: refresh }),
    sanction: useMutation({ mutationFn: (v: { action: 'warn' | 'suspend'; reason: string; days?: number }) => sanction(userId, v.action, v.reason, v.days), onSuccess: refresh }),
    unsuspend: useMutation({ mutationFn: (reason: string) => unsuspend(userId, reason), onSuccess: refresh }),
    addNote: useMutation({ mutationFn: (text: string) => addNote(userId, text), onSuccess: refresh }),
  };
}

export function useAudienceCount(audience: Audience, zone: string | null, enabled: boolean) {
  return useQuery({ queryKey: ['admin', 'audience', audience, zone], queryFn: () => audienceCount(audience, zone), enabled, staleTime: 30_000 });
}

export function useAnnouncements() {
  return useQuery({ queryKey: ['admin', 'announcements'], queryFn: fetchAnnouncements });
}

export function useAnnounceActions() {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: ['admin', 'announcements'] });
  return {
    send: useMutation({ mutationFn: (v: AnnounceInput) => announce(v), onSuccess: refresh }),
    endBanner: useMutation({ mutationFn: (id: string) => endBanner(id), onSuccess: refresh }),
  };
}
