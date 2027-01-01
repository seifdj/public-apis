import { BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque/800ExtraBold';
import { DMSerifDisplay_400Regular } from '@expo-google-fonts/dm-serif-display/400Regular';
import { Pacifico_400Regular } from '@expo-google-fonts/pacifico/400Regular';
import { SpaceMono_700Bold } from '@expo-google-fonts/space-mono/700Bold';
import * as Font from 'expo-font';
import { useEffect, useReducer } from 'react';

import type { NameFont } from '@/lib/shopStyle';

/** The fonts a Bizz+ shop can give to its name. Loaded only when a page uses one. */
const SOURCES: Record<Exclude<NameFont, 'default'>, { family: string; source: number; size: number }> = {
  poster: { family: 'BricolageGrotesque_800ExtraBold', source: BricolageGrotesque_800ExtraBold, size: 1.05 },
  chic: { family: 'DMSerifDisplay_400Regular', source: DMSerifDisplay_400Regular, size: 1.15 },
  script: { family: 'Pacifico_400Regular', source: Pacifico_400Regular, size: 1 },
  retro: { family: 'SpaceMono_700Bold', source: SpaceMono_700Bold, size: 0.95 },
};

function load(fonts: NameFont[], done: () => void) {
  const missing = fonts.flatMap((f) => (f === 'default' ? [] : [SOURCES[f]])).filter((e) => !Font.isLoaded(e.family));
  if (missing.length === 0) return;
  Font.loadAsync(Object.fromEntries(missing.map((e) => [e.family, e.source])))
    .then(done)
    .catch(() => {});
}

/** Font family and size factor for a shop name; the app font while loading or for 'default'. */
export function useNameFont(font: NameFont): { fontFamily?: string; scale: number } {
  const [, refresh] = useReducer((x: number) => x + 1, 0);
  useEffect(() => load([font], refresh), [font]);
  if (font === 'default' || !Font.isLoaded(SOURCES[font].family)) return { scale: 1 };
  return { fontFamily: SOURCES[font].family, scale: SOURCES[font].size };
}

/** Loads the four fonts at once (the studio shows each choice in its own font). */
export function useAllNameFonts(): (font: NameFont) => string | undefined {
  const [, refresh] = useReducer((x: number) => x + 1, 0);
  useEffect(() => load(['poster', 'chic', 'script', 'retro'], refresh), []);
  return (font) => (font !== 'default' && Font.isLoaded(SOURCES[font].family) ? SOURCES[font].family : undefined);
}
