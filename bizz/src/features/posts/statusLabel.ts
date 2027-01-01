import { fr } from '@/i18n/fr';
import type { PostType } from '@/lib/database.types';

type Worded = 'available' | 'reserved' | 'sold';

/**
 * What a post's state is called, by what the post is. The three states are the same for everything, but a
 * service is never « vendu »: it is « complet », then « plus proposé ». Other states keep their one name.
 */
export function postStatusLabel<S extends string>(status: S, type: PostType | null | undefined): string | undefined {
  if (status !== 'available' && status !== 'reserved' && status !== 'sold') return undefined;
  const own = type === 'service' || type === 'rental' ? (fr.statusByType[type] as Partial<Record<Worded, string>>) : {};
  return own[status as Worded] ?? fr.status[status as Worded];
}
