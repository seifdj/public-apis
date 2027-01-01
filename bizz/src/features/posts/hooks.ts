import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useUserId } from '@/features/auth/AuthProvider';
import {
  createPost,
  deletePost,
  fetchAllowance,
  fetchCategories,
  fetchMyPosts,
  fetchSubcategories,
  fetchPost,
  fetchShopBySlug,
  fetchShopPosts,
  fetchShowcaseAllowance,
  type PostInput,
  renewPost,
  setPostStatus,
  updatePost,
  fetchShopPastPosts,
} from '@/features/posts/api';
import type { PostStatus } from '@/lib/database.types';
import { queryKeys } from '@/lib/queryClient';

export function useAllowance() {
  const userId = useUserId();
  return useQuery({ queryKey: queryKeys.allowance(userId ?? 'none'), queryFn: fetchAllowance, enabled: !!userId, staleTime: 15_000 });
}

export function useShowcaseAllowance() {
  const userId = useUserId();
  return useQuery({ queryKey: queryKeys.showcaseAllowance(userId ?? 'none'), queryFn: fetchShowcaseAllowance, enabled: !!userId, staleTime: 15_000 });
}

export function useCategories() {
  return useQuery({ queryKey: queryKeys.categories, queryFn: fetchCategories, staleTime: 60 * 60_000 });
}

/** All the sub-categories, loaded once; `subcategoriesOf` picks those of one category. */
export function useSubcategories() {
  return useQuery({ queryKey: queryKeys.subcategories, queryFn: fetchSubcategories, staleTime: 60 * 60_000 });
}

export function useMyPosts() {
  const userId = useUserId();
  return useQuery({ queryKey: queryKeys.myPosts(userId ?? 'none'), queryFn: () => fetchMyPosts(userId!), enabled: !!userId });
}

export function usePost(postId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.post(postId ?? 'none'),
    queryFn: () => fetchPost(postId!),
    enabled: !!postId,
    // while Mux is working on the video, look again every few seconds until it is ready or refused
    refetchInterval: (query) => (query.state.data?.post_media.some((m) => m.kind === 'video' && (m.video_state === 'uploading' || m.video_state === 'processing')) ? 4000 : false),
  });
}

export function useShopBySlug(slug: string | undefined) {
  return useQuery({ queryKey: queryKeys.shop(slug ?? 'none'), queryFn: () => fetchShopBySlug(slug!), enabled: !!slug });
}

export function useShopPosts(shopId: string | undefined) {
  return useQuery({ queryKey: queryKeys.shopPosts(shopId ?? 'none'), queryFn: () => fetchShopPosts(shopId!), enabled: !!shopId });
}

/** « Déjà publié » on a shop page. It moves slowly: a publication expires once. */
export function useShopPastPosts(shopId: string | undefined) {
  return useQuery({ queryKey: ['shop-past-posts', shopId ?? 'none'], queryFn: () => fetchShopPastPosts(shopId!), enabled: !!shopId, staleTime: 5 * 60_000 });
}

/** Everything that shows posts or the quota is refreshed after a write. */
function useInvalidatePosts() {
  const client = useQueryClient();
  const userId = useUserId();
  return (postId?: string) =>
    Promise.all([
      client.invalidateQueries({ queryKey: ['my-posts'] }),
      client.invalidateQueries({ queryKey: ['shop-posts'] }),
      client.invalidateQueries({ queryKey: ['allowance'] }),
      client.invalidateQueries({ queryKey: ['showcase-allowance'] }),
      userId ? client.invalidateQueries({ queryKey: queryKeys.myShop(userId) }) : Promise.resolve(),
      postId ? client.invalidateQueries({ queryKey: queryKeys.post(postId) }) : Promise.resolve(),
    ]);
}

export function useCreatePost() {
  const userId = useUserId();
  const invalidate = useInvalidatePosts();
  return useMutation({ mutationFn: (input: PostInput) => createPost(userId!, input), onSuccess: (id) => invalidate(id) });
}

export function useUpdatePost(postId: string) {
  const userId = useUserId();
  const invalidate = useInvalidatePosts();
  return useMutation({ mutationFn: (input: PostInput) => updatePost(userId!, postId, input), onSuccess: () => invalidate(postId) });
}

export function useSetPostStatus(postId: string) {
  const invalidate = useInvalidatePosts();
  return useMutation({ mutationFn: (status: Exclude<PostStatus, 'expired'>) => setPostStatus(postId, status), onSuccess: () => invalidate(postId) });
}

/** « Remettre en ligne » an expired publication (costs one publication). The post id is the mutation variable, so one hook serves a whole list. */
export function useRenewPost() {
  const invalidate = useInvalidatePosts();
  return useMutation({ mutationFn: (postId: string) => renewPost(postId), onSuccess: (_, postId) => invalidate(postId) });
}

/** Status change from a list or a conversation, where the post is not known when the hook is created. */
export function useSetAnyPostStatus() {
  const invalidate = useInvalidatePosts();
  return useMutation({
    mutationFn: ({ postId, status }: { postId: string; status: Exclude<PostStatus, 'expired'> }) => setPostStatus(postId, status),
    onSuccess: (_, { postId }) => invalidate(postId),
  });
}

export function useDeletePost(postId: string) {
  const invalidate = useInvalidatePosts();
  return useMutation({ mutationFn: () => deletePost(postId), onSuccess: () => invalidate(postId) });
}
