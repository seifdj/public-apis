/**
 * « Où manger ? », the duel (2026-12-26). Two people on the road cannot decide where to eat, and one of them
 * scrolls the social networks for something tempting. Here the app shows two dishes from around them and they
 * touch the one they want more; the winner meets the next dish, and after a handful of touches one is left.
 * Choosing between two is quick where choosing among twenty is not, and it always ends on an answer.
 */

/** What a duel needs to know about a publication. */
export interface Contender {
  id: string;
  shop_id: string;
}

/** A small seeded generator, so that a round can be drawn again the same way (the screen keeps no drawn list). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The dishes of a round: in a shuffled order, one per shop (two dishes of one shop would not help to choose
 * where to go), at most `max`. A publication listed twice counts once.
 */
export function pickContenders<T extends Contender>(items: readonly T[], max: number, random: () => number): T[] {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
  }
  const shops = new Set<string>();
  const picked: T[] = [];
  for (const item of shuffled) {
    if (shops.has(item.shop_id)) continue;
    shops.add(item.shop_id);
    picked.push(item);
    if (picked.length === max) break;
  }
  return picked;
}

export interface Duel<T> {
  /** The two dishes on screen, top then bottom; null once it is decided. */
  pair: readonly [T, T] | null;
  /** The dish left at the end. */
  winner: T | null;
  /** The last dish it beat: offered as « sinon » under the winner. */
  runnerUp: T | null;
  /** The dishes still to come. */
  queue: readonly T[];
  /** Choices made, and choices a whole round takes. */
  played: number;
  total: number;
}

/** The start of a round. Nothing to choose from: null. A single dish wins without a duel. */
export function startDuel<T>(contenders: readonly T[]): Duel<T> | null {
  const [first, second, ...rest] = contenders;
  if (!first) return null;
  if (!second) return { pair: null, winner: first, runnerUp: null, queue: [], played: 0, total: 0 };
  return { pair: [first, second], winner: null, runnerUp: null, queue: rest, played: 0, total: contenders.length - 1 };
}

/** One touch: the dish of that side stays where it is, the other one leaves and the next takes its place. */
export function choose<T>(duel: Duel<T>, side: 0 | 1): Duel<T> {
  if (!duel.pair) return duel;
  const kept = duel.pair[side];
  const beaten = duel.pair[side === 0 ? 1 : 0];
  const [next, ...queue] = duel.queue;
  const played = duel.played + 1;
  if (!next) return { ...duel, pair: null, winner: kept, runnerUp: beaten, queue: [], played };
  return { ...duel, pair: side === 0 ? [kept, next] : [next, kept], runnerUp: beaten, queue, played };
}
