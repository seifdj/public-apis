import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import type { Database, Message } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

/** Which side of the conversation I am on. A seller browsing in client mode is a client there. */
export type Side = 'client' | 'seller';
export type Conversation = Database['public']['Functions']['my_conversations']['Returns'][number];

export const MESSAGES_PAGE = 60;

export async function fetchConversations(side: Side): Promise<Conversation[]> {
  const { data, error } = await supabase.rpc('my_conversations', { p_as: side });
  if (error) throw error;
  return data ?? [];
}

export async function fetchConversation(side: Side, id: string): Promise<Conversation | null> {
  const { data, error } = await supabase.rpc('my_conversations', { p_as: side, p_id: id });
  if (error) throw error;
  return data?.[0] ?? null;
}

/** Latest messages first (the list is displayed inverted). `before` pages further back. */
export async function fetchMessages(conversationId: string, before?: string): Promise<Message[]> {
  let query = supabase.from('messages').select('*').eq('conversation_id', conversationId).order('created_at', { ascending: false }).limit(MESSAGES_PAGE);
  if (before) query = query.lt('created_at', before);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function startConversation(input: { shopId: string; postId?: string; kind?: 'text' | 'availability_request'; body?: string }): Promise<string> {
  const { data, error } = await supabase.rpc('start_conversation', {
    p_shop_id: input.shopId,
    ...(input.postId ? { p_post_id: input.postId } : {}),
    ...(input.kind ? { p_kind: input.kind } : {}),
    ...(input.body ? { p_body: input.body } : {}),
  });
  if (error) throw error;
  return data;
}

export async function sendMessage(conversationId: string, body: string | null, mediaPath?: string): Promise<Message> {
  const { data, error } = await supabase.rpc('send_message', {
    p_conversation_id: conversationId,
    ...(body ? { p_body: body } : {}),
    ...(mediaPath ? { p_media_path: mediaPath } : {}),
  });
  if (error) throw error;
  return data;
}

export async function markConversationRead(conversationId: string): Promise<void> {
  const { error } = await supabase.rpc('mark_conversation_read', { p_conversation_id: conversationId });
  if (error) throw error;
}

export async function fetchUnreadCounts(): Promise<{ client: number; seller: number }> {
  const { data, error } = await supabase.rpc('unread_counts');
  if (error) throw error;
  return { client: data?.[0]?.as_client ?? 0, seller: data?.[0]?.as_seller ?? 0 };
}

/** Resizes the photo and uploads it to the private bucket. Returns its path (message-media/<conversation>/<me>/<file>). */
export async function uploadMessagePhoto(conversationId: string, userId: string, localUri: string): Promise<string> {
  const context = ImageManipulator.manipulate(localUri);
  context.resize({ width: 1400 });
  const rendered = await context.renderAsync();
  const result = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  const body = await (await fetch(result.uri)).arrayBuffer();
  const path = `${conversationId}/${userId}/${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('message-media').upload(path, body, { contentType: 'image/jpeg' });
  if (error) throw error;
  return path;
}

/** The bucket is private: photos are read through a short-lived signed URL. */
export async function signedPhotoUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from('message-media').createSignedUrl(path, 3600);
  if (error) throw error;
  return data.signedUrl;
}
