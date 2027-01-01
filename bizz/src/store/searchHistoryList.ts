// Pure list rules of the recent searches (no import: tested with plain Node).

/** A search launched from the search screen: words, a category, or both. */
export interface RecentSearch {
  query: string;
  categoryId: number | null;
  /** Label of the category when the search was made, to show it without waiting for the categories. */
  categoryLabel: string | null;
}

export const RECENT_SEARCHES_MAX = 8;

export function sameSearch(a: RecentSearch, b: RecentSearch): boolean {
  return a.query.trim().toLowerCase() === b.query.trim().toLowerCase() && a.categoryId === b.categoryId;
}

/** Most recent first, without duplicates, at most RECENT_SEARCHES_MAX. Empty searches are ignored. */
export function pushRecent(list: RecentSearch[], entry: RecentSearch): RecentSearch[] {
  const clean = { ...entry, query: entry.query.trim() };
  if (!clean.query && clean.categoryId === null) return list;
  return [clean, ...list.filter((r) => !sameSearch(r, clean))].slice(0, RECENT_SEARCHES_MAX);
}
