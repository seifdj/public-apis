/**
 * Design tokens. Every colour, font, radius, shadow and spacing used in the app comes from here.
 *
 * Visual identity chosen by the owner on 2026-11-28 ("glass sport"): black ink on off-white, one
 * vivid orange accent, condensed italic uppercase titles, frosted glass for floating bars, and
 * "the cut": one clipped corner (top right) on solid surfaces, like a price tag.
 * It replaces the navy/orange Liquid Glass look of SPEC.md §6.
 */
export const colors = {
  /** Ink: main action colour (buttons, selected chips, active icons). */
  primary: '#0A0A0A',
  primaryPressed: '#2A2A2A',
  primarySoft: 'rgba(10, 10, 10, 0.06)',
  accent: '#FF5A1F',
  accentText: '#C43D0A', // orange used as text on white (contrast 5.5:1)
  accentSoft: 'rgba(255, 90, 31, 0.14)',
  text: '#0A0A0A',
  textSecondary: '#5C5C5C',
  textOnPrimary: '#FFFFFF',
  /** Text and icons on the accent colour (white would fail contrast). */
  textOnAccent: '#0A0A0A',
  /** Page background (off-white). */
  background: '#F4F4F2',
  /** Cards, fields, sheets. */
  surface: '#FFFFFF',
  /** Flat backdrop behind product photos and neutral tiles. */
  tile: '#E9E9E6',
  border: 'rgba(10, 10, 10, 0.10)',
  danger: '#B42318',
  dangerSoft: 'rgba(180, 35, 24, 0.10)',
  success: '#1B7F4A',
  successSoft: 'rgba(27, 127, 74, 0.12)',
  warning: '#9A6700',
  warningSoft: 'rgba(255, 190, 60, 0.28)',
  muted: '#8A8A85',
  mutedSoft: 'rgba(10, 10, 10, 0.05)',
  // glass
  glass: 'rgba(255, 255, 255, 0.62)',
  glassOpaque: 'rgba(255, 255, 255, 0.94)',
  glassBorder: 'rgba(255, 255, 255, 0.90)',
  glassStroke: 'rgba(10, 10, 10, 0.06)',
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
} as const;
export type ShopTheme = keyof typeof shopThemes;
export const shopThemeColor = (key: string | null | undefined): string => shopThemes[(key ?? 'orange') as ShopTheme] ?? shopThemes.orange;

/** Soft tints that bring colour to category tiles and empty photo backdrops. Ink text on all of them. */
export const tints = ['#FFE1D2', '#E4F5BF', '#D3EEFF', '#E8DEFF', '#FFF0B8', '#D5F3E4'] as const;
export const tintAt = (index: number): string => tints[((index % tints.length) + tints.length) % tints.length]!;

export const fonts = {
  title: 'BarlowCondensed_700Bold',
  titleStrong: 'BarlowCondensed_800ExtraBold_Italic',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemibold: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
  bodyExtrabold: 'Inter_800ExtraBold',
} as const;

export const typography = {
  display: { fontFamily: fonts.titleStrong, fontSize: 42, lineHeight: 40, letterSpacing: -0.5, textTransform: 'uppercase' },
  h1: { fontFamily: fonts.titleStrong, fontSize: 30, lineHeight: 30, textTransform: 'uppercase' },
  h2: { fontFamily: fonts.titleStrong, fontSize: 23, lineHeight: 25, textTransform: 'uppercase' },
  h3: { fontFamily: fonts.titleStrong, fontSize: 19, lineHeight: 22, textTransform: 'uppercase' },
  bodyLg: { fontFamily: fonts.body, fontSize: 17, lineHeight: 24 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: fonts.bodySemibold, fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18 },
  /** Post and shop names: sentence case, so user text stays calm next to the uppercase titles. */
  title: { fontFamily: fonts.bodySemibold, fontSize: 16, lineHeight: 21 },
  label: { fontFamily: fonts.bodyBold, fontSize: 10.5, lineHeight: 14, letterSpacing: 0.6, textTransform: 'uppercase' },
  /** Button and chip text. */
  button: { fontFamily: fonts.bodyBold, fontSize: 12, lineHeight: 16, letterSpacing: 0.6, textTransform: 'uppercase' },
  price: { fontFamily: fonts.titleStrong, fontSize: 21, lineHeight: 23 },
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

/** Small radii: the three uncut corners stay slightly soft. `pill` is kept for round avatars and dots. */
export const radius = {
  sm: 4,
  md: 8,
  lg: 12,
  xl: 18,
  pill: 999,
} as const;

/** Size of the clipped corner, by component scale. */
export const cut = {
  xs: 6,
  sm: 8,
  md: 11,
  lg: 15,
  xl: 22,
} as const;

export const sizes = {
  touchMin: 44,
  tabBarHeight: 56,
  plusButton: 54,
  avatarSm: 32,
  avatarMd: 48,
  avatarLg: 80,
} as const;

/** Neutral soft shadows. `boxShadow` renders on iOS, Android 9+ and web with the same look. */
export const shadows = {
  glass: { boxShadow: '0px 8px 22px rgba(10, 10, 10, 0.08)' },
  floating: { boxShadow: '0px 12px 30px rgba(10, 10, 10, 0.16)' },
  button: { boxShadow: '0px 6px 14px rgba(10, 10, 10, 0.18)' },
  /** Barely there: lifts a white card off the page. */
  card: { boxShadow: '0px 1px 2px rgba(10, 10, 10, 0.04), 0px 8px 20px rgba(10, 10, 10, 0.05)' },
  /** Orange halo under the main action of a screen. */
  glow: { boxShadow: '0px 12px 22px -6px rgba(255, 90, 31, 0.55)' },
} as const;

/** Gradients (expo-linear-gradient colour stops). */
export const gradients = {
  /** Warm light falling from the top of a page. */
  aura: ['rgba(255, 90, 31, 0.13)', 'rgba(255, 90, 31, 0.04)', 'rgba(255, 90, 31, 0)'],
  /** Orange light in the corner of an ink block. */
  ember: ['rgba(255, 90, 31, 0.62)', 'rgba(255, 90, 31, 0.20)', 'rgba(255, 90, 31, 0)'],
  /** Ink block with a little depth. */
  ink: ['#262626', '#0A0A0A'],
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
