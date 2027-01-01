import type { AppNotification } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export async function fetchNotifications(): Promise<AppNotification[]> {
  const { data, error } = await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(60);
  if (error) throw error;
  return data ?? [];
}

export async function markNotificationRead(id: string): Promise<void> {
  const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id).is('read_at', null);
  if (error) throw error;
}

export async function markAllNotificationsRead(): Promise<void> {
  const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
  if (error) throw error;
}

/** What a notification (in the list or tapped on the lock screen) points to. */
export type NotificationTarget =
  | { pathname: '/conversation/[id]'; params: { id: string; as: 'client' | 'seller'; rate?: '1' } }
  | { pathname: '/post/[id]'; params: { id: string } }
  | { pathname: '/decisions' }
  | { pathname: '/(moderation)/queue' }
  | { pathname: '/referral' }
  | { pathname: '/shop-edit' }
  | { pathname: '/shop-studio' }
  | { pathname: '/publish' }
  | { pathname: '/publish-more' }
  | { pathname: '/(client)/search' }
  | { pathname: '/shop/[slug]'; params: { slug: string } }
  | null;

/** Screen a message from the team opens (`open` chosen by the admin, see private.admin_open_ok). */
export function openRoute(open: string | null | undefined): Exclude<NotificationTarget, null> | null {
  switch (open) {
    case 'studio':
      return { pathname: '/shop-studio' };
    case 'publish':
      return { pathname: '/publish' };
    case 'publish_more':
      return { pathname: '/publish-more' };
    case 'referral':
      return { pathname: '/referral' };
    case 'search':
      return { pathname: '/(client)/search' };
    default:
      return null;
  }
}

export function notificationTarget(data: unknown): NotificationTarget {
  const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  // `rate`: the reminder to rate the shop; the conversation then shows its card even if it was put off with "Plus tard"
  if (typeof d.conversation_id === 'string') return { pathname: '/conversation/[id]', params: { id: d.conversation_id, as: d.as === 'seller' ? 'seller' : 'client', ...(d.rate === true ? { rate: '1' as const } : {}) } };
  // `review` is used twice: with a shop it is a new review of my shop, alone it means posts wait for my validation
  if (d.review === true && typeof d.shop_slug === 'string') return { pathname: '/shop/[slug]', params: { slug: d.shop_slug } };
  if (d.review === true) return { pathname: '/(moderation)/queue' };
  // a new follower of my shop: its page, where the number of followers shows
  if (d.follower === true && typeof d.shop_slug === 'string') return { pathname: '/shop/[slug]', params: { slug: d.shop_slug } };
  if (d.referral === true) return { pathname: '/referral' };
  if (typeof d.action_id === 'string') return { pathname: '/decisions' }; // a moderation decision about me
  if (d.admin === true) return openRoute(typeof d.open === 'string' ? d.open : null); // a message from the team
  if (d.plus === true) return { pathname: '/shop-studio' }; // Bizz+ offered: everything in the studio is unlocked
  if (typeof d.shop_link === 'string') return { pathname: '/shop-edit' }; // where the seller sees the state of their website link
  if (typeof d.post_id === 'string') return { pathname: '/post/[id]', params: { id: d.post_id } };
  return null;
}
