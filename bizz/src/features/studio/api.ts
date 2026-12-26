import type { Json } from '@/lib/database.types';
import { toStyleJson, type ShopColor, type ShopStyle } from '@/lib/shopStyle';
import { supabase } from '@/lib/supabase';

/** Saves colour and look, whole. Without Bizz+ the page shows its standard version and the Bizz+ settings wait (0066). */
export async function saveShopStyle(color: ShopColor, style: ShopStyle): Promise<void> {
  const { error } = await supabase.rpc('save_shop_style', { p_theme: color, p_style: toStyleJson(style) as Json });
  if (error) throw error;
}
