import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DEFAULT_STYLE, effectiveLook, freeVersion, isPlusActive, parseStyle, plusFeatures, toStyleJson } from '../shopStyle.ts';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';

test('parseStyle: defaults, unknown values ignored, limits kept', () => {
  assert.deepEqual(parseStyle(null), DEFAULT_STYLE);
  assert.deepEqual(parseStyle({ backdrop: 'lava', frame: 1, font: 'comic', grid: 4, color2: 'noir' }), DEFAULT_STYLE);
  const s = parseStyle({ pinned: [A, A, 'x', B, C, '44444444-4444-4444-8444-444444444444'], tags: ['local', 'nope', 'handmade', 'vintage', 'eco'], banner: '  Soldes   -20 %  ', cover_zoom: true, grid: 2 });
  assert.deepEqual(s.pinned, [A, B, C]);
  assert.deepEqual(s.tags, ['handmade', 'local', 'vintage']);
  assert.equal(s.banner, 'Soldes -20 %');
  assert.equal(s.grid, 2);
  assert.equal(s.coverZoom, true);
  assert.deepEqual(parseStyle(toStyleJson(s)), s);
});

test('plusFeatures: free looks use nothing paid', () => {
  assert.deepEqual(plusFeatures('rose', { ...DEFAULT_STYLE, backdrop: 'tint', pinned: [A], tags: ['local'] }), []);
  const all = plusFeatures('fuchsia', { color2: 'soleil', backdrop: 'confetti', frame: 'flower', font: 'script', grid: 2, pinned: [A, B], tags: ['local', 'eco'], banner: 'Promo', coverZoom: true });
  assert.deepEqual(all, ['color', 'color2', 'backdrop', 'frame', 'font', 'pinned', 'tags', 'banner', 'coverZoom']);
  // the grid is free both ways (0042), two big cards by default
  assert.equal(DEFAULT_STYLE.grid, 2);
  assert.deepEqual(plusFeatures('rose', { ...DEFAULT_STYLE, grid: 3 }), []);
});

test('freeVersion and effectiveLook: Bizz+ shows everything, otherwise the free half', () => {
  const style = {
    color2: 'soleil' as const,
    backdrop: 'dots' as const,
    frame: 'sticker' as const,
    font: 'poster' as const,
    grid: 2 as const,
    pinned: [A, B],
    tags: ['local' as const, 'eco' as const],
    banner: 'Promo',
    coverZoom: true,
  };
  const free = freeVersion('fuchsia', style);
  assert.equal(free.color, 'orange');
  assert.deepEqual(plusFeatures(free.color, free.style), []);
  assert.deepEqual(free.style.pinned, [A]);
  assert.equal(free.style.backdrop, 'tint');
  assert.equal(free.style.grid, 2);
  assert.equal(freeVersion('rose', { ...style, grid: 3 }).style.grid, 3);
  const future = new Date(Date.now() + 86400000).toISOString();
  const past = new Date(Date.now() - 1000).toISOString();
  assert.equal(effectiveLook('fuchsia', toStyleJson(style), future).style.font, 'poster');
  assert.equal(effectiveLook('fuchsia', toStyleJson(style), past).style.font, 'default');
  assert.equal(effectiveLook('nope', {}, null).color, 'orange');
  assert.ok(isPlusActive(future) && !isPlusActive(past) && !isPlusActive(null));
});
