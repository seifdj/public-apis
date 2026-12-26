import assert from 'node:assert/strict';
import { test } from 'node:test';

import { elapsedShare, remaining } from '../sponsor.ts';

const NOW = Date.parse('2026-12-25T12:00:00Z');
const at = (iso: string) => iso;

test('remaining: minutes, hours, then days and hours, rounded down', () => {
  assert.equal(remaining(at('2026-12-25T12:35:20Z'), NOW), '35 min');
  assert.equal(remaining(at('2026-12-25T12:00:10Z'), NOW), '1 min');
  assert.equal(remaining(at('2026-12-26T06:59:00Z'), NOW), '18 h');
  assert.equal(remaining(at('2026-12-27T16:30:00Z'), NOW), '2 j 4 h');
  assert.equal(remaining(at('2026-12-28T12:00:00Z'), NOW), '3 j');
  // already over: never « 0 » nor a negative time
  assert.equal(remaining(at('2026-12-25T11:00:00Z'), NOW), '1 min');
});

test('elapsedShare: from 0 to 1', () => {
  assert.equal(elapsedShare('2026-12-25T06:00:00Z', '2026-12-26T06:00:00Z', NOW), 0.25);
  assert.equal(elapsedShare('2026-12-25T13:00:00Z', '2026-12-26T13:00:00Z', NOW), 0);
  assert.equal(elapsedShare('2026-12-24T00:00:00Z', '2026-12-25T00:00:00Z', NOW), 1);
  assert.equal(elapsedShare('2026-12-25T00:00:00Z', '2026-12-25T00:00:00Z', NOW), 1);
});
