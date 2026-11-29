import type { Database } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export type ModerationActionKind = Database['public']['Enums']['moderation_action_kind'];
export type AppealStatus = Database['public']['Enums']['appeal_status'];
export type ReportTargetKind = Database['public']['Enums']['report_target'];
export type ReportReason = Database['public']['Enums']['report_reason'];

/** One entry of the moderation queue: a reported content, with every open report about it. */
export interface QueueItem {
  report_id: string;
  target_type: ReportTargetKind;
  count: number;
  reporters: number;
  reasons: ReportReason[];
  /** An automatic flag (keyword to check) is part of the reports. */
  has_flag: boolean;
  first_at: string;
  last_at: string;
  department: string;
  city: string | null;
  reports: { id: string; reason: ReportReason; details: string | null; created_at: string; reporter: string | null }[];
  shop: { id: string; name: string; slug: string; avatar_url: string | null; status: string; is_founder: boolean } | null;
  user: { id: string; name: string; username: string; suspended_until: string | null } | null;
  post: { id: string; title: string; description: string | null; price_cents: number | null; price_mode: 'fixed' | 'on_quote'; visibility: string; is_showcase: boolean; deleted: boolean; media: string[] } | null;
  message: { id: string; body: string | null; kind: string; media_path: string | null; visibility: string; created_at: string } | null;
  review: { id: string; rating: number; body: string | null; visibility: string; created_at: string } | null;
  past_actions: { action: ModerationActionKind; reason: string; created_at: string; appeal_status: AppealStatus; reverted: boolean }[];
}

/** One line of the journal of decisions. */
export interface HistoryItem {
  id: string;
  action: ModerationActionKind;
  target_type: ReportTargetKind;
  reason: string;
  created_at: string;
  suspended_until: string | null;
  reverted_at: string | null;
  reports_closed: number;
  department: string;
  appeal_status: AppealStatus;
  appeal_text: string | null;
  appealed_at: string | null;
  appeal_note: string | null;
  appeal_decided_at: string | null;
  post_id: string | null;
  message_id: string | null;
  target_user_id: string | null;
  mine: boolean;
  moderator: string;
  user_name: string | null;
  shop: { name: string; slug: string; avatar_url: string | null } | null;
  post_title: string | null;
  city: string | null;
  /** Still in force: a hide not lifted, a suspension not over. */
  active: boolean;
}

/** A post waiting for validation, as the moderator of its zone sees it. */
export interface ReviewItem {
  id: string;
  title: string;
  description: string | null;
  type: 'object' | 'service' | 'creation' | 'rental';
  price_cents: number | null;
  price_mode: 'fixed' | 'on_quote';
  hashtags: string[];
  is_showcase: boolean;
  submitted_at: string;
  /** Edited after a first validation. */
  was_online: boolean;
  /** Reason of the previous refusal, when the seller corrected and submitted again. */
  last_refusal: string | null;
  category: string | null;
  media: string[];
  flagged_keyword: string | null;
  city: string;
  department: string;
  shop: { id: string; name: string; slug: string; avatar_url: string | null; is_founder: boolean };
  author_validated: number;
  author_sanctions: number;
}

export async function fetchReviewQueue(): Promise<ReviewItem[]> {
  const { data, error } = await supabase.rpc('moderation_review_queue');
  if (error) throw error;
  return (data ?? []) as unknown as ReviewItem[];
}

/** Validates a post, or refuses it with the reason sent to its seller. */
export async function reviewPost(postId: string, approve: boolean, reason?: string): Promise<void> {
  const { error } = await supabase.rpc('review_post', { p_post_id: postId, p_approve: approve, p_reason: reason?.trim() || undefined });
  if (error) throw error;
}

export async function fetchModerationQueue(): Promise<QueueItem[]> {
  const { data, error } = await supabase.rpc('moderation_queue');
  if (error) throw error;
  return (data ?? []) as unknown as QueueItem[];
}

export async function fetchModerationHistory(): Promise<HistoryItem[]> {
  const { data, error } = await supabase.rpc('moderation_history');
  if (error) throw error;
  return (data ?? []) as unknown as HistoryItem[];
}

export type Decision = 'ignore' | 'warn' | 'hide_post' | 'delete_message' | 'hide_review' | 'suspend_shop';

export async function moderate(reportId: string, action: Decision, reason: string, days?: number): Promise<string> {
  const { data, error } = await supabase.rpc('moderate', { p_report_id: reportId, p_action: action, p_reason: reason.trim() || undefined, p_days: action === 'suspend_shop' ? days : undefined });
  if (error) throw error;
  return data;
}

export async function revertModeration(actionId: string, reason: string): Promise<void> {
  const { error } = await supabase.rpc('revert_moderation', { p_action_id: actionId, p_reason: reason.trim() });
  if (error) throw error;
}

export async function decideAppeal(actionId: string, verdict: 'upheld' | 'overturned', note: string): Promise<void> {
  const { error } = await supabase.rpc('decide_appeal', { p_action_id: actionId, p_verdict: verdict, p_note: note.trim() || undefined });
  if (error) throw error;
}

/** A decision about me, as I am allowed to read it (never who took it). */
export interface MyDecision {
  id: string;
  action: ModerationActionKind;
  target_type: ReportTargetKind;
  post_id: string | null;
  reason: string;
  suspended_until: string | null;
  reverted_at: string | null;
  reverts_action_id: string | null;
  appeal_status: AppealStatus;
  appeal_text: string | null;
  appealed_at: string | null;
  appeal_note: string | null;
  appeal_decided_at: string | null;
  created_at: string;
  post: { title: string } | null;
}

const MY_COLUMNS = 'id, action, target_type, post_id, reason, suspended_until, reverted_at, reverts_action_id, appeal_status, appeal_text, appealed_at, appeal_note, appeal_decided_at, created_at, post:posts(title)';

export async function fetchMyDecisions(userId: string): Promise<MyDecision[]> {
  const { data, error } = await supabase.from('moderation_actions').select(MY_COLUMNS).eq('target_user_id', userId).order('created_at', { ascending: false }).limit(50);
  if (error) throw error;
  return (data ?? []) as unknown as MyDecision[];
}

export async function appealAction(actionId: string, text: string): Promise<void> {
  const { error } = await supabase.rpc('appeal_action', { p_action_id: actionId, p_text: text.trim() });
  if (error) throw error;
}

/** Decisions a person can contest: everything that restricts them, as long as it was not lifted. */
export function canAppeal(d: Pick<MyDecision, 'action' | 'appeal_status' | 'reverted_at'>): boolean {
  return d.appeal_status === 'none' && !d.reverted_at && ['hide_post', 'remove_post', 'delete_message', 'hide_review', 'suspend_shop', 'warn'].includes(d.action);
}

/** What the moderator may decide for a kind of content. */
export function decisionsFor(target: ReportTargetKind): Decision[] {
  if (target === 'post') return ['ignore', 'hide_post', 'suspend_shop'];
  if (target === 'message') return ['ignore', 'delete_message', 'suspend_shop'];
  if (target === 'review') return ['ignore', 'hide_review', 'suspend_shop'];
  return ['ignore', 'warn', 'suspend_shop'];
}
