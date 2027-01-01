import type { PostWithMedia } from '@/features/posts/api';
import type { Database, Shop } from '@/lib/database.types';
import type { DeliveryReach } from '@/lib/delivery';
import { supabase } from '@/lib/supabase';
import { type Place, placeParams } from '@/store/place';

/** `zone`: the publications of « Pour toi », only those of the chosen zone (0068). `for_you`: the same, everywhere. */
export type FeedTab = 'for_you' | 'following' | 'nearby' | 'zone';
type FeedRow = Database['public']['Functions']['feed']['Returns'][number];
export interface FeedMedia {
  kind: 'image' | 'video';
  /** Photos only. */
  storage_path: string | null;
  width: number | null;
  height: number | null;
  /** Videos only: the Mux playback id (the feed only returns videos that are ready). */
  playback_id: string | null;
  duration_s: number | null;
}
/** `delivery`: 'local' when the shop delivers where I am, 'ships' when it can send a parcel, else null. */
export type FeedItem = Omit<FeedRow, 'media' | 'delivery'> & { media: FeedMedia[]; delivery: DeliveryReach | null };
export interface FeedCursor {
  ts: string;
  id: string;
  /** When this visit of the feed began: sent with every page, so the ranking does not move under the reader. */
  anchor: string;
}
export const FEED_PAGE_SIZE = 8;

export function toFeedItem(row: FeedRow): FeedItem {
  return { ...row, media: (row.media as unknown as FeedMedia[]) ?? [], delivery: row.delivery === 'local' || row.delivery === 'ships' ? row.delivery : null };
}

export async function fetchFeedPage(tab: FeedTab, cursor: FeedCursor | null, place: Place, radiusKm: number): Promise<{ items: FeedItem[]; next: FeedCursor | null }> {
  const anchor = cursor?.anchor ?? new Date().toISOString();
  const { data, error } = await supabase.rpc('feed', {
    p_tab: tab,
    p_limit: FEED_PAGE_SIZE,
    p_anchor: anchor,
    ...(cursor ? { p_cursor_ts: cursor.ts, p_cursor_id: cursor.id } : {}),
    ...placeParams(place),
    p_radius_km: radiusKm,
  });
  if (error) throw error;
  const items = (data ?? []).map(toFeedItem);
  const last = items[items.length - 1];
  return { items, next: items.length === FEED_PAGE_SIZE && last ? { ts: last.rank_ts, id: last.id, anchor } : null };
}

// ---- likes / saves / follows: plain rows, guarded by RLS, counters kept by triggers ----
export async function setLiked(userId: string, postId: string, liked: boolean): Promise<void> {
  const { error } = liked
    ? await supabase.from('likes').upsert({ user_id: userId, post_id: postId }, { onConflict: 'user_id,post_id', ignoreDuplicates: true })
    : await supabase.from('likes').delete().eq('user_id', userId).eq('post_id', postId);
  if (error) throw error;
}

export async function setSaved(userId: string, postId: string, saved: boolean): Promise<void> {
  const { error } = saved
    ? await supabase.from('saves').upsert({ user_id: userId, post_id: postId }, { onConflict: 'user_id,post_id', ignoreDuplicates: true })
    : await supabase.from('saves').delete().eq('user_id', userId).eq('post_id', postId);
  if (error) throw error;
}

export async function setFollowing(userId: string, shopId: string, following: boolean): Promise<void> {
  const { error } = following
    ? await supabase.from('follows').upsert({ follower_id: userId, shop_id: shopId }, { onConflict: 'follower_id,shop_id', ignoreDuplicates: true })
    : await supabase.from('follows').delete().eq('follower_id', userId).eq('shop_id', shopId);
  if (error) throw error;
}

export async function fetchPostFlags(userId: string, postId: string): Promise<{ liked: boolean; saved: boolean }> {
  const [likes, saves] = await Promise.all([
    supabase.from('likes').select('post_id').eq('user_id', userId).eq('post_id', postId).maybeSingle(),
    supabase.from('saves').select('post_id').eq('user_id', userId).eq('post_id', postId).maybeSingle(),
  ]);
  if (likes.error) throw likes.error;
  if (saves.error) throw saves.error;
  return { liked: !!likes.data, saved: !!saves.data };
}

export async function fetchIsFollowing(userId: string, shopId: string): Promise<boolean> {
  const { data, error } = await supabase.from('follows').select('shop_id').eq('follower_id', userId).eq('shop_id', shopId).maybeSingle();
  if (error) throw error;
  return !!data;
}

export async function fetchSavedPosts(userId: string): Promise<PostWithMedia[]> {
  const { data, error } = await supabase.from('saves').select('created_at, post:posts(*, post_media(*))').eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? [])
    .map((row) => row.post)
    .filter((post): post is PostWithMedia => post !== null)
    .map((post) => ({ ...post, post_media: [...post.post_media].sort((a, b) => a.position - b.position) }));
}

export type FollowedShop = Pick<Shop, 'id' | 'slug' | 'name' | 'avatar_url' | 'is_founder' | 'posts_count' | 'city_id'>;

export async function fetchFollowedShops(userId: string): Promise<FollowedShop[]> {
  const { data, error } = await supabase.from('follows').select('created_at, shop:shops(id, slug, name, avatar_url, is_founder, posts_count, city_id)').eq('follower_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => row.shop).filter((shop): shop is FollowedShop => shop !== null);
}

// ---- views, reports, blocks ----
export async function recordViews(postIds: string[]): Promise<void> {
  if (postIds.length === 0) return;
  await supabase.rpc('record_views', { p_post_ids: postIds });
}

export type ReportReason = Database['public']['Enums']['report_reason'];
export type ReportTargetType = 'post' | 'shop' | 'message' | 'review';

export async function reportTarget(type: ReportTargetType, id: string, reason: ReportReason, details: string): Promise<void> {
  const { error } = await supabase.rpc('report_target', { p_target_type: type, p_target_id: id, p_reason: reason, ...(details.trim() ? { p_details: details.trim() } : {}) });
  if (error) throw error;
}

export async function blockUser(userId: string): Promise<void> {
  const { error } = await supabase.rpc('block_user', { p_user_id: userId });
  if (error) throw error;
}

export async function unblockUser(userId: string): Promise<void> {
  const { error } = await supabase.rpc('unblock_user', { p_user_id: userId });
  if (error) throw error;
}

export type BlockedUser = Database['public']['Functions']['my_blocked_users']['Returns'][number];

export async function fetchBlockedUsers(): Promise<BlockedUser[]> {
  const { data, error } = await supabase.rpc('my_blocked_users');
  if (error) throw error;
  return data ?? [];
}
