import Svg, { Path } from 'react-native-svg';

import { colors } from '@/theme/theme';

/**
 * Category icons (2026-12-06). Drawn for Bizz on the same 24 grid as `icons.tsx` (2 px stroke, round caps
 * and joins), each one a concrete object a seller would recognise: a cupcake, a nail polish bottle, a
 * hair dryer, a sneaker… rather than generic symbols (no sparkles). `categories.icon` stores the key.
 */
export const CATEGORY_ICON_PATHS = {
  cupcake: 'M6 12.5h12l-1.6 7.5H7.6z M10 12.5l.4 7.5 M14 12.5l-.4 7.5 M6 12.5a2.6 2.6 0 0 1 .6-5.1A4.6 4.6 0 0 1 12 5a4.6 4.6 0 0 1 5.4 2.4a2.6 2.6 0 0 1 .6 5.1 M12 2.6a1.2 1.2 0 1 0 0 2.4a1.2 1.2 0 1 0 0-2.4',
  pot: 'M5 11h14v5.5a3.5 3.5 0 0 1-3.5 3.5h-7A3.5 3.5 0 0 1 5 16.5z M4 11h16 M3 13h2 M19 13h2 M10.5 9h3 M9.5 3.5c-.9 1 .9 2 0 3 M14.5 3.5c-.9 1 .9 2 0 3',
  burger: 'M4 10.5a8 6 0 0 1 16 0z M9.5 7.6v.1 M12.5 6.6v.1 M14.8 8v.1 M3.5 13.5c1.4-1.2 2.6 1.2 4.2 0s2.8 1.2 4.3 0 2.8 1.2 4.3 0 2.8 1.2 4.2 0 M4.5 16.5h15v1a2.5 2.5 0 0 1-2.5 2.5H7a2.5 2.5 0 0 1-2.5-2.5z',
  cutlery: 'M6 3v5.2a2.5 2.5 0 0 0 5 0V3 M8.5 3v18 M17.5 21V3c-2.2 1.4-3.2 4.4-3.2 8.6V13h3.2',
  'nail-polish': 'M9.8 2.8h4.4l.6 5.7H9.2z M7.5 11a2.5 2.5 0 0 1 2.5-2.5h4a2.5 2.5 0 0 1 2.5 2.5v7.5a2.5 2.5 0 0 1-2.5 2.5h-4a2.5 2.5 0 0 1-2.5-2.5z M7.5 14.5h9',
  'hair-dryer': 'M8.5 5.5h6a4.5 4.5 0 0 1 0 9h-6z M8.5 7.3L4 6.3v7.4l4.5-1 M12 14.5l.8 6h2.7l-.6-6 M14.5 8.8a1.2 1.2 0 1 0 0 2.4a1.2 1.2 0 1 0 0-2.4',
  stones: 'M4 18.2a8 2.6 0 1 0 16 0a8 2.6 0 1 0-16 0 M6.5 13.2a5.5 2.3 0 1 0 11 0a5.5 2.3 0 1 0-11 0 M9 8.4a3 1.9 0 1 0 6 0a3 1.9 0 1 0-6 0',
  sneaker: 'M2.5 17.5h18.5a1 1 0 0 0 1-1v-.6a2.4 2.4 0 0 0-2-2.4l-4.5-.8-3.4-3.9a1 1 0 0 0-.8-.3H9.6L8.2 10 5.8 8.8H3.5a1 1 0 0 0-1 1z M2.5 15.4h19.4 M10.6 11.8l1.6-1.2 M12.4 13.4l1.6-1.2',
  ring: 'M12 9.5a5.8 5.8 0 1 0 0 11.6a5.8 5.8 0 1 0 0-11.6 M9.3 5.4L10.5 3h3l1.2 2.4L12 8.5z',
  yarn: 'M10.5 4.5a7.5 7.5 0 1 0 0 15a7.5 7.5 0 1 0 0-15 M3.6 9.5c3.6-1 8.4.6 10.6 4 M3.4 13.6c3.4-.8 7.4.4 9.6 4.8 M6.6 5.7c3.8.2 7.6 2.6 9.4 6.3 M16.6 16.4c1.6.7 2.9 2.1 3.6 4.1',
  plant: 'M7 14h10l-1.3 6.2H8.3z M6 14h12 M12 14V9.5 M12 11C8.8 11 6.6 9 6.6 5.6c3.4 0 5.4 2 5.4 5.4z M12 9.6c0-3.4 2.1-5.6 5.4-5.6 0 3.3-2 5.6-5.4 5.6z',
  headphones: 'M4.5 15v-3a7.5 7.5 0 0 1 15 0v3 M4.5 14h1.7a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5.5a1 1 0 0 1-1-1z M19.5 14h-1.7a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1z',
  book: 'M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5z M12 6.5v13',
  'baby-bottle': 'M10.4 5.3a1.6 1.6 0 0 1 3.2 0V7h-3.2z M8.5 7h7v2.4h-7z M9 9.4h6l1 1.6v7.5a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V11z M10.5 13.5h3 M10.5 16.5h3',
  paw: 'M12 12.5c-2.8 0-5 2.6-5 4.8 0 1.6 1.2 2.4 2.6 2.4 1 0 1.6-.5 2.4-.5s1.4.5 2.4.5c1.4 0 2.6-.8 2.6-2.4 0-2.2-2.2-4.8-5-4.8z M9 4.6a1.6 2.1 0 1 0 0 4.2a1.6 2.1 0 1 0 0-4.2 M15 4.6a1.6 2.1 0 1 0 0 4.2a1.6 2.1 0 1 0 0-4.2 M5 8.6a1.5 1.9 0 1 0 0 3.8a1.5 1.9 0 1 0 0-3.8 M19 8.6a1.5 1.9 0 1 0 0 3.8a1.5 1.9 0 1 0 0-3.8',
  spray: 'M7.5 3.5h6.5a2 2 0 0 1 2 2V7H7.5z M16 4.5h2.5 M9 7v3 M13 7v3 M7.5 10h7a2 2 0 0 1 2 2v7a1 1 0 0 1-1 1H6.5a1 1 0 0 1-1-1v-7a2 2 0 0 1 2-2z M20.5 3v.1 M21 6v.1 M20.5 9v.1',
  drill: 'M3 6.5h10.5a2.5 2.5 0 0 1 2.5 2.5v.5a2.5 2.5 0 0 1-2.5 2.5H3z M16 8h2.5v3H16 M18.5 9.5h3 M6.5 12l-1 7a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1l1-7 M3 6.5v6',
  truck: 'M2.5 6h11v10h-11z M13.5 9h4l3 3.2V16h-7 M6 15.5a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 1 0 0-3.6 M17 15.5a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 1 0 0-3.6',
  board: 'M3.5 4h17v11h-17z M12 15v2.5 M7.5 21l4.5-3.5 4.5 3.5 M7 8h6 M7 11h3.5 M15.5 9.5l1.2 1.2 2-2.4',
  camera: 'M3 8.5h4l1.6-2.5h4.8L15 8.5h6v11H3z M12 10.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7 M17.5 11h.5',
  balloons: 'M9 3a4 4.8 0 1 0 0 9.6a4 4.8 0 1 0 0-9.6 M16.2 6.5a3.2 3.8 0 1 0 0 7.6a3.2 3.8 0 1 0 0-7.6 M9 12.6c-.8 2.6.8 4.6 0 7.4 M16.2 14.1c-.6 2 .9 3.6.3 5.9',
  car: 'M3 16.5v-3.5l2-.8 2.4-4h8.4l3 4.2 2.2.6v3.5 M3 16.5h2 M10 16.5h4 M19 16.5h2 M7.5 14.8a2 2 0 1 0 0 4a2 2 0 1 0 0-4 M16.5 14.8a2 2 0 1 0 0 4a2 2 0 1 0 0-4 M8 12.2h10',
  ball: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18 M5.6 5.6c3 2.6 3 10.2 0 12.8 M18.4 5.6c-3 2.6-3 10.2 0 12.8',
  key: 'M7.5 8.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7 M11 12h10 M17.5 12v3 M20.5 12v2',
  box: 'M4 8l8-4 8 4v9l-8 4-8-4z M4 8l8 4 8-4 M12 12v9 M8 6l8 4',
} as const;
export type CategoryIconName = keyof typeof CATEGORY_ICON_PATHS;

/** Icon names stored before 2026-12-06 (Lucide names), so an old row still gets the right drawing. */
const LEGACY: Record<string, CategoryIconName> = {
  cake: 'cupcake',
  sparkles: 'nail-polish',
  scissors: 'hair-dryer',
  shirt: 'sneaker',
  palette: 'yarn',
  lamp: 'plant',
  smartphone: 'headphones',
  baby: 'baby-bottle',
  wrench: 'drill',
  'party-popper': 'balloons',
  'key-round': 'key',
  dumbbell: 'ball',
  kettlebell: 'ball',
  package: 'box',
};

export function categoryIconPath(name: string): string {
  const key = (name in CATEGORY_ICON_PATHS ? name : LEGACY[name]) as CategoryIconName | undefined;
  return CATEGORY_ICON_PATHS[key ?? 'box'];
}

export function CategoryGlyph({ name, color = colors.text, size = 22, strokeWidth = 2 }: { name: string; color?: string; size?: number; strokeWidth?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={categoryIconPath(name)} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
