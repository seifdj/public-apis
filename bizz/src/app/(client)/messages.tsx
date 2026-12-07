import { ConversationList } from '@/features/messages/ConversationList';

/** Messages, client side: my conversations with shops. */
export default function ClientMessagesScreen() {
  return <ConversationList side="client" />;
}
