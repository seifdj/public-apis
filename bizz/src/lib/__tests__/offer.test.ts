import assert from 'node:assert/strict';
import { test } from 'node:test';

import { categoriesForTypes, cleanOfferTypes, formTypes, groupsOfTypes, OFFER_TYPES, toggleOfferType } from '../offer.ts';

test('cleanOfferTypes: known ones, once, in the server order', () => {
  assert.deepEqual(cleanOfferTypes(['rental', 'object', 'rental', 'other']), ['object', 'rental']);
  assert.deepEqual(cleanOfferTypes(null), []);
});

test('toggleOfferType', () => {
  assert.deepEqual(toggleOfferType([], 'service'), ['service']);
  assert.deepEqual(toggleOfferType(['service'], 'object'), ['object', 'service']);
  assert.deepEqual(toggleOfferType(['object', 'service'], 'object'), ['service']);
});

test('formTypes: the shop types, plus the current type of a post being edited', () => {
  assert.deepEqual(formTypes(['service']), ['service']);
  assert.deepEqual(formTypes(['service'], 'service'), ['service']);
  assert.deepEqual(formTypes(['service'], 'rental'), ['service', 'rental']);
  assert.deepEqual(formTypes([], 'object'), [...OFFER_TYPES]);
  assert.deepEqual(formTypes(undefined), [...OFFER_TYPES]);
});

test('groupsOfTypes: the sides a shop is on', () => {
  assert.deepEqual(groupsOfTypes(['service']), ['services']);
  assert.deepEqual(groupsOfTypes(['rental']), ['services']);
  assert.deepEqual(groupsOfTypes(['creation']), ['objects']);
  assert.deepEqual(groupsOfTypes(['object', 'rental']), ['objects', 'services']);
  assert.deepEqual(groupsOfTypes([]), []);
});

const sided = [
  { id: 1, slug: 'fashion', sides: ['objects'] },
  { id: 2, slug: 'hair', sides: ['services'] },
  { id: 3, slug: 'beauty', sides: ['objects', 'services'] },
];
const slugs = (list: { slug: string }[]) => list.map((c) => c.slug);

test('categoriesForTypes: a shop of services is offered the categories of services, and those on both sides', () => {
  assert.deepEqual(slugs(categoriesForTypes(sided, ['service'])), ['hair', 'beauty']);
  assert.deepEqual(slugs(categoriesForTypes(sided, ['object', 'creation'])), ['fashion', 'beauty']);
});

test('categoriesForTypes: a shop on both sides, or whose offer is not known, is offered everything', () => {
  assert.deepEqual(slugs(categoriesForTypes(sided, ['object', 'service'])), ['fashion', 'hair', 'beauty']);
  assert.deepEqual(slugs(categoriesForTypes(sided, [])), ['fashion', 'hair', 'beauty']);
});

test('categoriesForTypes: a category already chosen stays, so it can be kept or removed', () => {
  assert.deepEqual(slugs(categoriesForTypes(sided, ['service'], [1])), ['fashion', 'hair', 'beauty']);
  assert.deepEqual(slugs(categoriesForTypes(sided, ['service'], [null])), ['hair', 'beauty']);
});
