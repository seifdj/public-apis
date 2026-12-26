import type { HistoryItem, MyDecision } from '@/features/moderation/api';
import { fr } from '@/i18n/fr';

const dayMonth = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' });
const dayMonthTime = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Is this date still ahead of us? (a suspension that is not over) */
export function isFuture(iso: string | null | undefined): boolean {
  return !!iso && new Date(iso).getTime() > Date.now();
}

export const formatDay = (iso: string) => dayMonth.format(new Date(iso));
export const formatMoment = (iso: string) => dayMonthTime.format(new Date(iso));

/** "Publication masquée", "Message rétabli"… A lifted hide is stored as unhide_post whatever was hidden. */
export function actionLabel(a: Pick<HistoryItem | MyDecision, 'action' | 'target_type'>): string {
  if (a.action === 'unhide_post' && a.target_type === 'message') return fr.moderation.actions.unhide_message;
  if (a.action === 'unhide_post' && a.target_type === 'review') return fr.moderation.actions.unhide_review;
  return fr.moderation.actions[a.action];
}
