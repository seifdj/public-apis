import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanDeliveryNote, defaultDeliveryDraft, deliveryReach, draftFromShop, hasHandover, toDeliveryPatch } from '../delivery.ts';

test('draftFromShop / toDeliveryPatch: round trip', () => {
  const shop = { pickup: false, delivery_km: 20, ships: true, delivery_note: 'Gratuit dès 30 €' };
  assert.deepEqual(toDeliveryPatch(draftFromShop(shop)), shop);
  assert.deepEqual(toDeliveryPatch(defaultDeliveryDraft), { pickup: true, delivery_km: null, ships: false, delivery_note: null });
});

test('toDeliveryPatch: the radius is dropped when local delivery is off, and kept within bounds', () => {
  assert.equal(toDeliveryPatch({ ...defaultDeliveryDraft, local: false, km: 30 }).delivery_km, null);
  assert.equal(toDeliveryPatch({ ...defaultDeliveryDraft, local: true, km: 30 }).delivery_km, 30);
  assert.equal(toDeliveryPatch({ ...defaultDeliveryDraft, local: true, km: 0 }).delivery_km, 1);
  assert.equal(toDeliveryPatch({ ...defaultDeliveryDraft, local: true, km: 999 }).delivery_km, 200);
});

test('hasHandover: at least one way', () => {
  assert.equal(hasHandover({ pickup: false, local: false, ships: false }), false);
  assert.equal(hasHandover({ pickup: false, local: true, ships: false }), true);
  assert.equal(hasHandover({ pickup: false, local: false, ships: true }), true);
});

test('cleanDeliveryNote: trimmed, single spaces, 80 characters at most', () => {
  assert.equal(cleanDeliveryNote('   '), null);
  assert.equal(cleanDeliveryNote('  Gratuit   dès\n30 €  '), 'Gratuit dès 30 €');
  assert.equal(cleanDeliveryNote('x'.repeat(200))?.length, 80);
});

test('deliveryReach: local within the radius, parcel otherwise', () => {
  assert.equal(deliveryReach({ delivery_km: 10, ships: false }, 4.2), 'local');
  assert.equal(deliveryReach({ delivery_km: 10, ships: false }, 10), 'local');
  assert.equal(deliveryReach({ delivery_km: 10, ships: false }, 12), null);
  assert.equal(deliveryReach({ delivery_km: 10, ships: true }, 12), 'ships');
  assert.equal(deliveryReach({ delivery_km: 10, ships: true }, 3), 'local');
  assert.equal(deliveryReach({ delivery_km: 10, ships: false }, null), null);
  assert.equal(deliveryReach({ delivery_km: null, ships: true }, undefined), 'ships');
  assert.equal(deliveryReach({ delivery_km: null, ships: false }, 0), null);
});
