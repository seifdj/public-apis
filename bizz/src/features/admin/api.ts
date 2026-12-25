import type { CityLite } from '@/features/account/api';
import type { Database, Json } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export type ModerationScope = Database['public']['Enums']['moderation_scope'];

export interface AdminOverview {
  users: number;
  users_7d: number;
  shops: number;
  sellers_active: number;
  posts_today: number;
  posts_7d: number;
  showcase_items: number;
  messages_today: number;
  /** null until in-app purchases exist (step 9). */
  revenue_month_cents: number | null;
  open_reports: number;
  pending_reviews: number;
  pending_appeals: number;
  moderators: number;
  suspended: number;
  hidden_posts: number;
}

export async function fetchAdminOverview(): Promise<AdminOverview> {
  const { data, error } = await supabase.rpc('admin_overview');
  if (error) throw error;
  return data as unknown as AdminOverview;
}

export interface SearchStat {
  query: string;
  searches: number;
  no_result: number;
}

/** What people searched over the last days: the most frequent words, and the ones that found nothing. */
export async function fetchSearchStats(days = 30): Promise<SearchStat[]> {
  const { data, error } = await supabase.rpc('admin_search_stats', { p_days: days });
  if (error) throw error;
  return data ?? [];
}

export interface TeamMember {
  id: string;
  display_name: string;
  username: string;
  avatar_url: string | null;
  is_admin: boolean;
  is_moderator: boolean;
  moderation_scope: ModerationScope | null;
  moderation_zone: string | null;
  zone_city: string | null;
  decisions_30d: number;
  last_decision_at: string | null;
}

export async function fetchTeam(): Promise<TeamMember[]> {
  const { data, error } = await supabase.rpc('admin_team');
  if (error) throw error;
  return (data ?? []) as unknown as TeamMember[];
}

export type FoundUser = Database['public']['Functions']['admin_find_users']['Returns'][number];

export async function findUsers(query: string): Promise<FoundUser[]> {
  const { data, error } = await supabase.rpc('admin_find_users', { p_query: query });
  if (error) throw error;
  return data ?? [];
}

/** The zone a moderator covers, as chosen in the form. */
export type Zone = { scope: 'all' } | { scope: 'department'; code: string } | { scope: 'city'; city: CityLite };

export async function setModerator(userId: string, zone: Zone): Promise<void> {
  const p_zone = zone.scope === 'department' ? zone.code.trim() : zone.scope === 'city' ? String(zone.city.id) : undefined;
  const { error } = await supabase.rpc('admin_set_moderator', { p_user_id: userId, p_scope: zone.scope, p_zone });
  if (error) throw error;
}

export async function removeModerator(userId: string): Promise<void> {
  const { error } = await supabase.rpc('admin_remove_moderator', { p_user_id: userId });
  if (error) throw error;
}

export interface Setting {
  key: string;
  value: Json;
  description: string | null;
  updated_at: string;
}

export async function fetchSettings(): Promise<Setting[]> {
  const { data, error } = await supabase.rpc('admin_settings');
  if (error) throw error;
  return (data ?? []) as Setting[];
}

/** For a price (`pricing.*`), `value` is the new displayed text. */
export async function updateSetting(key: string, value: number | boolean | string): Promise<void> {
  const { error } = await supabase.rpc('admin_update_setting', { p_key: key, p_value: value });
  if (error) throw error;
}

export type AdminCategory = Database['public']['Functions']['admin_categories']['Returns'][number];

export async function fetchAdminCategories(): Promise<AdminCategory[]> {
  const { data, error } = await supabase.rpc('admin_categories');
  if (error) throw error;
  return data ?? [];
}

export async function saveCategory(input: { id: number | null; label: string; isActive: boolean }): Promise<void> {
  // p_id is nullable in the database (null creates); the generated types do not say so
  const { error } = await supabase.rpc('admin_save_category', { p_id: input.id as number, p_label: input.label, p_is_active: input.isActive });
  if (error) throw error;
}

export type Keyword = Database['public']['Functions']['admin_keywords']['Returns'][number];
export type Severity = 'block' | 'flag';

export async function fetchKeywords(): Promise<Keyword[]> {
  const { data, error } = await supabase.rpc('admin_keywords');
  if (error) throw error;
  return data ?? [];
}

export async function addKeyword(term: string, severity: Severity): Promise<void> {
  const { error } = await supabase.rpc('admin_add_keyword', { p_term: term, p_severity: severity });
  if (error) throw error;
}

export async function removeKeyword(id: number): Promise<void> {
  const { error } = await supabase.rpc('admin_remove_keyword', { p_id: id });
  if (error) throw error;
}

/** The displayed text of a price setting, or null when the setting is not a price. */
export function priceDisplay(value: Json): string | null {
  return value && typeof value === 'object' && !Array.isArray(value) && typeof value.display === 'string' ? value.display : null;
}

export async function grantPlus(userId: string, days: number): Promise<void> {
  const { error } = await supabase.rpc('admin_grant_plus', { p_user_id: userId, p_days: days });
  if (error) throw error;
}

/** The spot of an account's shop in the Top tab: its city, the running or last spot with its figures, and who holds the city otherwise. */
export interface ShopSponsorship {
  has_shop: boolean;
  city?: string;
  last?: { id: string; starts_at: string; ends_at: string; running: boolean; views: number; visits: number; new_followers: number } | null;
  taken_by?: string | null;
}

export async function fetchShopSponsorship(userId: string): Promise<ShopSponsorship> {
  const { data, error } = await supabase.rpc('admin_shop_sponsorship', { p_user_id: userId });
  if (error) throw error;
  return data as unknown as ShopSponsorship;
}

export async function grantSponsorship(userId: string, days: number): Promise<void> {
  const { error } = await supabase.rpc('admin_grant_sponsorship', { p_user_id: userId, p_days: days });
  if (error) throw error;
}

export async function endSponsorship(userId: string): Promise<void> {
  const { error } = await supabase.rpc('admin_end_sponsorship', { p_user_id: userId });
  if (error) throw error;
}

export async function endPlus(userId: string): Promise<void> {
  const { error } = await supabase.rpc('admin_end_plus', { p_user_id: userId });
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Accounts (migration 0034)
// ---------------------------------------------------------------------------
export type UserFilter = 'all' | 'sellers' | 'clients' | 'plus' | 'suspended' | 'new' | 'staff';
export type AdminUser = Database['public']['Functions']['admin_users']['Returns'][number];
export type UserCounts = Record<UserFilter, number>;
/** Screens a message from the team can open (same list as private.admin_open_ok). */
export type OpenTarget = 'studio' | 'publish' | 'publish_more' | 'referral' | 'search';

export async function fetchUsers(query: string, filter: UserFilter, offset: number): Promise<AdminUser[]> {
  const { data, error } = await supabase.rpc('admin_users', { p_query: query, p_filter: filter, p_offset: offset });
  if (error) throw error;
  return data ?? [];
}

export async function fetchUserCounts(): Promise<UserCounts> {
  const { data, error } = await supabase.rpc('admin_user_counts');
  if (error) throw error;
  return data as unknown as UserCounts;
}

export interface HistoryEntry {
  origin: 'admin' | 'moderation';
  kind: string;
  details: Record<string, unknown>;
  at: string;
  by_name: string | null;
}

export interface UserDetail {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  phone_verified: boolean;
  is_admin: boolean;
  is_moderator: boolean;
  suspended_until: string | null;
  city: string | null;
  shop: { id: string; name: string; slug: string; status: string; is_founder: boolean; followers: number; rating_avg: number | null; rating_count: number; created_at: string } | null;
  stats: { posts_live: number; posts_total: number; posts_hidden: number; reports_open: number; reports_total: number; sanctions: number; messages_30d: number; credits: number };
  plus: { until: string; source: 'store' | 'gift'; active: boolean } | null;
  history: HistoryEntry[];
}

export async function fetchUserDetail(userId: string): Promise<UserDetail> {
  const { data, error } = await supabase.rpc('admin_user_detail', { p_user_id: userId });
  if (error) throw error;
  return data as unknown as UserDetail;
}

export async function giveCredits(userId: string, amount: number): Promise<void> {
  const { error } = await supabase.rpc('admin_give_credits', { p_user_id: userId, p_amount: amount });
  if (error) throw error;
}

export async function messageUser(userId: string, title: string, body: string, open: OpenTarget | null): Promise<void> {
  const { error } = await supabase.rpc('admin_message_user', { p_user_id: userId, p_title: title, p_body: body, ...(open ? { p_open: open } : {}) });
  if (error) throw error;
}

export async function sanction(userId: string, action: 'warn' | 'suspend', reason: string, days?: number): Promise<void> {
  const { error } = await supabase.rpc('admin_sanction', { p_user_id: userId, p_action: action, p_reason: reason, ...(days ? { p_days: days } : {}) });
  if (error) throw error;
}

export async function unsuspend(userId: string, reason: string): Promise<void> {
  const { error } = await supabase.rpc('admin_unsuspend', { p_user_id: userId, ...(reason.trim() ? { p_reason: reason } : {}) });
  if (error) throw error;
}

export async function addNote(userId: string, text: string): Promise<void> {
  const { error } = await supabase.rpc('admin_add_note', { p_user_id: userId, p_text: text });
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Announcements
// ---------------------------------------------------------------------------
export type Audience = 'all' | 'sellers' | 'clients' | 'plus' | 'department' | 'city';
export type Announcement = Database['public']['Functions']['admin_announcements']['Returns'][number];

export async function audienceCount(audience: Audience, zone: string | null): Promise<number> {
  const { data, error } = await supabase.rpc('admin_audience_count', { p_audience: audience, ...(zone ? { p_zone: zone } : {}) });
  if (error) throw error;
  return data ?? 0;
}

export interface AnnounceInput {
  audience: Audience;
  zone: string | null;
  title: string;
  body: string;
  open: OpenTarget | null;
  bannerDays: number;
}

export async function announce(v: AnnounceInput): Promise<number> {
  const { data, error } = await supabase.rpc('admin_announce', {
    p_audience: v.audience,
    p_zone: v.zone ?? '',
    p_title: v.title,
    p_body: v.body,
    ...(v.open ? { p_open: v.open } : {}),
    p_banner_days: v.bannerDays,
  });
  if (error) throw error;
  return data ?? 0;
}

export async function fetchAnnouncements(): Promise<Announcement[]> {
  const { data, error } = await supabase.rpc('admin_announcements');
  if (error) throw error;
  return data ?? [];
}

export async function endBanner(id: string): Promise<void> {
  const { error } = await supabase.rpc('admin_end_banner', { p_id: id });
  if (error) throw error;
}
