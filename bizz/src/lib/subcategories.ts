import type { Audience, Category } from '@/lib/database.types';

export const AUDIENCES: readonly Audience[] = ['women', 'men', 'unisex'];

/** The sub-categories of one category, in their order (most searched first). None for « Autre ». */
export function subcategoriesOf(all: readonly Category[], categoryId: number | null | undefined): Category[] {
  if (categoryId === null || categoryId === undefined) return [];
  return all.filter((c) => c.parent_id === categoryId).sort((a, b) => a.sort_order - b.sort_order);
}

/** « Mode et sneakers · Baskets · Homme »: what a post is, for its detail page. */
export function describeCategory(category: string | undefined, subcategory: string | undefined, audience: string | undefined): string | undefined {
  const parts = [category, subcategory, audience].filter((p): p is string => !!p);
  return parts.length > 0 ? parts.join(' · ') : undefined;
}
