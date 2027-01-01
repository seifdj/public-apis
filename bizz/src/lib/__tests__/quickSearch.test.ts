import assert from 'node:assert/strict';
import { test } from 'node:test';

import { quickPatch, quickQuestionCount, quickQuestions } from '../quickSearch.ts';

const cat = (id: number, slug: string, label: string, parent_id: number | null = null, sort_order = id) => ({ id, slug, label, parent_id, sort_order });
const categories = [
  cat(1, 'food', 'Pâtisserie et douceurs'),
  cat(21, 'traiteur', 'Plats et traiteur'),
  cat(43, 'snack', 'Snack et fast-food'),
  cat(44, 'restaurant', 'Restaurants'),
  cat(4, 'fashion', 'Mode et sneakers'),
];
const subcategories = [
  cat(58, 'snack-tacos', 'Tacos et wraps', 43, 2),
  cat(57, 'snack-burgers', 'Burgers', 43, 1),
  cat(68, 'restaurant-brunch', 'Brunch', 44),
  cat(45, 'food-cakes', "Gâteaux d'anniversaire", 1),
  cat(86, 'fashion-sneakers', 'Baskets', 4),
  cat(87, 'fashion-shoes', 'Chaussures', 4),
];

test('quickSearch: « Où manger ? » asks the kind, what exactly, and how, in that order', () => {
  const questions = quickQuestions('eat', categories, subcategories, {});
  assert.deepEqual(
    questions.map((q) => q.id),
    ['kind', 'detail', 'how'],
  );
  assert.deepEqual(
    questions[0]!.options.map((o) => o.label),
    ['Snack et fast-food', 'Restaurants', 'Plats et traiteur'],
  );
  assert.deepEqual(
    questions[1]!.options.map((o) => o.key),
    ['any', 'snack-burgers', 'snack-tacos'],
  );
  assert.deepEqual(
    questions[2]!.options.map((o) => o.key),
    ['any', 'delivery', 'store'],
  );
  assert.equal(quickQuestionCount('eat', categories, subcategories), 3);
});

test('quickSearch: with nothing answered, the first kind and « peu importe » everywhere', () => {
  assert.deepEqual(quickPatch('eat', categories, subcategories, {}), { categoryId: 43, subcategoryId: null, audience: null, priceMaxCents: null, deliveryOnly: false, shopKind: null });
});

test('quickSearch: the answers become search filters', () => {
  assert.deepEqual(quickPatch('eat', categories, subcategories, { kind: 'snack', detail: 'snack-tacos', how: 'delivery' }), {
    categoryId: 43,
    subcategoryId: 58,
    audience: null,
    priceMaxCents: null,
    deliveryOnly: true,
    shopKind: null,
  });
  assert.equal(quickPatch('eat', categories, subcategories, { how: 'store' })!.shopKind, 'store');
});

test('quickSearch: changing the kind drops a detail that belongs to the other kind', () => {
  const answers = { kind: 'restaurant', detail: 'snack-tacos' };
  const detail = quickQuestions('eat', categories, subcategories, answers)[1]!;
  assert.deepEqual(
    detail.options.map((o) => o.key),
    ['any', 'restaurant-brunch'],
  );
  assert.equal(detail.selected, 'any');
  assert.deepEqual(quickPatch('eat', categories, subcategories, answers), { categoryId: 44, subcategoryId: null, audience: null, priceMaxCents: null, deliveryOnly: false, shopKind: null });
});

test('quickSearch: sneakers go straight to « Baskets », then who, budget and how', () => {
  assert.deepEqual(
    quickQuestions('sneakers', categories, subcategories, {}).map((q) => q.id),
    ['audience', 'budget', 'how'],
  );
  assert.deepEqual(quickPatch('sneakers', categories, subcategories, { audience: 'men', budget: 'max-80' }), {
    categoryId: 4,
    subcategoryId: 86,
    audience: 'men',
    priceMaxCents: 8000,
    deliveryOnly: false,
    shopKind: null,
  });
});

test('quickSearch: a kind without sub-categories has no « lequel ? » question', () => {
  assert.deepEqual(
    quickQuestions('eat', categories, subcategories, { kind: 'traiteur' }).map((q) => q.id),
    ['kind', 'how'],
  );
});

test('quickSearch: a quick search whose categories are all switched off asks nothing', () => {
  assert.deepEqual(
    quickQuestions(
      'cake',
      categories.filter((c) => c.slug !== 'food'),
      subcategories,
      {},
    ),
    [],
  );
  assert.equal(
    quickPatch(
      'cake',
      categories.filter((c) => c.slug !== 'food'),
      subcategories,
      {},
    ),
    null,
  );
});

test('quickSearch: a kind switched off is no longer offered, the next one comes first', () => {
  const left = categories.filter((c) => c.slug !== 'snack');
  assert.deepEqual(
    quickQuestions('eat', left, subcategories, {})[0]!.options.map((o) => o.key),
    ['restaurant', 'traiteur'],
  );
  assert.equal(quickPatch('eat', left, subcategories, {})!.categoryId, 44);
});
