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

export type PlusMember = Database['public']['Functions']['admin_plus_lookup']['Returns'][number];

/** People (and their shop) with their Bizz+ state, for offering Bizz+ until store purchases exist. */
export async function lookupPlus(query: string): Promise<PlusMember[]> {
  const { data, error } = await supabase.rpc('admin_plus_lookup', { p_query: query });
  if (error) throw error;
  return data ?? [];
}

export async function grantPlus(userId: string, days: number): Promise<void> {
  const { error } = await supabase.rpc('admin_grant_plus', { p_user_id: userId, p_days: days });
  if (error) throw error;
}

export async function endPlus(userId: string): Promise<void> {
  const { error } = await supabase.rpc('admin_end_plus', { p_user_id: userId });
  if (error) throw error;
}
