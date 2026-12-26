import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useUserId } from '@/features/auth/AuthProvider';
import { fetchConversation, fetchConversations, fetchMessages, fetchUnreadCounts, signedPhotoUrl, type Side } from '@/features/messages/api';
import { queryKeys } from '@/lib/queryClient';
import { supabase } from '@/lib/supabase';

export function useConversations(side: Side) {
  const userId = useUserId();
  return useQuery({ queryKey: queryKeys.conversations(side), queryFn: () => fetchConversations(side), enabled: !!userId, staleTime: 10_000 });
}

/** How fast a shop usually answers (`shops.reply_minutes`), for the client's side of a conversation. */
export function useShopReplyMinutes(shopId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.shopReply(shopId ?? ''),
    queryFn: async () => {
      const { data, error } = await supabase.from('shops').select('reply_minutes').eq('id', shopId!).maybeSingle();
      if (error) throw error;
      return data?.reply_minutes ?? null;
    },
    enabled: !!shopId,
    staleTime: 10 * 60_000,
  });
}

export function useConversation(side: Side, id: string | undefined) {
  return useQuery({ queryKey: [...queryKeys.conversation(id ?? ''), side], queryFn: () => fetchConversation(side, id!), enabled: !!id });
}

/**
 * Messages of one conversation, newest first. Realtime pushes new ones (useInboxRealtime); the slow
 * refetch is only a safety net for a dropped connection.
 */
export function useMessages(conversationId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.messages(conversationId ?? ''),
    queryFn: () => fetchMessages(conversationId!),
    enabled: !!conversationId,
    staleTime: 5_000,
    refetchInterval: 15_000,
  });
}

export function useUnreadCounts() {
  const userId = useUserId();
  return useQuery({ queryKey: queryKeys.unread, queryFn: fetchUnreadCounts, enabled: !!userId, staleTime: 10_000, refetchInterval: 60_000 });
}

export function useSignedPhoto(path: string | null) {
  return useQuery({ queryKey: ['message-photo', path], queryFn: () => signedPhotoUrl(path!), enabled: !!path, staleTime: 50 * 60_000 });
}

/**
 * One realtime channel for the signed-in user: any change on my conversations, messages or
 * notifications (row-level security filters them server-side) refreshes lists, threads and badges.
 * Mounted once, at the root.
 */
export function useInboxRealtime() {
  const userId = useUserId();
  const client = useQueryClient();
  useEffect(() => {
    if (!userId) return;
    const refreshLists = () => {
      void client.invalidateQueries({ queryKey: ['conversations'] });
      void client.invalidateQueries({ queryKey: ['conversation'] });
      void client.invalidateQueries({ queryKey: queryKeys.unread });
    };
    const channel = supabase
      .channel(`inbox-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, (payload) => {
        const row = (payload.new ?? payload.old) as { conversation_id?: string };
        if (row?.conversation_id) void client.invalidateQueries({ queryKey: queryKeys.messages(row.conversation_id) });
        refreshLists();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, refreshLists)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, () => void client.invalidateQueries({ queryKey: queryKeys.notifications }))
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, client]);
}
