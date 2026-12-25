import assert from 'node:assert/strict';
import { test } from 'node:test';

import { choose, pickContenders, seededRandom, startDuel } from '../duel.ts';

const dish = (id: string, shop = id) => ({ id, shop_id: shop });

test('a round keeps one dish per shop, at most the number asked', () => {
  const items = [dish('a1', 'a'), dish('a2', 'a'), dish('b1', 'b'), dish('c1', 'c'), dish('d1', 'd')];
  const picked = pickContenders(items, 3, seededRandom(1));
  assert.equal(picked.length, 3);
  assert.equal(new Set(picked.map((p) => p.shop_id)).size, 3);
  assert.equal(pickContenders(items, 8, seededRandom(1)).length, 4);
});

test('the same seed draws the same round, another seed another one', () => {
  const items = Array.from({ length: 12 }, (_, i) => dish(`p${i}`));
  const ids = (seed: number) =>
    pickContenders(items, 8, seededRandom(seed))
      .map((p) => p.id)
      .join(',');
  assert.equal(ids(7), ids(7));
  assert.notEqual(ids(7), ids(8));
});

test('eight dishes are decided in seven touches, and the winner stays in its place', () => {
  const dishes = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => dish(id));
  let duel = startDuel(dishes)!;
  assert.equal(duel.total, 7);
  assert.deepEqual(
    duel.pair!.map((d) => d.id),
    ['a', 'b'],
  );
  duel = choose(duel, 1); // b wins from the bottom: it stays at the bottom, c comes on top
  assert.deepEqual(
    duel.pair!.map((d) => d.id),
    ['c', 'b'],
  );
  duel = choose(duel, 0); // c wins from the top: d comes at the bottom
  assert.deepEqual(
    duel.pair!.map((d) => d.id),
    ['c', 'd'],
  );
  for (let i = 0; i < 4; i += 1) duel = choose(duel, 0);
  assert.equal(duel.winner, null);
  assert.deepEqual(
    duel.pair!.map((d) => d.id),
    ['c', 'h'],
  );
  duel = choose(duel, 1);
  assert.equal(duel.pair, null);
  assert.equal(duel.winner!.id, 'h');
  assert.equal(duel.runnerUp!.id, 'c');
  assert.equal(duel.played, 7);
  // a touch after the end changes nothing
  assert.equal(choose(duel, 0), duel);
});

test('nothing to choose from, or a single dish', () => {
  assert.equal(startDuel([]), null);
  const alone = startDuel([dish('a')])!;
  assert.equal(alone.winner!.id, 'a');
  assert.equal(alone.pair, null);
  assert.equal(alone.total, 0);
});
