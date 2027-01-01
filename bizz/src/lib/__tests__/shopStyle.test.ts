import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  AMBIENCE_KEYS,
  AMBIENCES,
  DEFAULT_STYLE,
  FREE_COLORS,
  ambienceIsPlus,
  ambienceOf,
  applyAmbience,
  effectiveLook,
  freeVersion,
  isPlusActive,
  parseStyle,
  plusFeatures,
  plusState,
  toStyleJson,
} from '../shopStyle.ts';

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
  const all = plusFeatures('fuchsia', {
    color2: 'soleil',
    backdrop: 'confetti',
    frame: 'flower',
    font: 'script',
    grid: 2,
    pinned: [A, B],
    tags: ['local', 'eco'],
    banner: 'Promo',
    coverZoom: true,
    header: 'centered',
    paper: 'cream',
    cards: 'polaroid',
    review: C,
  });
  assert.deepEqual(all, ['color', 'color2', 'backdrop', 'frame', 'font', 'header', 'paper', 'cards', 'pinned', 'tags', 'banner', 'coverZoom', 'review']);
  // square cards are free, like the rounded ones
  assert.deepEqual(plusFeatures('rose', { ...DEFAULT_STYLE, cards: 'square' }), []);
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
    header: 'tall' as const,
    paper: 'tint' as const,
    cards: 'relief' as const,
    review: C,
  };
  const free = freeVersion('fuchsia', style);
  assert.equal(free.color, 'orange');
  assert.deepEqual(plusFeatures(free.color, free.style), []);
  assert.deepEqual(free.style.pinned, [A]);
  assert.equal(free.style.backdrop, 'tint');
  assert.equal(free.style.grid, 2);
  assert.deepEqual([free.style.header, free.style.paper, free.style.cards, free.style.review], ['classic', 'white', 'rounded', null]);
  assert.equal(freeVersion('rose', { ...style, cards: 'square' }).style.cards, 'square');
  assert.equal(freeVersion('rose', { ...style, grid: 3 }).style.grid, 3);
  const future = new Date(Date.now() + 86400000).toISOString();
  const past = new Date(Date.now() - 1000).toISOString();
  assert.equal(effectiveLook('fuchsia', toStyleJson(style), future).style.font, 'poster');
  assert.equal(effectiveLook('fuchsia', toStyleJson(style), past).style.font, 'default');
  assert.equal(effectiveLook('nope', {}, null).color, 'orange');
  assert.ok(isPlusActive(future) && !isPlusActive(past) && !isPlusActive(null));
});

test('new settings survive a round trip; a look saved before them reads as the default', () => {
  const s = parseStyle({ header: 'centered', paper: 'cream', cards: 'polaroid', frame: 'arch', backdrop: 'grid', review: A });
  assert.deepEqual([s.header, s.paper, s.cards, s.frame, s.backdrop, s.review], ['centered', 'cream', 'polaroid', 'arch', 'grid', A]);
  assert.deepEqual(parseStyle(toStyleJson(s)), s);
  const old = parseStyle({ backdrop: 'tint', frame: 'circle', font: 'default', grid: 2, pinned: [], tags: [] });
  assert.deepEqual([old.header, old.paper, old.cards, old.review], ['classic', 'white', 'rounded', null]);
  assert.equal(parseStyle({ header: 'sideways', paper: 'black', cards: 'round', review: 'nope' }).header, 'classic');
});

test('ambiences: a whole look in one tap, the content of the page untouched', () => {
  // three are free from end to end, the others need Bizz+ to be shown
  assert.deepEqual(
    AMBIENCE_KEYS.filter((k) => !ambienceIsPlus(k)),
    ['clair', 'pastel', 'pop'],
  );
  for (const k of AMBIENCE_KEYS.filter((x) => !ambienceIsPlus(x))) assert.ok((FREE_COLORS as readonly string[]).includes(AMBIENCES[k].color), k);
  const mine = { ...DEFAULT_STYLE, pinned: [A], tags: ['local' as const], banner: 'Promo', grid: 3 as const, review: B, coverZoom: true };
  const { color, style } = applyAmbience('atelier', mine);
  assert.equal(color, 'sable');
  assert.deepEqual([style.paper, style.cards, style.font, style.frame], ['cream', 'polaroid', 'chic', 'sticker']);
  assert.deepEqual([style.pinned, style.tags, style.banner, style.grid, style.review, style.coverZoom], [[A], ['local'], 'Promo', 3, B, true]);
  // each ambience is recognised, and no two are the same look
  for (const k of AMBIENCE_KEYS) assert.equal(ambienceOf(AMBIENCES[k].color, applyAmbience(k, mine).style), k);
  assert.equal(ambienceOf(color, { ...style, font: 'retro' }), null);
  assert.equal(ambienceOf('citron', DEFAULT_STYLE), 'clair');
});

test('plusState: running, stopped, or never had it', () => {
  const now = Date.parse('2026-12-24T12:00:00Z');
  assert.equal(plusState(null, now), 'none');
  assert.equal(plusState('2027-01-24T00:00:00Z', now), 'active');
  assert.equal(plusState('2026-12-01T00:00:00Z', now), 'ended');
  // a shop whose Bizz+ stopped shows the standard shop and keeps its look
  const look = effectiveLook('fuchsia', { paper: 'cream', header: 'centered' }, '2026-12-01T00:00:00Z');
  assert.deepEqual([look.plus, look.color, look.style.paper, look.style.header], [false, 'orange', 'white', 'classic']);
});
