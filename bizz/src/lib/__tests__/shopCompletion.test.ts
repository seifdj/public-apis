import assert from 'node:assert/strict';
import { test } from 'node:test';

import { shopCompletion } from '../shopCompletion.ts';

const empty = { avatar_url: null, bio: null, cover_url: null, instagram: null, snapchat: null, tiktok: null, whatsapp: null, payment_methods: null, specialties: null };
const full = { avatar_url: 'https://x/a.jpg', bio: 'Gâteaux sur commande', cover_url: 'https://x/c.jpg', instagram: 'sweet', snapchat: null, tiktok: null, whatsapp: null, payment_methods: ['cash'], specialties: [21] };

test('shopCompletion: an empty shop misses everything, in the order it is suggested', () => {
  assert.deepEqual(shopCompletion(empty), { percent: 0, missing: ['avatar', 'article', 'specialties', 'bio', 'cover', 'links', 'payment'] });
});

test('shopCompletion: a full shop is at 100 %', () => {
  assert.deepEqual(shopCompletion(full, false, true), { percent: 100, missing: [] });
});

test('shopCompletion: one thing missing out of seven is 86 %', () => {
  assert.deepEqual(shopCompletion({ ...full, cover_url: null }, false, true), { percent: 86, missing: ['cover'] });
  assert.deepEqual(shopCompletion({ ...full, payment_methods: [] }, false, true), { percent: 86, missing: ['payment'] });
  assert.deepEqual(shopCompletion({ ...full, specialties: [] }, false, true), { percent: 86, missing: ['specialties'] });
});

test('shopCompletion: any network counts, the website too; blanks do not', () => {
  assert.deepEqual(shopCompletion({ ...full, instagram: null, whatsapp: '0612345678' }, false, true).missing, []);
  assert.deepEqual(shopCompletion({ ...full, instagram: '  ' }, false, true).missing, ['links']);
  assert.deepEqual(shopCompletion({ ...full, instagram: null }, true, true).missing, []);
  assert.deepEqual(shopCompletion({ ...full, bio: '   ' }, false, true).missing, ['bio']);
});

test('shopCompletion: a page with every field filled but nothing to see is not complete', () => {
  assert.deepEqual(shopCompletion(full), { percent: 86, missing: ['article'] });
  assert.deepEqual(shopCompletion(full, false, true), { percent: 100, missing: [] });
});
