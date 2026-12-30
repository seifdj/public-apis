/**
 * Design tokens. Every colour, font, radius, shadow and spacing used in the app comes from here.
 *
 * Visual identity chosen by the owner on 2026-11-29 ("épuré"): ink on white, neutral greys, one
 * orange kept for the main action of a screen, a lime highlight used in small touches (the price,
 * the shop avatar), one rounded sans-serif for everything, soft corners. The photo of the seller
 * brings the colour. It replaces the "glass sport" look (cut corner, condensed italic capitals).
 *
 * Refined on 2026-12-05 ("glow up"), same identity: extra-bold titles with tight tracking, round pill
 * buttons, softer and larger corners, layered soft shadows instead of hairlines alone, a floating
 * tab bar look, and the orange main action lit by its own glow.
 *
 * Livened up on 2026-12-19 ("plus vivant"), same identity: the places that have no photo (stat tiles,
 * icon badges, empty screens, initials) take a soft wash of colour instead of grey, the open tab sits on
 * lime, and blocks come in one after the other.
 */
export const colors = {
  /** Ink: main action colour (buttons, selected chips, active icons). */
  primary: '#111111',
  primaryPressed: '#2B2B2B',
  primarySoft: 'rgba(17, 17, 17, 0.05)',
  accent: '#FF5A1F',
  accentText: '#C43D0A', // orange used as text on white (contrast 5.5:1)
  accentSoft: 'rgba(255, 90, 31, 0.14)',
  text: '#111111',
  textSecondary: '#5F5F5F',
  textOnPrimary: '#FFFFFF',
  /** Text and icons on the accent colour (white would fail contrast). */
  textOnAccent: '#111111',
  /** Lime highlight behind a price, and the default shop colour. Ink text on it (16:1). */
  highlight: '#D7FF3E',
  /** Page background. */
  background: '#FFFFFF',
  /** Cards, fields, sheets. */
  surface: '#FFFFFF',
  /** Flat backdrop behind product photos and neutral tiles. */
  tile: '#ECECE9',
  /** Very light grey: idle chips, secondary buttons, quiet panels. */
  soft: '#F3F3F1',
  border: '#E9E9E6',
  /** Hairline that separates without drawing a line you notice. */
  hairline: 'rgba(17, 17, 17, 0.07)',
  /** Outline of a text field: 3:1 on white, so the field is found without relying on its fill. */
  fieldBorder: '#8C8C87',
  danger: '#B42318',
  dangerSoft: 'rgba(180, 35, 24, 0.10)',
  success: '#1B7F4A',
  successSoft: 'rgba(27, 127, 74, 0.12)',
  warning: '#9A6700',
  warningSoft: 'rgba(255, 190, 60, 0.28)',
  muted: '#8A8A85',
  /** The palest text that still reads: 5.1 to 1 on white, 4.6 on the soft grey (`muted` is for icons and lines, it is too pale for words). */
  mutedText: '#6E6E6A',
  mutedSoft: 'rgba(17, 17, 17, 0.05)',
  // glass
  glass: 'rgba(255, 255, 255, 0.62)',
  glassOpaque: '#FFFFFF',
  glassBorder: 'rgba(255, 255, 255, 0.90)',
  glassStroke: 'rgba(17, 17, 17, 0.06)',
  /** Translucent white for controls drawn over a photo. */
  overPhoto: 'rgba(255, 255, 255, 0.96)',
  // status badges and notices: a pale fill with a dark text of the same hue
  availableSoft: '#D5F3E4',
  availableText: '#0F5C34',
  noticeSoft: '#FFF0B8',
  noticeText: '#6B4700',
  alertSoft: '#FBDAD6',
  // white text and fills on ink (dark cards, the dark tab bar, my own messages)
  onInkStrong: 'rgba(255, 255, 255, 0.86)',
  onInkSecondary: 'rgba(255, 255, 255, 0.72)',
  onInkMuted: 'rgba(255, 255, 255, 0.5)',
  onInkFill: 'rgba(255, 255, 255, 0.14)',
  /** A control over a photo that must not hide it: a thin glass, a hairline around it. */
  onInkGlass: 'rgba(255, 255, 255, 0.2)',
  onInkLine: 'rgba(255, 255, 255, 0.10)',
  // dark veils over a photo or the screen
  scrim: 'rgba(10, 10, 10, 0.45)',
  scrimStrong: 'rgba(17, 17, 17, 0.6)',
  /** Pale veil over a photo whose article is sold or hidden. */
  veil: 'rgba(255, 255, 255, 0.45)',
  /** Light discs drawn on a coloured cover. */
  discStrong: 'rgba(255, 255, 255, 0.24)',
  discSoft: 'rgba(255, 255, 255, 0.16)',
  /** Outline of a chip or a font sample that is not selected. */
  chipBorder: '#DCDCD7',
  /** Grab handle at the top of a sheet. */
  handle: '#D6D6D1',
  /** Glow around a focused text field. */
  focusRing: 'rgba(17, 17, 17, 0.08)',
} as const;

/** Colours a seller can pick for the shop page (shops.theme). Ink text on all of them. */
export const shopThemes = {
  orange: '#FF5A1F',
  citron: '#D7FF3E',
  ciel: '#3DDCFF',
  rose: '#FF8FC7',
  menthe: '#7CF5D0',
  lilas: '#B9A6FF',
  // Bizz+ colours: all light enough for dark text on top
  corail: '#FF6B6B',
  mangue: '#FFB020',
  soleil: '#FFE14D',
  peche: '#FFB38A',
  pomme: '#9BE15D',
  emeraude: '#3DDC97',
  lagon: '#2EE6D6',
  azur: '#6EA8FF',
  lavande: '#D4C6FF',
  fuchsia: '#FF5FD2',
  sable: '#E8D5B0',
  argent: '#D9DDE3',
} as const;
export type ShopTheme = keyof typeof shopThemes;

/** Cream page of a shop (shops.style.paper = 'cream'). Ink text on it (17:1). */
export const paperCream = '#FBF5EA';
/**
 * Night page of a shop (shops.style.paper = 'night'): the only dark surface of the app besides the ink cards.
 * `text` on `paper` is 17:1, on `surface` 15:1; `success` on `paper` is 10:1.
 */
export const night = { paper: '#121214', surface: '#1F1F23', text: '#F4F4F0', success: '#5FD49A' } as const;
/** A colour washed with white: `amount` of the colour, the rest white. Used for the pale page of a shop. */
export function wash(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(255 - (255 - c) * amount);
  return `#${[mix(n >> 16), mix((n >> 8) & 255), mix(n & 255)].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}
/** The page colour of a shop, from its look: white, a pale wash of its colour, cream, or night. */
export function shopPaper(paper: 'white' | 'tint' | 'cream' | 'night', hex: string): string {
  return paper === 'night' ? night.paper : paper === 'cream' ? paperCream : paper === 'tint' ? wash(hex, 0.14) : colors.background;
}
export const shopThemeColor = (key: string | null | undefined): string => shopThemes[(key ?? 'orange') as ShopTheme] ?? shopThemes.orange;

/**
 * Soft washes: the colour of the places that have no photo. Pale versions of the shop colours, ink text and
 * icons on all of them (13:1 or more).
 */
export const washes = {
  peach: '#FFE4D8',
  sun: '#FFF1C2',
  lime: '#EEFBB8',
  mint: '#D9F7EC',
  sky: '#DDF3FF',
  lilac: '#EDE6FF',
  pink: '#FBD5EA',
} as const;
export type Wash = keyof typeof washes;

/** Backdrops for initials and tiles that come in a row: one wash after the other. */
export const tints = [washes.peach, washes.lilac, washes.mint, washes.sun, washes.sky, washes.pink] as const;
export const tintAt = (index: number): string => tints[((index % tints.length) + tints.length) % tints.length]!;

/**
 * Search home: a soft tint per category tile, by category slug (2026-12-06, maquette B). Pale versions of
 * the shop colours, ink text and icons on all of them (13:1 or more). Unknown slugs fall back to `tile`.
 */
export const categoryTints: Record<string, string> = {
  food: '#FFE4D8',
  traiteur: '#FFEBC7',
  snack: '#FFE6B3',
  restaurant: '#F3E6DA',
  hair: '#EDE6FF',
  beauty: '#FBD5EA',
  wellness: '#DDF2E6',
  fashion: '#E3E8FF',
  jewelry: '#FFF1C2',
  handmade: '#FFE0E0',
  home: '#E4F5DA',
  tech: '#DDF3FF',
  culture: '#F6E1FF',
  kids: '#FFE8CC',
  pets: '#F1E8DC',
  cleaning: '#D8F6F3',
  services: '#E9EEF5',
  moving: '#ECF2D6',
  lessons: '#E8E4FF',
  creative: '#FCE1EC',
  events: '#FFE3F6',
  vehicles: '#E6EAEE',
  sport: '#D9F7EC',
  rental: '#FFF5D6',
  other: '#ECECE9',
};
export const categoryTint = (slug: string): string => categoryTints[slug] ?? colors.tile;

/** One family for everything (Plus Jakarta Sans). The keys keep their names from the previous look so screens need no change. */
export const fonts = {
  title: 'PlusJakartaSans_600SemiBold',
  titleStrong: 'PlusJakartaSans_700Bold',
  body: 'PlusJakartaSans_400Regular',
  bodyMedium: 'PlusJakartaSans_500Medium',
  bodySemibold: 'PlusJakartaSans_600SemiBold',
  bodyBold: 'PlusJakartaSans_700Bold',
  bodyExtrabold: 'PlusJakartaSans_800ExtraBold',
  /** Big titles, prices and numbers. */
  display: 'PlusJakartaSans_800ExtraBold',
} as const;

/** Sentence case everywhere: no forced capitals, no italics. Big titles are extra-bold and tightly tracked. */
export const typography = {
  display: { fontFamily: fonts.display, fontSize: 34, lineHeight: 40, letterSpacing: -1.3 },
  h1: { fontFamily: fonts.display, fontSize: 28, lineHeight: 34, letterSpacing: -0.9 },
  h2: { fontFamily: fonts.titleStrong, fontSize: 21, lineHeight: 27, letterSpacing: -0.5 },
  h3: { fontFamily: fonts.titleStrong, fontSize: 17, lineHeight: 23, letterSpacing: -0.3 },
  bodyLg: { fontFamily: fonts.body, fontSize: 17, lineHeight: 25 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: fonts.bodySemibold, fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  /** Post and shop names. */
  title: { fontFamily: fonts.bodySemibold, fontSize: 16, lineHeight: 22, letterSpacing: -0.1 },
  /** Field labels, small counters, tab names. */
  label: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18 },
  /** Button and chip text. */
  button: { fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 20, letterSpacing: -0.1 },
  /** Figures line up (tabular digits). */
  price: { fontFamily: fonts.display, fontSize: 18, lineHeight: 24, letterSpacing: -0.4, fontVariant: ['tabular-nums' as const] },
} as const;

/**
 * The only text sizes allowed outside `typography`, each with its line height. A screen spreads one
 * (`...fontScale.s12`) instead of writing a size by hand, so the scale stays short.
 */
export const fontScale = {
  /** Initials in the smallest avatars. */
  s8: { fontSize: 8.5, lineHeight: 11 },
  /** Badges and counters on tiny chips. */
  s10: { fontSize: 10, lineHeight: 12 },
  /** Tab names, tags drawn over a photo, small hints. */
  s11: { fontSize: 11, lineHeight: 14 },
  /** Shop names and prices on cards. */
  s12: { fontSize: 12, lineHeight: 16 },
  s13: { fontSize: 13, lineHeight: 18 },
  /** Card titles, chips, small buttons. */
  s14: { fontSize: 14, lineHeight: 19 },
  s15: { fontSize: 15, lineHeight: 20 },
  s16: { fontSize: 16, lineHeight: 21 },
  s17: { fontSize: 17, lineHeight: 23 },
  s19: { fontSize: 19, lineHeight: 25 },
  /** Title and price of a publication. */
  s25: { fontSize: 25, lineHeight: 31 },
  s28: { fontSize: 28, lineHeight: 34 },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  screen: 16,
} as const;

/**
 * The vertical rhythm of a screen. What belongs together stays close (`related`), two blocks stand apart
 * (`block`), and a new subject, with its own title, stands further still (`section`). A form breathes between
 * its fields (`field`). Screens use these instead of each choosing its own gaps.
 */
export const rhythm = {
  related: spacing.md,
  block: spacing.xxl,
  section: spacing.xxxl,
  field: spacing.xxl,
} as const;

/** Soft corners. `pill` is for round avatars, dots and filter pills. */
export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 26,
  pill: 999,
} as const;

/**
 * Corner radius of a filled block, by component scale. The name comes from the previous look, where
 * these were the sizes of the clipped corner; `CutShape` now draws a plain rounded block with them.
 */
export const cut = {
  xs: 10,
  sm: 14,
  md: 18,
  lg: 22,
  xl: 28,
} as const;

/** Every photo and video of a publication is framed in the vertical story format, 9:16 (width / height). */
export const media = {
  aspect: 9 / 16,
} as const;

export const sizes = {
  touchMin: 44,
  tabBarHeight: 58,
  // the owner chose 46 from three sizes (2026-12-30): at 52 it nearly touched the top and bottom of the bar
  plusButton: 46,
  avatarSm: 32,
  avatarMd: 48,
  avatarLg: 80,
  /** Home, « À la une »: height of a card, and how much of the next one shows at the edge. */
  featuredCard: 248,
  featuredPeek: 30,
} as const;

/** Layered soft shadows (a tight one for the edge, a wide one for the lift). `boxShadow` renders on iOS, Android 9+ and web with the same look. */
export const shadows = {
  glass: { boxShadow: '0px 1px 2px rgba(17, 17, 17, 0.05), 0px 10px 28px rgba(17, 17, 17, 0.08)' },
  floating: { boxShadow: '0px 2px 6px rgba(17, 17, 17, 0.06), 0px 16px 36px rgba(17, 17, 17, 0.14)' },
  button: { boxShadow: '0px 1px 2px rgba(17, 17, 17, 0.10), 0px 6px 16px rgba(17, 17, 17, 0.14)' },
  /** White cards: a soft lift instead of a hard outline. */
  card: { boxShadow: '0px 1px 2px rgba(17, 17, 17, 0.04), 0px 6px 20px rgba(17, 17, 17, 0.06)' },
  /** The orange main action lit by its own colour. */
  glow: { boxShadow: '0px 8px 22px rgba(255, 90, 31, 0.36)' },
  /** Tab bar: the shadow goes up, over the content. */
  bar: { boxShadow: '0px -1px 0px rgba(17, 17, 17, 0.05), 0px -8px 24px rgba(17, 17, 17, 0.05)' },
} as const;

/** Gradients (expo-linear-gradient colour stops). Only the fade under a photo is still drawn. */
export const gradients = {
  aura: ['rgba(255, 255, 255, 0)', 'rgba(255, 255, 255, 0)', 'rgba(255, 255, 255, 0)'],
  ember: ['rgba(255, 255, 255, 0)', 'rgba(255, 255, 255, 0)', 'rgba(255, 255, 255, 0)'],
  ink: ['#111111', '#111111'],
  /** Fade under a photo, for text and controls drawn over it. */
  photoFade: ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.26)'],
  /** Fade at the top of a full-width photo, under the round buttons drawn over it. */
  photoTop: ['rgba(0, 0, 0, 0.30)', 'rgba(0, 0, 0, 0)'],
  /** Reel: under the tabs and the zone at the top of the photo. */
  reelTop: ['rgba(0, 0, 0, 0.62)', 'rgba(0, 0, 0, 0)'],
  /** Reel: under the shop, the title, the price and the button at the bottom of the photo. */
  reelBottom: ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.5)', 'rgba(0, 0, 0, 0.88)'],
  /** Reel: along the right edge, under the counters of the actions. */
  reelSide: ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.42)'],
  /** Under the tagline written over a cover photo. */
  coverTagline: ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.55)'],
  /** Story image: dark at the top for the logo, darker at the bottom for the text. */
  story: ['rgba(0, 0, 0, 0.5)', 'rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.55)', 'rgba(0, 0, 0, 0.92)'],
} as const;

export const blur = {
  intensity: 50,
  tint: 'light' as const,
};

/** Shared motion values, so every press and pop in the app feels the same. */
export const motion = {
  pressScale: 0.965,
  spring: { damping: 16, stiffness: 320, mass: 0.6 },
  pop: { damping: 9, stiffness: 380, mass: 0.5 },
  /** Sections of a screen coming in one after the other. */
  appear: { duration: 420, stagger: 60, distance: 16 },
} as const;

export const theme = { colors, tints, washes, categoryTints, fonts, typography, fontScale, spacing, rhythm, radius, cut, sizes, shadows, gradients, blur, motion } as const;
export type Theme = typeof theme;
