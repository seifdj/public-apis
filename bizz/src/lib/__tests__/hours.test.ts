import assert from 'node:assert/strict';
import { test } from 'node:test';

import { draftFromHours, formatDay, formatTime, HALF_HOURS, hoursFromDraft, openState, parisDateIn, parisNow, parseHours, pauseState } from '../hours.ts';

// 2026-12-24 is a Thursday. Paris is UTC+1 in winter, UTC+2 in summer.
const at = (iso: string) => new Date(iso);
const shop = { mon: ['09:00', '19:00'], tue: ['09:00', '19:00'], thu: ['09:00', '12:30'], sat: ['18:00', '01:00'] } as const;

test('parisNow: the day and the time are those of Paris, whatever the phone says', () => {
  assert.deepEqual(parisNow(at('2026-12-24T10:15:00Z')), { day: 'thu', minutes: 11 * 60 + 15, date: '2026-12-24' });
  assert.deepEqual(parisNow(at('2026-12-24T23:30:00Z')), { day: 'fri', minutes: 30, date: '2026-12-25' });
  assert.deepEqual(parisNow(at('2026-07-01T10:00:00Z')), { day: 'wed', minutes: 12 * 60, date: '2026-07-01' });
});

test('parseHours: keeps the days that are well formed, null when nothing is said', () => {
  assert.deepEqual(parseHours({ mon: ['09:00', '19:00'], tue: ['9h', '19h'], wed: ['10:00', '10:00'], xyz: ['09:00', '19:00'] }), { mon: ['09:00', '19:00'] });
  assert.equal(parseHours({}), null);
  assert.equal(parseHours(null), null);
  assert.equal(parseHours('09:00'), null);
});

test('openState: open, with the closing time', () => {
  assert.deepEqual(openState(shop, at('2026-12-24T09:00:00Z')), { open: true, at: '12:30', when: null });
});

test('openState: closed before opening, it opens today', () => {
  assert.deepEqual(openState(shop, at('2026-12-24T06:00:00Z')), { open: false, at: '09:00', when: 'today' });
});

test('openState: closed after closing, the next open day is named', () => {
  assert.deepEqual(openState(shop, at('2026-12-24T13:00:00Z')), { open: false, at: '18:00', when: 'sat' });
  assert.deepEqual(openState({ thu: ['09:00', '12:00'], fri: ['10:00', '12:00'] }, at('2026-12-24T13:00:00Z')), { open: false, at: '10:00', when: 'tomorrow' });
});

test('openState: a closing time after midnight keeps the shop open into the next day', () => {
  assert.deepEqual(openState(shop, at('2026-12-26T22:00:00Z')), { open: true, at: '01:00', when: null });
  assert.deepEqual(openState(shop, at('2026-12-26T23:30:00Z')), { open: true, at: '01:00', when: null });
  assert.deepEqual(openState(shop, at('2026-12-27T00:30:00Z')), { open: false, at: '09:00', when: 'tomorrow' });
});

test('openState: a shop open one day a week opens again that same day next week', () => {
  assert.deepEqual(openState({ thu: ['09:00', '12:00'] }, at('2026-12-24T13:00:00Z')), { open: false, at: '09:00', when: 'thu' });
  assert.deepEqual(openState({}, at('2026-12-24T13:00:00Z')), { open: false, at: null, when: null });
});

test('pauseState: paused until the day of return, in Paris', () => {
  assert.deepEqual(pauseState(null, null), { paused: false, backOn: null });
  assert.deepEqual(pauseState('2026-12-20T10:00:00Z', null, at('2027-06-01T10:00:00Z')), { paused: true, backOn: null });
  assert.deepEqual(pauseState('2026-12-20T10:00:00Z', '2026-12-31', at('2026-12-30T22:59:00Z')), { paused: true, backOn: '2026-12-31' });
  assert.deepEqual(pauseState('2026-12-20T10:00:00Z', '2026-12-31', at('2026-12-30T23:00:00Z')), { paused: false, backOn: null });
});

test('parisDateIn: a week later, in Paris', () => {
  assert.equal(parisDateIn(7, at('2026-12-24T23:30:00Z')), '2027-01-01');
});

test('formatTime and the half hours', () => {
  assert.equal(formatDay('2026-12-31'), '31 décembre');
  assert.equal(formatTime('09:30'), '9\u00A0h\u00A030');
  assert.equal(formatTime('19:00'), '19\u00A0h');
  assert.equal(HALF_HOURS.length, 48);
  assert.deepEqual([HALF_HOURS[0], HALF_HOURS[1], HALF_HOURS[47]], ['00:00', '00:30', '23:30']);
});

test('the form: closed days are not written, a week with no open day is « not said »', () => {
  const draft = draftFromHours({ mon: ['10:00', '18:00'] });
  assert.deepEqual(draft.mon, { open: true, from: '10:00', to: '18:00' });
  assert.deepEqual(draft.tue, { open: false, from: '09:00', to: '19:00' });
  assert.deepEqual(hoursFromDraft(draft), { mon: ['10:00', '18:00'] });
  assert.equal(hoursFromDraft(draftFromHours(null)), null);
});
