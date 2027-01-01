import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type GlassMode = 'blur' | 'opaque';
/** How search results are shown: two columns of photos, or one row per result with its details. */
export type SearchView = 'grid' | 'list';

interface UiState {
  /** Rendering of glass cards. Android can switch to opaque if blur is too costly. */
  glassMode: GlassMode;
  setGlassMode: (mode: GlassMode) => void;
  /** Kept between launches: the home shows the publications of everywhere instead of those of my zone. */
  feedEverywhere: boolean;
  setFeedEverywhere: (everywhere: boolean) => void;
  searchView: SearchView;
  setSearchView: (view: SearchView) => void;
  /** Shops whose "rate this exchange" card I closed in a conversation: it does not come back. */
  reviewPromptsDismissed: string[];
  dismissReviewPrompt: (shopId: string) => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      // Blur everywhere by default; the gallery switch lets you compare on Android.
      glassMode: 'blur',
      setGlassMode: (glassMode) => set({ glassMode }),
      feedEverywhere: false,
      setFeedEverywhere: (feedEverywhere) => set({ feedEverywhere }),
      searchView: 'grid',
      setSearchView: (searchView) => set({ searchView }),
      reviewPromptsDismissed: [],
      dismissReviewPrompt: (shopId) => set((s) => ({ reviewPromptsDismissed: [...s.reviewPromptsDismissed.filter((id) => id !== shopId), shopId].slice(-200) })),
    }),
    { name: 'bizz-ui', storage: createJSONStorage(() => AsyncStorage), partialize: (s) => ({ feedEverywhere: s.feedEverywhere, searchView: s.searchView, reviewPromptsDismissed: s.reviewPromptsDismissed }) },
  ),
);
