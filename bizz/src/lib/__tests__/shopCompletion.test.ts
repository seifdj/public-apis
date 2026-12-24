import assert from 'node:assert/strict';
import { test } from 'node:test';

import { shopCompletion } from '../shopCompletion.ts';

const empty = { avatar_url: null, bio: null, cover_url: null, instagram: null, snapchat: null, tiktok: null, whatsapp: null, payment_methods: null, specialties: null };
const full = { avatar_url: 'https://x/a.jpg', bio: 'Gâteaux sur commande', cover_url: 'https://x/c.jpg', instagram: 'sweet', snapchat: null, tiktok: null, whatsapp: null, payment_methods: ['cash'], specialties: [21] };

test('shopCompletion: an empty shop misses everything, in the order it is suggested', () => {
  assert.deepEqual(shopCompletion(empty), { percent: 0, missing: ['avatar', 'specialties', 'bio', 'cover', 'links', 'payment'] });
});

test('shopCompletion: a full shop is at 100 %', () => {
  assert.deepEqual(shopCompletion(full), { percent: 100, missing: [] });
});

test('shopCompletion: one thing missing out of six is 83 %', () => {
  assert.deepEqual(shopCompletion({ ...full, cover_url: null }), { percent: 83, missing: ['cover'] });
  assert.deepEqual(shopCompletion({ ...full, payment_methods: [] }), { percent: 83, missing: ['payment'] });
  assert.deepEqual(shopCompletion({ ...full, specialties: [] }), { percent: 83, missing: ['specialties'] });
});

test('shopCompletion: any network counts, the website too; blanks do not', () => {
  assert.deepEqual(shopCompletion({ ...full, instagram: null, whatsapp: '0612345678' }).missing, []);
  assert.deepEqual(shopCompletion({ ...full, instagram: '  ' }).missing, ['links']);
  assert.deepEqual(shopCompletion({ ...full, instagram: null }, true).missing, []);
  assert.deepEqual(shopCompletion({ ...full, bio: '   ' }).missing, ['bio']);
});
