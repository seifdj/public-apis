import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { startConversation } from '@/features/messages/api';
import { fr } from '@/i18n/fr';
import { toUserMessage } from '@/lib/errors';

/**
 * "C'est dispo ?" and "Message": opens my conversation with a shop and goes to it. With `ask`, the
 * ready-made availability request about the post is sent first (once a day per post, server-side).
 */
export function useContactSeller() {
  const router = useRouter();
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);

  const open = async ({ shopId, postId, ask = false }: { shopId: string; postId?: string; ask?: boolean }) => {
    if (busy) return;
    setBusy(true);
    try {
      const id = await startConversation({ shopId, postId, ...(ask && postId ? { kind: 'availability_request' as const, body: fr.messages.askDefault } : {}) });
      void client.invalidateQueries({ queryKey: ['conversations'] });
      void client.invalidateQueries({ queryKey: ['messages', id] });
      router.push({ pathname: '/conversation/[id]', params: { id, as: 'client' } });
    } catch (e) {
      Alert.alert(fr.messages.title, toUserMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return { open, busy };
}
