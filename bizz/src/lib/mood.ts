/**
 * « Où manger ? », by mood (2026-12-26). Two people on the road do not know what they want: pizza, burger, a
 * restaurant, a snack? Three quick questions (how hungry, how fast, how much) are easier to answer than « what
 * do you want », and the answers say which kinds of food fit, among what is really cooked around them.
 */
export type Hunger = 'small' | 'big';
export type Pace = 'fast' | 'seated';
export type Budget = 'low' | 'mid' | 'any';
export interface Mood {
  hunger: Hunger;
  pace: Pace;
  budget: Budget;
}

/** What the questions need to know about a dish. `kind` is its sub-category (« snack-burgers »), `family` its category (« snack »). */
export interface MoodDish {
  id: string;
  shop_id: string;
  price_cents: number | null;
  price_mode: 'fixed' | 'on_quote';
  distance_km: number | null;
  family: string;
  kind: string | null;
}

/** « Moins de 10 € », « 10 à 20 € ». */
export const BUDGET_LOW_CENTS = 1000;
export const BUDGET_MID_CENTS = 2000;

/** Not a meal to have now: a room to hire, a buffet or a cake to order. */
const NOT_A_MEAL = new Set(['restaurant-groups', 'traiteur-buffet', 'food-cakes', 'food-sweet-table']);
/** What one eats when one is not very hungry. */
const SMALL = new Set(['snack-sandwich', 'restaurant-brunch', 'food-cookies', 'food-viennoiserie', 'food-oriental', 'food-chocolate']);

const hungerOf = (dish: MoodDish): Hunger => (SMALL.has(dish.kind ?? '') || (dish.family === 'food' && !dish.kind) ? 'small' : 'big');
/** A restaurant is where one sits down; a snack, a caterer's dish or a pastry is taken away. */
const paceOf = (dish: MoodDish): Pace => (dish.family === 'restaurant' ? 'seated' : 'fast');
const inBudget = (dish: MoodDish, budget: Budget): boolean =>
  budget === 'any' || (dish.price_cents !== null && (budget === 'low' ? dish.price_cents < BUDGET_LOW_CENTS : dish.price_cents >= BUDGET_LOW_CENTS && dish.price_cents <= BUDGET_MID_CENTS));

/** A dish one can go and eat: it has a price, and it is a meal. */
export const isMeal = (dish: MoodDish): boolean => dish.price_mode === 'fixed' && dish.price_cents !== null && !NOT_A_MEAL.has(dish.kind ?? '');

/** What was given up to find something: nothing, the budget, the pace too, or everything (any meal around). */
export type Relaxed = 'none' | 'budget' | 'pace' | 'all';

/**
 * The dishes that fit a mood. When nothing fits, the least important answer is dropped first (the budget, then
 * the pace, then the hunger) rather than leaving two hungry people with an empty screen; `relaxed` says which.
 */
export function matchMood<T extends MoodDish>(dishes: readonly T[], mood: Mood): { dishes: T[]; relaxed: Relaxed } {
  const meals = dishes.filter(isMeal);
  const hungry = meals.filter((d) => hungerOf(d) === mood.hunger);
  const paced = hungry.filter((d) => paceOf(d) === mood.pace);
  const priced = paced.filter((d) => inBudget(d, mood.budget));
  if (priced.length > 0) return { dishes: priced, relaxed: 'none' };
  if (paced.length > 0) return { dishes: paced, relaxed: 'budget' };
  if (hungry.length > 0) return { dishes: hungry, relaxed: 'pace' };
  return { dishes: meals, relaxed: 'all' };
}

export interface KindGroup<T> {
  /** The sub-category, or the category for a dish that has none. */
  key: string;
  dishes: T[];
  /** How many shops make it. */
  shops: number;
}

const near = (d: MoodDish) => d.distance_km ?? Number.POSITIVE_INFINITY;

/**
 * The dishes by kind (« Tacos et wraps », « Burgers »…), the kind that the most shops make first, the closest
 * one first among equals; inside a kind, the closest dish first.
 */
export function groupByKind<T extends MoodDish>(dishes: readonly T[]): KindGroup<T>[] {
  const groups = new Map<string, T[]>();
  for (const dish of dishes) {
    const key = dish.kind ?? dish.family;
    groups.set(key, [...(groups.get(key) ?? []), dish]);
  }
  return [...groups.entries()]
    .map(([key, list]) => ({ key, dishes: [...list].sort((a, b) => near(a) - near(b)), shops: new Set(list.map((d) => d.shop_id)).size }))
    .sort((a, b) => b.shops - a.shops || near(a.dishes[0]!) - near(b.dishes[0]!) || a.key.localeCompare(b.key));
}
