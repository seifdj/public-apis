/**
 * Opening hours and pause of a shop (0061). Everything is read in the time of Paris, where the shops are:
 * a client on holiday abroad still sees whether the shop is open over there.
 */
export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Day = (typeof DAYS)[number];

/** Opening and closing time, « HH:MM ». A closing time before the opening time is after midnight. */
export type DayHours = readonly [string, string];
export type WeekHours = Partial<Record<Day, DayHours>>;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The times a seller picks from: every half hour of the day. */
export const HALF_HOURS: readonly string[] = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 === 0 ? '00' : '30'}`);

export const minutesOf = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** « 09:30 » -> « 9 h 30 », « 19:00 » -> « 19 h ». */
export function formatTime(time: string): string {
  const [h, m] = [Number(time.slice(0, 2)), time.slice(3, 5)];
  return m === '00' ? `${h}\u00A0h` : `${h}\u00A0h\u00A0${m}`;
}

/** Reads what the server stored. Anything malformed is dropped; a week without any day is « not said » (null). */
export function parseHours(raw: unknown): WeekHours | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const week: WeekHours = {};
  for (const day of DAYS) {
    const value = (raw as Record<string, unknown>)[day];
    if (Array.isArray(value) && value.length === 2 && typeof value[0] === 'string' && typeof value[1] === 'string' && TIME.test(value[0]) && TIME.test(value[1]) && value[0] !== value[1]) {
      week[day] = [value[0], value[1]];
    }
  }
  return Object.keys(week).length > 0 ? week : null;
}

const PARIS = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', minute: '2-digit', year: 'numeric', month: '2-digit', day: '2-digit', hourCycle: 'h23' });
const WEEKDAYS: Record<string, Day> = { Mon: 'mon', Tue: 'tue', Wed: 'wed', Thu: 'thu', Fri: 'fri', Sat: 'sat', Sun: 'sun' };

/** The day of the week, the minutes since midnight and the date (« 2026-12-24 ») in Paris at that instant. */
export function parisNow(now: Date = new Date()): { day: Day; minutes: number; date: string } {
  const parts = Object.fromEntries(PARIS.formatToParts(now).map((p) => [p.type, p.value]));
  return { day: WEEKDAYS[parts.weekday!]!, minutes: Number(parts.hour) * 60 + Number(parts.minute), date: `${parts.year}-${parts.month}-${parts.day}` };
}

export interface OpenState {
  open: boolean;
  /** Open: when it closes. Closed: when it opens next. Null: it never opens (no day listed). */
  at: string | null;
  /** Closed: the day it opens next. */
  when: 'today' | 'tomorrow' | Day | null;
}

/** Is the shop open at that instant, and until when, or from when? */
export function openState(week: WeekHours, now: Date = new Date()): OpenState {
  const { day, minutes } = parisNow(now);
  const index = DAYS.indexOf(day);
  const today = week[day];
  const yesterday = week[DAYS[(index + 6) % 7]!];
  // still open from last night (18:00 to 01:00, and it is 00:30)
  if (yesterday && minutesOf(yesterday[1]) < minutesOf(yesterday[0]) && minutes < minutesOf(yesterday[1])) return { open: true, at: yesterday[1], when: null };
  if (today) {
    const [from, to] = [minutesOf(today[0]), minutesOf(today[1])];
    if (minutes >= from && (to < from || minutes < to)) return { open: true, at: today[1], when: null };
    if (minutes < from) return { open: false, at: today[0], when: 'today' };
  }
  for (let ahead = 1; ahead <= 7; ahead++) {
    const next = DAYS[(index + ahead) % 7]!;
    const hours = week[next];
    if (hours) return { open: false, at: hours[0], when: ahead === 1 ? 'tomorrow' : next };
  }
  return { open: false, at: null, when: null };
}

/** Is the shop paused at that instant? The pause ends by itself on the day of return (Paris). */
export function pauseState(pausedAt: string | null | undefined, backOn: string | null | undefined, now: Date = new Date()): { paused: boolean; backOn: string | null } {
  if (!pausedAt) return { paused: false, backOn: null };
  if (backOn && parisNow(now).date >= backOn) return { paused: false, backOn: null };
  return { paused: true, backOn: backOn ?? null };
}

/** The date in Paris, that many days after that instant: « 2026-12-31 ». */
export function parisDateIn(days: number, now: Date = new Date()): string {
  return parisNow(new Date(now.getTime() + days * 24 * 60 * 60 * 1000)).date;
}

const DAY_MONTH = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' });

/** « 2026-12-31 » -> « 31 décembre ». Read at noon, so that no time zone moves the day. */
export const formatDay = (date: string): string => DAY_MONTH.format(new Date(`${date}T12:00:00`));

/** One line per day of the form: open or not, and its two times (kept while the day is closed). */
export type HoursDraft = Record<Day, { open: boolean; from: string; to: string }>;

export function draftFromHours(week: WeekHours | null): HoursDraft {
  return Object.fromEntries(DAYS.map((day) => [day, { open: !!week?.[day], from: week?.[day]?.[0] ?? '09:00', to: week?.[day]?.[1] ?? '19:00' }])) as HoursDraft;
}

/** What is written to the shop: the open days only, null when none is. A day whose two times are equal is left out. */
export function hoursFromDraft(draft: HoursDraft): WeekHours | null {
  const week: WeekHours = {};
  for (const day of DAYS) if (draft[day].open && draft[day].from !== draft[day].to) week[day] = [draft[day].from, draft[day].to];
  return Object.keys(week).length > 0 ? week : null;
}
