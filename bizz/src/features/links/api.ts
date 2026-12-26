import type { Database } from '@/lib/database.types';
import type { LinkStatus } from '@/lib/shopLink';
import { supabase } from '@/lib/supabase';

export type ShopLinkRow = Pick<Database['public']['Tables']['shop_links']['Row'], 'shop_id' | 'url' | 'host' | 'status' | 'reason' | 'clicks' | 'checked_at' | 'final_host'>;

/** The link of a shop: everyone gets it once checked; its owner gets it in every state. */
export async function fetchShopLink(shopId: string): Promise<ShopLinkRow | null> {
  const { data, error } = await supabase.from('shop_links').select('shop_id, url, host, status, reason, clicks, checked_at, final_host').eq('shop_id', shopId).maybeSingle();
  if (error) throw error;
  return data;
}

/** Sets (or removes with an empty value) the link of my shop. The server cleans it and checks it. */
export async function setShopLink(url: string | null): Promise<void> {
  const { error } = await supabase.rpc('set_shop_link', { p_url: url ?? '' });
  if (error) throw error;
}

/** The address to open; the visit is counted. */
export async function openShopLink(shopId: string): Promise<string> {
  const { data, error } = await supabase.rpc('open_shop_link', { p_shop_id: shopId });
  if (error) throw error;
  return data;
}

export async function reportShopLink(shopId: string, details: string): Promise<void> {
  const { error } = await supabase.rpc('report_shop_link', { p_shop_id: shopId, ...(details.trim() ? { p_details: details.trim() } : {}) });
  if (error) throw error;
}

/** A link waiting for a moderator. */
export interface LinkQueueItem {
  shop_id: string;
  url: string;
  host: string;
  status: LinkStatus;
  reason: string | null;
  final_url: string | null;
  final_host: string | null;
  page_title: string | null;
  http_status: number | null;
  domain_created: string | null;
  checked_at: string | null;
  updated_at: string;
  reports: number;
  report_details: string[] | null;
  city: string;
  shop: { id: string; name: string; slug: string; avatar_url: string | null };
}

export async function fetchLinkQueue(): Promise<LinkQueueItem[]> {
  const { data, error } = await supabase.rpc('moderation_link_queue');
  if (error) throw error;
  return (data ?? []) as unknown as LinkQueueItem[];
}

export async function reviewShopLink(shopId: string, approve: boolean, reason?: string): Promise<void> {
  const { error } = await supabase.rpc('review_shop_link', { p_shop_id: shopId, p_approve: approve, ...(reason ? { p_reason: reason } : {}) });
  if (error) throw error;
}
