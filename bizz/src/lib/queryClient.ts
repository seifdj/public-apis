import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export const queryKeys = {
  profile: (userId: string) => ['profile', userId] as const,
  myShop: (userId: string) => ['my-shop', userId] as const,
  city: (cityId: number) => ['city', cityId] as const,
  citySearch: (q: string) => ['city-search', q] as const,
  usernameAvailable: (username: string) => ['username-available', username] as const,
  allowance: (userId: string) => ['allowance', userId] as const,
  showcaseAllowance: (userId: string) => ['showcase-allowance', userId] as const,
  myPosts: (userId: string) => ['my-posts', userId] as const,
  post: (postId: string) => ['post', postId] as const,
  shop: (slug: string) => ['shop', slug] as const,
  shopPosts: (shopId: string) => ['shop-posts', shopId] as const,
  shopReply: (shopId: string) => ['shop-reply', shopId] as const,
  conversations: (as: string) => ['conversations', as] as const,
  conversation: (id: string) => ['conversation', id] as const,
  messages: (conversationId: string) => ['messages', conversationId] as const,
  unread: ['unread'] as const,
  notifications: ['notifications'] as const,
  settings: ['settings'] as const,
  categories: ['categories'] as const,
  subcategories: ['subcategories'] as const,
} as const;
