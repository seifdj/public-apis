/**
 * Look of a shop page. Free shops get about half of the options; Bizz+ shops get all of them.
 * The server checks and stores the look whole (`public.save_shop_style`, migrations 0033 and 0066): a shop
 * without Bizz+ may keep Bizz+ options, its page simply shows the free version (« boutique standard ») until
 * Bizz+ runs. Nothing is deleted when a subscription stops.
 */

export const FREE_COLORS = ['orange', 'citron', 'ciel', 'rose', 'menthe', 'lilas'] as const;
export const PLUS_COLORS = ['corail', 'mangue', 'soleil', 'peche', 'pomme', 'emeraude', 'lagon', 'azur', 'lavande', 'fuchsia', 'sable', 'argent'] as const;
export const COLORS = [...FREE_COLORS, ...PLUS_COLORS] as const;
export type ShopColor = (typeof COLORS)[number];

export const BACKDROPS = ['plain', 'tint', 'dots', 'stripes', 'waves', 'confetti', 'grid'] as const;
export const FREE_BACKDROPS: readonly Backdrop[] = ['plain', 'tint'];
export type Backdrop = (typeof BACKDROPS)[number];

export const FRAMES = ['circle', 'squircle', 'cut', 'arch', 'flower', 'sticker'] as const;
export const FREE_FRAMES: readonly Frame[] = ['circle'];
export type Frame = (typeof FRAMES)[number];

export const NAME_FONTS = ['default', 'poster', 'chic', 'script', 'retro'] as const;
export const FREE_FONTS: readonly NameFont[] = ['default'];
export type NameFont = (typeof NAME_FONTS)[number];

/** How the top of the page is laid out: the picture on the left, everything in the middle, or a larger cover. */
export const HEADERS = ['classic', 'centered', 'tall'] as const;
export const FREE_HEADERS: readonly Header[] = ['classic'];
export type Header = (typeof HEADERS)[number];

/** Colour of the page itself: white, a pale wash of the shop colour, cream, or night (a dark page with light text). */
export const PAPERS = ['white', 'tint', 'cream', 'night'] as const;
export const FREE_PAPERS: readonly Paper[] = ['white'];
export type Paper = (typeof PAPERS)[number];

/** Shape of the articles in the grid and in « À la une ». */
export const CARD_SHAPES = ['rounded', 'square', 'polaroid', 'relief'] as const;
export const FREE_CARD_SHAPES: readonly CardShape[] = ['rounded', 'square'];
export type CardShape = (typeof CARD_SHAPES)[number];

export const SHOP_TAGS = ['handmade', 'local', 'made_in_france', 'custom', 'second_hand', 'vintage', 'organic', 'eco', 'fast_delivery', 'new_weekly', 'gift_ideas', 'small_batch'] as const;
export type ShopTag = (typeof SHOP_TAGS)[number];

export const LIMITS = { free: { pinned: 1, tags: 1 }, plus: { pinned: 3, tags: 3 } } as const;
export const BANNER_MAX = 80;

export interface ShopStyle {
  /** Second colour: gradients on the cover, the avatar ring and the tabs (Bizz+). */
  color2: ShopColor | null;
  backdrop: Backdrop;
  frame: Frame;
  font: NameFont;
  /** Photo grid: 2 big cards with the title and the price (default), or 3 columns. Free either way. */
  grid: 2 | 3;
  /** Articles shown in "À la une" above the tabs. */
  pinned: string[];
  tags: ShopTag[];
  /** Scrolling announcement at the top of the page (Bizz+). */
  banner: string | null;
  /** Slow zoom on the cover photo (Bizz+). */
  coverZoom: boolean;
  header: Header;
  paper: Paper;
  cards: CardShape;
  /** One review of the shop shown at the top of the page (Bizz+). */
  review: string | null;
}

export const DEFAULT_STYLE: ShopStyle = {
  color2: null,
  backdrop: 'plain',
  frame: 'circle',
  font: 'default',
  grid: 2,
  pinned: [],
  tags: [],
  banner: null,
  coverZoom: false,
  header: 'classic',
  paper: 'white',
  cards: 'rounded',
  review: null,
};

const isIn = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Reads what the server stored; anything unknown falls back to the default. */
export function parseStyle(raw: unknown): ShopStyle {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const pinned = Array.isArray(o.pinned) ? [...new Set(o.pinned.filter((x): x is string => typeof x === 'string' && UUID.test(x)))].slice(0, LIMITS.plus.pinned) : [];
  const tags = Array.isArray(o.tags) ? SHOP_TAGS.filter((t) => (o.tags as unknown[]).includes(t)).slice(0, LIMITS.plus.tags) : [];
  const banner = typeof o.banner === 'string' ? o.banner.replace(/\s+/g, ' ').trim().slice(0, BANNER_MAX) : '';
  return {
    color2: isIn(COLORS, o.color2) ? o.color2 : null,
    backdrop: isIn(BACKDROPS, o.backdrop) ? o.backdrop : 'plain',
    frame: isIn(FRAMES, o.frame) ? o.frame : 'circle',
    font: isIn(NAME_FONTS, o.font) ? o.font : 'default',
    grid: o.grid === 3 ? 3 : 2,
    pinned,
    tags,
    banner: banner || null,
    coverZoom: o.cover_zoom === true,
    header: isIn(HEADERS, o.header) ? o.header : 'classic',
    paper: isIn(PAPERS, o.paper) ? o.paper : 'white',
    cards: isIn(CARD_SHAPES, o.cards) ? o.cards : 'rounded',
    review: typeof o.review === 'string' && UUID.test(o.review) ? o.review : null,
  };
}

/** What the server stores (snake_case keys). */
export function toStyleJson(s: ShopStyle): Record<string, unknown> {
  return {
    color2: s.color2,
    backdrop: s.backdrop,
    frame: s.frame,
    font: s.font,
    grid: s.grid,
    pinned: s.pinned,
    tags: s.tags,
    banner: s.banner,
    cover_zoom: s.coverZoom,
    header: s.header,
    paper: s.paper,
    cards: s.cards,
    review: s.review,
  };
}

export type PlusFeature = 'color' | 'color2' | 'backdrop' | 'frame' | 'font' | 'header' | 'paper' | 'cards' | 'pinned' | 'tags' | 'banner' | 'coverZoom' | 'review';

/** The Bizz+ options a look uses, in display order. Empty: everything is free. */
export function plusFeatures(color: string, s: ShopStyle): PlusFeature[] {
  const used: PlusFeature[] = [];
  if (!isIn(FREE_COLORS, color)) used.push('color');
  if (s.color2) used.push('color2');
  if (!FREE_BACKDROPS.includes(s.backdrop)) used.push('backdrop');
  if (!FREE_FRAMES.includes(s.frame)) used.push('frame');
  if (!FREE_FONTS.includes(s.font)) used.push('font');
  if (!FREE_HEADERS.includes(s.header)) used.push('header');
  if (!FREE_PAPERS.includes(s.paper)) used.push('paper');
  if (!FREE_CARD_SHAPES.includes(s.cards)) used.push('cards');
  if (s.pinned.length > LIMITS.free.pinned) used.push('pinned');
  if (s.tags.length > LIMITS.free.tags) used.push('tags');
  if (s.banner) used.push('banner');
  if (s.coverZoom) used.push('coverZoom');
  if (s.review) used.push('review');
  return used;
}

/** The same look with only the free options: the « boutique standard », what a page shows without Bizz+. */
export function freeVersion(color: string, s: ShopStyle): { color: ShopColor; style: ShopStyle } {
  return {
    color: isIn(FREE_COLORS, color) ? color : 'orange',
    style: {
      color2: null,
      backdrop: FREE_BACKDROPS.includes(s.backdrop) ? s.backdrop : 'tint',
      frame: 'circle',
      font: 'default',
      grid: s.grid,
      pinned: s.pinned.slice(0, LIMITS.free.pinned),
      tags: s.tags.slice(0, LIMITS.free.tags),
      banner: null,
      coverZoom: false,
      header: 'classic',
      paper: 'white',
      cards: FREE_CARD_SHAPES.includes(s.cards) ? s.cards : 'rounded',
      review: null,
    },
  };
}

/**
 * Ambiences: a whole look in one tap, that the seller can then retouch. An ambience only dresses the page
 * (colours, background, picture, name, cards); it never touches what the seller wrote or chose to show
 * (articles à la une, labels, banner, review, grid).
 */
export type AmbienceLook = Pick<ShopStyle, 'color2' | 'backdrop' | 'frame' | 'font' | 'header' | 'paper' | 'cards'> & { color: ShopColor };
export const AMBIENCES = {
  clair: { color: 'citron', color2: null, backdrop: 'plain', frame: 'circle', font: 'default', header: 'classic', paper: 'white', cards: 'rounded' },
  pastel: { color: 'lilas', color2: null, backdrop: 'tint', frame: 'circle', font: 'default', header: 'classic', paper: 'white', cards: 'rounded' },
  pop: { color: 'orange', color2: null, backdrop: 'tint', frame: 'circle', font: 'default', header: 'classic', paper: 'white', cards: 'square' },
  atelier: { color: 'sable', color2: 'peche', backdrop: 'stripes', frame: 'sticker', font: 'chic', header: 'classic', paper: 'cream', cards: 'polaroid' },
  glam: { color: 'rose', color2: 'lavande', backdrop: 'dots', frame: 'arch', font: 'script', header: 'centered', paper: 'tint', cards: 'rounded' },
  street: { color: 'soleil', color2: null, backdrop: 'grid', frame: 'sticker', font: 'poster', header: 'tall', paper: 'white', cards: 'relief' },
  ocean: { color: 'azur', color2: 'lagon', backdrop: 'waves', frame: 'squircle', font: 'retro', header: 'tall', paper: 'tint', cards: 'rounded' },
  nature: { color: 'emeraude', color2: 'pomme', backdrop: 'dots', frame: 'cut', font: 'chic', header: 'classic', paper: 'tint', cards: 'rounded' },
  nuit: { color: 'citron', color2: null, backdrop: 'dots', frame: 'squircle', font: 'poster', header: 'tall', paper: 'night', cards: 'rounded' },
  sorbet: { color: 'peche', color2: 'rose', backdrop: 'confetti', frame: 'flower', font: 'script', header: 'centered', paper: 'cream', cards: 'rounded' },
} as const satisfies Record<string, AmbienceLook>;
export type Ambience = keyof typeof AMBIENCES;
export const AMBIENCE_KEYS = Object.keys(AMBIENCES) as Ambience[];
const AMBIENCE_FIELDS = ['color2', 'backdrop', 'frame', 'font', 'header', 'paper', 'cards'] as const;

/** Does this ambience need Bizz+ to be shown to clients? */
export function ambienceIsPlus(key: Ambience): boolean {
  const a = AMBIENCES[key];
  return plusFeatures(a.color, { ...DEFAULT_STYLE, ...a }).length > 0;
}

/** Puts an ambience on a look, keeping what the seller chose to show. */
export function applyAmbience(key: Ambience, s: ShopStyle): { color: ShopColor; style: ShopStyle } {
  const { color, ...look } = AMBIENCES[key];
  return { color, style: { ...s, ...look } };
}

/** The ambience a look is exactly in, or null once the seller retouched it. */
export function ambienceOf(color: string, s: ShopStyle): Ambience | null {
  return AMBIENCE_KEYS.find((k) => AMBIENCES[k].color === color && AMBIENCE_FIELDS.every((f) => AMBIENCES[k][f] === s[f])) ?? null;
}

/** Where a shop stands with Bizz+: running, stopped (it had it once), or never had it. */
export type PlusState = 'active' | 'ended' | 'none';
export function plusState(plusUntil: string | null | undefined, now = Date.now()): PlusState {
  if (!plusUntil) return 'none';
  return new Date(plusUntil).getTime() > now ? 'active' : 'ended';
}

/** Is Bizz+ running for this shop? `plus_until` is public on the shop row. */
export function isPlusActive(plusUntil: string | null | undefined, now = Date.now()): boolean {
  return !!plusUntil && new Date(plusUntil).getTime() > now;
}

/** What the page shows: the full look with Bizz+, its free version otherwise. */
export function effectiveLook(color: string | null | undefined, raw: unknown, plusUntil: string | null | undefined): { color: ShopColor; style: ShopStyle; plus: boolean } {
  const style = parseStyle(raw);
  const c = isIn(COLORS, color) ? color : 'orange';
  const plus = isPlusActive(plusUntil);
  return plus ? { color: c, style, plus } : { ...freeVersion(c, style), plus };
}
