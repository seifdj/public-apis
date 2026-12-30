import { create } from 'zustand';

interface ReelSoundState {
  /** The videos of the home play with their sound. Off at each launch: a video never starts loud by itself. */
  on: boolean;
  toggle: () => void;
}

/** One choice for the whole home: once the sound is on, the next videos keep it, as people expect of reels. */
export const useReelSound = create<ReelSoundState>()((set) => ({
  on: false,
  toggle: () => set((s) => ({ on: !s.on })),
}));
