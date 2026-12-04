import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  addKeyword,
  endPlus,
  fetchAdminCategories,
  fetchAdminOverview,
  fetchKeywords,
  fetchSettings,
  fetchTeam,
  findUsers,
  grantPlus,
  lookupPlus,
  removeKeyword,
  removeModerator,
  saveCategory,
  setModerator,
  type Severity,
  updateSetting,
  type Zone,
} from '@/features/admin/api';
import { useUserId } from '@/features/auth/AuthProvider';
import { queryKeys } from '@/lib/queryClient';

export function useAdminOverview() {
  const userId = useUserId();
  return useQuery({ queryKey: ['admin', 'overview'], queryFn: fetchAdminOverview, enabled: !!userId, staleTime: 30_000 });
}

export function useTeam() {
  const userId = useUserId();
  return useQuery({ queryKey: ['admin', 'team'], queryFn: fetchTeam, enabled: !!userId, staleTime: 30_000 });
}

export function useFoundUsers(query: string) {
  const term = query.trim();
  return useQuery({ queryKey: ['admin', 'users', term], queryFn: () => findUsers(term), enabled: term.length >= 2, staleTime: 30_000 });
}

export function usePlusLookup(query: string) {
  const term = query.trim();
  return useQuery({ queryKey: ['admin', 'plus', term], queryFn: () => lookupPlus(term), enabled: term.length >= 2 });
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
    // shop pages show the Bizz+ look as soon as it changes
    grantPlus: useMutation({ mutationFn: (v: { userId: string; days: number }) => grantPlus(v.userId, v.days), onSuccess: () => Promise.all([refresh(), client.invalidateQueries({ queryKey: ['shop'] })]) }),
    endPlus: useMutation({ mutationFn: (userId: string) => endPlus(userId), onSuccess: () => Promise.all([refresh(), client.invalidateQueries({ queryKey: ['shop'] })]) }),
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
