import assert from 'node:assert/strict';
import { test } from 'node:test';

import { listingDate } from '../listingDate.ts';

const words = { today: 'Aujourd’hui', yesterday: 'Hier' };
const now = new Date(2026, 11, 6, 15, 0); // 6 Dec 2026, 15:00 local time

test('listingDate: today and yesterday with the time', () => {
  assert.equal(listingDate(new Date(2026, 11, 6, 14, 32).toISOString(), words, now), 'Aujourd’hui, 14:32');
  assert.equal(listingDate(new Date(2026, 11, 6, 0, 0).toISOString(), words, now), 'Aujourd’hui, 00:00');
  assert.equal(listingDate(new Date(2026, 11, 5, 9, 10).toISOString(), words, now), 'Hier, 09:10');
  assert.equal(listingDate(new Date(2026, 11, 5, 0, 0).toISOString(), words, now), 'Hier, 00:00');
});

test('listingDate: older dates show the day, with the year when it is not this year', () => {
  assert.equal(listingDate(new Date(2026, 11, 4, 23, 59).toISOString(), words, now), '4 déc.');
  assert.equal(listingDate(new Date(2025, 10, 20, 12, 0).toISOString(), words, now), '20 nov. 2025');
});

test('listingDate: yesterday across a month boundary', () => {
  const first = new Date(2026, 11, 1, 8, 0);
  assert.equal(listingDate(new Date(2026, 10, 30, 18, 45).toISOString(), words, first), 'Hier, 18:45');
});
