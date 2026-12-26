import { ConversationList } from '@/features/messages/ConversationList';

/** Messages, seller side: requests and conversations with my clients. */
export default function SellerMessagesScreen() {
  return <ConversationList side="seller" />;
}
