import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Category } from '../database.types.ts';
import { describeCategory, subcategoriesOf } from '../subcategories.ts';
import { emptyFilters, mergeFilters } from '../../store/search.ts';

const cat = (id: number, parent_id: number | null, sort_order: number, label = `c${id}`): Category => ({
  id,
  parent_id,
  sort_order,
  label,
  slug: label,
  icon: 'box',
  is_active: true,
  audience: false,
  sides: ['objects', 'services'],
});
const all = [cat(10, 4, 2, 'Survêtements'), cat(11, 4, 1, 'Baskets'), cat(12, 3, 1, 'Tresses')];

test('subcategoriesOf keeps the children of the category, in their order', () => {
  assert.deepEqual(
    subcategoriesOf(all, 4).map((c) => c.label),
    ['Baskets', 'Survêtements'],
  );
  assert.deepEqual(subcategoriesOf(all, null), []);
  assert.deepEqual(subcategoriesOf(all, 99), []);
});

test('describeCategory joins what is known', () => {
  assert.equal(describeCategory('Mode et sneakers', 'Baskets', 'Homme'), 'Mode et sneakers · Baskets · Homme');
  assert.equal(describeCategory('Coiffure et barbier', undefined, undefined), 'Coiffure et barbier');
  assert.equal(describeCategory(undefined, undefined, undefined), undefined);
});

const fashion = { ...emptyFilters, categoryId: 4, subcategoryId: 11, audience: 'men' as const };

test('mergeFilters: a new category drops the details of the old one', () => {
  assert.deepEqual(mergeFilters(fashion, { categoryId: 3 }), { ...fashion, categoryId: 3, subcategoryId: null, audience: null });
  assert.deepEqual(mergeFilters(fashion, { categoryId: null }), { ...fashion, categoryId: null, subcategoryId: null, audience: null });
  // the filters sheet sends the whole object
  assert.deepEqual(mergeFilters(fashion, { ...fashion, categoryId: 3 }), { ...fashion, categoryId: 3, subcategoryId: null, audience: null });
});

test('mergeFilters keeps them while the category stays, and keeps what a change sets', () => {
  assert.deepEqual(mergeFilters(fashion, { sort: 'recent' }), { ...fashion, sort: 'recent' });
  assert.deepEqual(mergeFilters(emptyFilters, { categoryId: 4, subcategoryId: 11 }), { ...emptyFilters, categoryId: 4, subcategoryId: 11 });
});
