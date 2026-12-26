import { createContext, useContext } from 'react';

import type { Paper } from '@/lib/shopStyle';
import { colors, night, shopPaper } from '@/theme/theme';

/**
 * The colours of what is written and drawn on a shop page, from the colour of the page itself. On white,
 * tinted or cream paper they are the tokens of the app; on a night page they are their light counterparts.
 * The page gives them through a context, and each piece of the page reads them: nothing changes for a
 * piece shown elsewhere (the default is the light set).
 */
export interface ShopInk {
  dark: boolean;
  paper: string;
  text: string;
  secondary: string;
  muted: string;
  /** Quiet fill: the information block, the round links, the opening hours. */
  panel: string;
  hairline: string;
  /** A card drawn on the page (the review put forward). */
  surface: string;
  border: string;
  /** Orange used as text or icon. */
  accent: string;
  success: string;
}

const LIGHT: ShopInk = {
  dark: false,
  paper: colors.background,
  text: colors.text,
  secondary: colors.textSecondary,
  muted: colors.muted,
  panel: colors.primarySoft,
  hairline: colors.hairline,
  surface: colors.surface,
  border: colors.hairline,
  accent: colors.accentText,
  success: colors.success,
};

const NIGHT: ShopInk = {
  dark: true,
  paper: night.paper,
  text: night.text,
  secondary: colors.onInkSecondary,
  muted: colors.onInkMuted,
  panel: colors.onInkLine,
  hairline: colors.onInkLine,
  surface: night.surface,
  border: colors.onInkFill,
  accent: colors.accent,
  success: night.success,
};

export function shopInk(paper: Paper, hex: string): ShopInk {
  return paper === 'night' ? NIGHT : { ...LIGHT, paper: shopPaper(paper, hex) };
}

export const ShopInkContext = createContext<ShopInk>(LIGHT);
export const useShopInk = () => useContext(ShopInkContext);
