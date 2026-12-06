import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanOfferTypes, formTypes, OFFER_TYPES, toggleOfferType } from '../offer.ts';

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
