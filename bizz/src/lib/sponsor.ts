/** How long a shop stays put forward, in words: « 2 j 4 h », « 18 h », « 35 min ». Rounded down, never « 0 ». */
export function remaining(endsAt: string, now = Date.now()): string {
  const minutes = Math.max(1, Math.floor((new Date(endsAt).getTime() - now) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  const rest = hours - days * 24;
  return rest > 0 ? `${days} j ${rest} h` : `${days} j`;
}

/** Share of the time already used, from 0 to 1 (the bar of the seller's card). */
export function elapsedShare(startsAt: string, endsAt: string, now = Date.now()): number {
  const start = new Date(startsAt).getTime();
  const end = new Date(endsAt).getTime();
  if (!(end > start)) return 1;
  return Math.min(1, Math.max(0, (now - start) / (end - start)));
}
