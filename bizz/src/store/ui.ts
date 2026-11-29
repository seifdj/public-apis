import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type GlassMode = 'blur' | 'opaque';
/** How the home lists publications: two columns of tiles, or one publication after the other. */
export type HomeView = 'grid' | 'feed';

interface UiState {
  /** Rendering of glass cards. Android can switch to opaque if blur is too costly. */
  glassMode: GlassMode;
  setGlassMode: (mode: GlassMode) => void;
  /** Kept between launches: the home opens the way it was left. */
  homeView: HomeView;
  setHomeView: (view: HomeView) => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      // Blur everywhere by default; the gallery switch lets you compare on Android.
      glassMode: 'blur',
      setGlassMode: (glassMode) => set({ glassMode }),
      homeView: 'grid',
      setHomeView: (homeView) => set({ homeView }),
    }),
    { name: 'bizz-ui', storage: createJSONStorage(() => AsyncStorage), partialize: (s) => ({ homeView: s.homeView }) },
  ),
);
