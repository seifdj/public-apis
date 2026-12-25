import assert from 'node:assert/strict';
import { test } from 'node:test';

import { groupByKind, isMeal, matchMood, type MoodDish } from '../mood.ts';

let n = 0;
const dish = (family: string, kind: string | null, euros: number | null, extra: Partial<MoodDish> = {}): MoodDish => ({
  id: `d${(n += 1)}`,
  shop_id: `s${n}`,
  price_cents: euros === null ? null : euros * 100,
  price_mode: 'fixed',
  distance_km: 5,
  family,
  kind,
  ...extra,
});

const burger = dish('snack', 'snack-burgers', 12);
const tacos = dish('snack', 'snack-tacos', 8);
const sandwich = dish('snack', 'snack-sandwich', 6);
const french = dish('restaurant', 'restaurant-french', 18);
const brunch = dish('restaurant', 'restaurant-brunch', 22);
const cookie = dish('food', 'food-cookies', 4);
const room = dish('restaurant', 'restaurant-groups', 300);
const onQuote = dish('snack', 'snack-pizza', null, { price_mode: 'on_quote' });
const all = [burger, tacos, sandwich, french, brunch, cookie, room, onQuote];
const ids = (list: MoodDish[]) => list.map((d) => d.id).sort();

test('a room to hire or a dish on quote is not a meal to have now', () => {
  assert.equal(isMeal(room), false);
  assert.equal(isMeal(onQuote), false);
  assert.equal(isMeal(burger), true);
});

test('very hungry and in a hurry: the snacks that fill, within the budget', () => {
  assert.deepEqual(ids(matchMood(all, { hunger: 'big', pace: 'fast', budget: 'any' }).dishes), ids([burger, tacos]));
  assert.deepEqual(ids(matchMood(all, { hunger: 'big', pace: 'fast', budget: 'low' }).dishes), ids([tacos]));
  assert.deepEqual(ids(matchMood(all, { hunger: 'big', pace: 'fast', budget: 'mid' }).dishes), ids([burger]));
});

test('a small hunger: a sandwich or a pastry on the go, a brunch at a table', () => {
  assert.deepEqual(ids(matchMood(all, { hunger: 'small', pace: 'fast', budget: 'any' }).dishes), ids([sandwich, cookie]));
  assert.deepEqual(ids(matchMood(all, { hunger: 'small', pace: 'seated', budget: 'any' }).dishes), ids([brunch]));
});

test('when nothing fits, the budget is dropped first, then the pace, then the hunger', () => {
  // seated and very hungry under 10 €: nothing; the restaurant at 18 € is offered, and the screen says so
  const budget = matchMood(all, { hunger: 'big', pace: 'seated', budget: 'low' });
  assert.deepEqual(ids(budget.dishes), ids([french]));
  assert.equal(budget.relaxed, 'budget');
  const pace = matchMood([burger, tacos], { hunger: 'big', pace: 'seated', budget: 'low' });
  assert.deepEqual(ids(pace.dishes), ids([burger, tacos]));
  assert.equal(pace.relaxed, 'pace');
  const everything = matchMood([burger, room], { hunger: 'small', pace: 'seated', budget: 'low' });
  assert.deepEqual(ids(everything.dishes), ids([burger]));
  assert.equal(everything.relaxed, 'all');
  assert.equal(matchMood([room], { hunger: 'big', pace: 'fast', budget: 'any' }).dishes.length, 0);
});

test('kinds: the one most shops make first, then the closest; the closest dish first inside', () => {
  const far = dish('snack', 'snack-tacos', 9, { distance_km: 12 });
  const close = dish('snack', 'snack-tacos', 9, { distance_km: 2 });
  const pizza = dish('snack', 'snack-pizza', 11, { distance_km: 1 });
  const plain = dish('traiteur', null, 10, { distance_km: 3 });
  const groups = groupByKind([far, burger, close, pizza, plain]);
  assert.deepEqual(
    groups.map((g) => g.key),
    ['snack-tacos', 'snack-pizza', 'traiteur', 'snack-burgers'],
  );
  assert.equal(groups[0]!.shops, 2);
  assert.deepEqual(
    groups[0]!.dishes.map((d) => d.id),
    [close.id, far.id],
  );
});
