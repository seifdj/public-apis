import type { PostStatus, PriceMode } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export interface DashboardPost {
  id: string;
  title: string;
  status: PostStatus;
  expires_at: string;
  price_cents: number | null;
  price_mode: PriceMode;
  likes_count: number;
  saves_count: number;
  views_7d: number;
  requests: number;
  cover_path: string | null;
}

export interface Dashboard {
  views_7d: number;
  views_prev_7d: number;
  messages_7d: number;
  followers: number;
  new_followers_7d: number;
  pending_requests: number;
  unread: number;
  /** Oldest first, seven entries, the last one is today. */
  days: { day: string; views: number }[];
  top_posts: DashboardPost[];
}

export interface PostStats {
  views_total: number;
  views_7d: number;
  likes: number;
  saves: number;
  requests: number;
}

export async function fetchDashboard(): Promise<Dashboard> {
  const { data, error } = await supabase.rpc('seller_dashboard');
  if (error) throw error;
  return data as unknown as Dashboard;
}

export async function fetchPostStats(postId: string): Promise<PostStats> {
  const { data, error } = await supabase.rpc('post_stats', { p_post_id: postId });
  if (error) throw error;
  return data as unknown as PostStats;
}

/** "+25 %", "-10 %", or null when there is nothing to compare with. */
export function trend(current: number, previous: number): string | null {
  if (previous <= 0) return null;
  const pct = Math.round(((current - previous) / previous) * 100);
  return `${pct > 0 ? '+' : ''}${pct} %`;
}
