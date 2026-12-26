import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { pushRecent, type RecentSearch, sameSearch } from '@/store/searchHistoryList';

export type { RecentSearch } from '@/store/searchHistoryList';

interface SearchHistoryState {
  recent: RecentSearch[];
  add: (entry: RecentSearch) => void;
  remove: (entry: RecentSearch) => void;
  clear: () => void;
}

/** Recent searches, kept on the phone only (never sent to the server). */
export const useSearchHistory = create<SearchHistoryState>()(
  persist(
    (set) => ({
      recent: [],
      add: (entry) => set((s) => ({ recent: pushRecent(s.recent, entry) })),
      remove: (entry) => set((s) => ({ recent: s.recent.filter((r) => !sameSearch(r, entry)) })),
      clear: () => set({ recent: [] }),
    }),
    { name: 'bizz-search-history', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
