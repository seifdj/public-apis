/**
 * Date of a listing as classifieds sites show it: « Aujourd’hui, 14:32 », « Hier, 09:10 », then « 3 déc. ».
 * No import (tested with plain Node): the words come from the caller.
 */
const timeFormat = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });
const dayFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });
const dayYearFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

export function listingDate(iso: string, words: { today: string; yesterday: string }, now = new Date()): string {
  const date = new Date(iso);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();
  const t = date.getTime();
  if (t >= startOfToday) return `${words.today}, ${timeFormat.format(date)}`;
  if (t >= startOfYesterday) return `${words.yesterday}, ${timeFormat.format(date)}`;
  return date.getFullYear() === now.getFullYear() ? dayFormat.format(date) : dayYearFormat.format(date);
}
