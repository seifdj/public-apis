/** How fast a shop usually answers, from `shops.reply_minutes` (median over 30 days, null below 3 requests). */
export type ReplySpeed = 'hour' | 'hours' | 'day';

/** Within the hour, within three hours, within the day; slower than that (or not known yet), nothing is shown. */
export function replySpeed(minutes: number | null | undefined): ReplySpeed | null {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes) || minutes < 0) return null;
  if (minutes <= 60) return 'hour';
  if (minutes <= 180) return 'hours';
  if (minutes <= 1440) return 'day';
  return null;
}
