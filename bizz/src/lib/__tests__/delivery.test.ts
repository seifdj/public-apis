import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanDeliveryNote, cleanPaymentMethods, defaultDeliveryDraft, deliveryReach, draftFromShop, formatEuros, hasHandover, toDeliveryPatch, togglePaymentMethod, handoverVoice } from '../delivery.ts';

const none = { delivery_fee_cents: null, delivery_free_from_cents: null, delivery_delay: null };

test('draftFromShop / toDeliveryPatch: round trip', () => {
  const shop = { pickup: false, delivery_km: 20, ships: true, delivery_note: 'Le samedi', delivery_fee_cents: 300, delivery_free_from_cents: 3000, delivery_delay: '48h' };
  assert.deepEqual(toDeliveryPatch(draftFromShop(shop)), shop);
  const free = { ...shop, delivery_fee_cents: 0, delivery_free_from_cents: null };
  assert.deepEqual(toDeliveryPatch(draftFromShop(free)), free);
  assert.deepEqual(toDeliveryPatch(defaultDeliveryDraft), { pickup: true, delivery_km: null, ships: false, delivery_note: null, ...none });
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

test('toDeliveryPatch: cost, delay and note are dropped when nothing is delivered or sent', () => {
  const draft = { ...defaultDeliveryDraft, note: 'Le samedi', fee: 'paid' as const, feeCents: 300, freeFromCents: 3000, delay: '24h' as const };
  assert.deepEqual(toDeliveryPatch(draft), { pickup: true, delivery_km: null, ships: false, delivery_note: null, ...none });
  assert.deepEqual(toDeliveryPatch({ ...draft, ships: true }), {
    pickup: true,
    delivery_km: null,
    ships: true,
    delivery_note: 'Le samedi',
    delivery_fee_cents: 300,
    delivery_free_from_cents: 3000,
    delivery_delay: '24h',
  });
});

test('toDeliveryPatch: fee modes and bounds', () => {
  const base = { ...defaultDeliveryDraft, local: true };
  assert.equal(toDeliveryPatch({ ...base, fee: 'free', feeCents: 500, freeFromCents: 3000 }).delivery_fee_cents, 0);
  assert.equal(toDeliveryPatch({ ...base, fee: 'free', freeFromCents: 3000 }).delivery_free_from_cents, null);
  assert.equal(toDeliveryPatch({ ...base, fee: 'paid', feeCents: null }).delivery_fee_cents, null);
  assert.equal(toDeliveryPatch({ ...base, fee: 'paid', feeCents: 0 }).delivery_fee_cents, null);
  assert.equal(toDeliveryPatch({ ...base, fee: 'paid', freeFromCents: 50 }).delivery_free_from_cents, null);
  assert.equal(toDeliveryPatch({ ...base, fee: 'unset', feeCents: 300 }).delivery_fee_cents, null);
});

test('draftFromShop: an unknown delay is ignored; "free from" alone means paid', () => {
  const shop = { pickup: true, delivery_km: 10, ships: false, delivery_note: null, delivery_fee_cents: null, delivery_free_from_cents: 2500, delivery_delay: 'someday' };
  const draft = draftFromShop(shop);
  assert.equal(draft.delay, null);
  assert.equal(draft.fee, 'paid');
  assert.equal(draft.freeFromCents, 2500);
});

test('payment methods: known ones, once, in a fixed order', () => {
  assert.deepEqual(cleanPaymentMethods(['paypal', 'bitcoin', 'cash', 'cash']), ['cash', 'paypal']);
  assert.deepEqual(cleanPaymentMethods(null), []);
  assert.deepEqual(togglePaymentMethod(['cash'], 'wero'), ['cash', 'wero']);
  assert.deepEqual(togglePaymentMethod(['cash', 'wero'], 'cash'), ['wero']);
});

test('formatEuros', () => {
  assert.equal(formatEuros(300), '3 €');
  assert.equal(formatEuros(350), '3,50 €');
  assert.equal(formatEuros(3005), '30,05 €');
});

test('handoverVoice: only a shop of services alone is spoken to as a service', () => {
  assert.equal(handoverVoice(['service']), 'service');
  assert.equal(handoverVoice(['service', 'rental']), 'goods');
  assert.equal(handoverVoice(['object', 'service']), 'goods');
  assert.equal(handoverVoice(['creation']), 'goods');
  assert.equal(handoverVoice([]), 'goods');
  assert.equal(handoverVoice(null), 'goods');
});
