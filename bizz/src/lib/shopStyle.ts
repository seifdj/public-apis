/**
 * Look of a shop page. Free shops get about half of the options; Bizz+ shops get all of them.
 * The same rules are applied by the server (`public.save_shop_style`, migration 0033), which is the reference.
 * When Bizz+ ends, nothing is deleted: the page simply shows its free version until it comes back.
 */

export const FREE_COLORS = ['orange', 'citron', 'ciel', 'rose', 'menthe', 'lilas'] as const;
export const PLUS_COLORS = ['corail', 'mangue', 'soleil', 'peche', 'pomme', 'emeraude', 'lagon', 'azur', 'lavande', 'fuchsia', 'sable', 'argent'] as const;
export const COLORS = [...FREE_COLORS, ...PLUS_COLORS] as const;
export type ShopColor = (typeof COLORS)[number];

export const BACKDROPS = ['plain', 'tint', 'dots', 'stripes', 'waves', 'confetti'] as const;
export const FREE_BACKDROPS: readonly Backdrop[] = ['plain', 'tint'];
export type Backdrop = (typeof BACKDROPS)[number];

export const FRAMES = ['circle', 'squircle', 'cut', 'flower', 'sticker'] as const;
export const FREE_FRAMES: readonly Frame[] = ['circle'];
export type Frame = (typeof FRAMES)[number];

export const NAME_FONTS = ['default', 'poster', 'chic', 'script', 'retro'] as const;
export const FREE_FONTS: readonly NameFont[] = ['default'];
export type NameFont = (typeof NAME_FONTS)[number];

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
}

export const DEFAULT_STYLE: ShopStyle = { color2: null, backdrop: 'plain', frame: 'circle', font: 'default', grid: 2, pinned: [], tags: [], banner: null, coverZoom: false };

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
  };
}

/** What the server stores (snake_case keys). */
export function toStyleJson(s: ShopStyle): Record<string, unknown> {
  return { color2: s.color2, backdrop: s.backdrop, frame: s.frame, font: s.font, grid: s.grid, pinned: s.pinned, tags: s.tags, banner: s.banner, cover_zoom: s.coverZoom };
}

export type PlusFeature = 'color' | 'color2' | 'backdrop' | 'frame' | 'font' | 'pinned' | 'tags' | 'banner' | 'coverZoom';

/** The Bizz+ options a look uses, in display order. Empty: everything is free. */
export function plusFeatures(color: string, s: ShopStyle): PlusFeature[] {
  const used: PlusFeature[] = [];
  if (!isIn(FREE_COLORS, color)) used.push('color');
  if (s.color2) used.push('color2');
  if (!FREE_BACKDROPS.includes(s.backdrop)) used.push('backdrop');
  if (!FREE_FRAMES.includes(s.frame)) used.push('frame');
  if (!FREE_FONTS.includes(s.font)) used.push('font');
  if (s.pinned.length > LIMITS.free.pinned) used.push('pinned');
  if (s.tags.length > LIMITS.free.tags) used.push('tags');
  if (s.banner) used.push('banner');
  if (s.coverZoom) used.push('coverZoom');
  return used;
}

/** The same look with only the free options: what a page shows without Bizz+. */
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
    },
  };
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
