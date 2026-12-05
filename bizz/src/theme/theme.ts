/**
 * Design tokens. Every colour, font, radius, shadow and spacing used in the app comes from here.
 *
 * Visual identity chosen by the owner on 2026-11-29 ("épuré"): ink on white, neutral greys, one
 * orange kept for the main action of a screen, a lime highlight used in small touches (the price,
 * the shop avatar), one rounded sans-serif for everything, soft corners. The photo of the seller
 * brings the colour. It replaces the "glass sport" look (cut corner, condensed italic capitals).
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
  /** Outline of a text field: 3:1 on white, so the field is found without relying on its fill. */
  fieldBorder: '#8C8C87',
  danger: '#B42318',
  dangerSoft: 'rgba(180, 35, 24, 0.10)',
  success: '#1B7F4A',
  successSoft: 'rgba(27, 127, 74, 0.12)',
  warning: '#9A6700',
  warningSoft: 'rgba(255, 190, 60, 0.28)',
  muted: '#8A8A85',
  mutedSoft: 'rgba(17, 17, 17, 0.05)',
  // glass
  glass: 'rgba(255, 255, 255, 0.62)',
  glassOpaque: '#FFFFFF',
  glassBorder: 'rgba(255, 255, 255, 0.90)',
  glassStroke: 'rgba(17, 17, 17, 0.06)',
  /** Translucent white for controls drawn over a photo. */
  overPhoto: 'rgba(255, 255, 255, 0.96)',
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
export const shopThemeColor = (key: string | null | undefined): string => shopThemes[(key ?? 'orange') as ShopTheme] ?? shopThemes.orange;

/** Neutral backdrops for empty photos, initials and category tiles. The pastel tints of the previous look are gone: colour comes from photos. */
export const tints = ['#ECECE9', '#E4E4E0', '#F3F3F1', '#ECECE9', '#E4E4E0', '#F3F3F1'] as const;
export const tintAt = (index: number): string => tints[((index % tints.length) + tints.length) % tints.length]!;

/** One family for everything (Plus Jakarta Sans). The keys keep their names from the previous look so screens need no change. */
export const fonts = {
  title: 'PlusJakartaSans_600SemiBold',
  titleStrong: 'PlusJakartaSans_700Bold',
  body: 'PlusJakartaSans_400Regular',
  bodyMedium: 'PlusJakartaSans_500Medium',
  bodySemibold: 'PlusJakartaSans_600SemiBold',
  bodyBold: 'PlusJakartaSans_700Bold',
  bodyExtrabold: 'PlusJakartaSans_700Bold',
} as const;

/** Sentence case everywhere: no forced capitals, no italics. */
export const typography = {
  display: { fontFamily: fonts.title, fontSize: 32, lineHeight: 38, letterSpacing: -0.9 },
  h1: { fontFamily: fonts.title, fontSize: 26, lineHeight: 32, letterSpacing: -0.6 },
  h2: { fontFamily: fonts.titleStrong, fontSize: 20, lineHeight: 26, letterSpacing: -0.4 },
  h3: { fontFamily: fonts.title, fontSize: 17, lineHeight: 23, letterSpacing: -0.2 },
  bodyLg: { fontFamily: fonts.body, fontSize: 17, lineHeight: 25 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: fonts.bodySemibold, fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  /** Post and shop names. */
  title: { fontFamily: fonts.bodySemibold, fontSize: 16, lineHeight: 22 },
  /** Field labels, small counters, tab names. */
  label: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18 },
  /** Button and chip text. */
  button: { fontFamily: fonts.bodySemibold, fontSize: 15, lineHeight: 20 },
  price: { fontFamily: fonts.titleStrong, fontSize: 18, lineHeight: 24, letterSpacing: -0.3 },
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

/** Soft corners. `pill` is for round avatars, dots and filter pills. */
export const radius = {
  sm: 8,
  md: 12,
  lg: 14,
  xl: 20,
  pill: 999,
} as const;

/**
 * Corner radius of a filled block, by component scale. The name comes from the previous look, where
 * these were the sizes of the clipped corner; `CutShape` now draws a plain rounded block with them.
 */
export const cut = {
  xs: 8,
  sm: 12,
  md: 14,
  lg: 18,
  xl: 22,
} as const;

/** Every photo and video of a publication is framed in the vertical story format, 9:16 (width / height). */
export const media = {
  aspect: 9 / 16,
} as const;

export const sizes = {
  touchMin: 44,
  tabBarHeight: 58,
  plusButton: 54,
  avatarSm: 32,
  avatarMd: 48,
  avatarLg: 80,
} as const;

/** Neutral soft shadows. `boxShadow` renders on iOS, Android 9+ and web with the same look. */
export const shadows = {
  glass: { boxShadow: '0px 8px 22px rgba(17, 17, 17, 0.08)' },
  floating: { boxShadow: '0px 6px 20px rgba(17, 17, 17, 0.12)' },
  button: { boxShadow: '0px 6px 14px rgba(17, 17, 17, 0.14)' },
  /** Cards are flat with a hairline now; kept so callers need no change. */
  card: {},
  /** The orange halo of the previous look is gone; kept so callers need no change. */
  glow: {},
} as const;

/** Gradients (expo-linear-gradient colour stops). Only the fade under a photo is still drawn. */
export const gradients = {
  aura: ['rgba(255, 255, 255, 0)', 'rgba(255, 255, 255, 0)', 'rgba(255, 255, 255, 0)'],
  ember: ['rgba(255, 255, 255, 0)', 'rgba(255, 255, 255, 0)', 'rgba(255, 255, 255, 0)'],
  ink: ['#111111', '#111111'],
  /** Fade under a photo, for text and controls drawn over it. */
  photoFade: ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.26)'],
} as const;

export const blur = {
  intensity: 50,
  tint: 'light' as const,
};

/** Shared motion values, so every press and pop in the app feels the same. */
export const motion = {
  pressScale: 0.96,
  spring: { damping: 16, stiffness: 320, mass: 0.6 },
  pop: { damping: 9, stiffness: 380, mass: 0.5 },
  /** Sections of a screen coming in one after the other. */
  appear: { duration: 420, stagger: 60, distance: 16 },
} as const;

export const theme = { colors, tints, fonts, typography, spacing, radius, cut, sizes, shadows, gradients, blur, motion } as const;
export type Theme = typeof theme;
