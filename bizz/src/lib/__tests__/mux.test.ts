import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';

import { toVideoEvent, verifyMuxSignature } from '../../../supabase/functions/_shared/mux.ts';

const SECRET = 'whsec_test';
const sign = (body: string, t: number, secret = SECRET) => `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;

test('verifyMuxSignature: accepts a fresh, correctly signed body', async () => {
  const body = JSON.stringify({ type: 'video.asset.ready' });
  const now = 1_800_000_000;
  assert.equal(await verifyMuxSignature(sign(body, now), body, SECRET, now * 1000), true);
  assert.equal(await verifyMuxSignature(sign(body, now - 200), body, SECRET, now * 1000), true);
});

test('verifyMuxSignature: refuses a wrong secret, a changed body, an old timestamp, a missing header', async () => {
  const body = '{"a":1}';
  const now = 1_800_000_000;
  assert.equal(await verifyMuxSignature(sign(body, now, 'other'), body, SECRET, now * 1000), false);
  assert.equal(await verifyMuxSignature(sign(body, now), '{"a":2}', SECRET, now * 1000), false);
  assert.equal(await verifyMuxSignature(sign(body, now - 301), body, SECRET, now * 1000), false);
  assert.equal(await verifyMuxSignature(null, body, SECRET, now * 1000), false);
  assert.equal(await verifyMuxSignature('v1=abc', body, SECRET, now * 1000), false);
  assert.equal(await verifyMuxSignature(sign(body, now), body, '', now * 1000), false);
});

test('toVideoEvent: upload turned into an asset', () => {
  assert.deepEqual(toVideoEvent({ type: 'video.upload.asset_created', data: { id: 'up1', asset_id: 'as1' } }), {
    uploadId: 'up1',
    assetId: 'as1',
    playbackId: null,
    state: 'processing',
    duration: null,
    error: null,
    deleteAsset: false,
  });
});

test('toVideoEvent: asset ready keeps the public playback id and the duration', () => {
  const event = toVideoEvent({ type: 'video.asset.ready', data: { id: 'as1', upload_id: 'up1', duration: 31.5, playback_ids: [{ id: 'signed1', policy: 'signed' }, { id: 'pb1', policy: 'public' }] } });
  assert.equal(event?.state, 'ready');
  assert.equal(event?.playbackId, 'pb1');
  assert.equal(event?.duration, 31.5);
  assert.equal(event?.uploadId, 'up1');
});

test('toVideoEvent: a video longer than the limit is refused and deleted', () => {
  const event = toVideoEvent({ type: 'video.asset.ready', data: { id: 'as1', upload_id: 'up1', duration: 75, playback_ids: [{ id: 'pb1', policy: 'public' }] } });
  assert.equal(event?.state, 'errored');
  assert.equal(event?.error, 'too_long');
  assert.equal(event?.deleteAsset, true);
  // just over 60 s because of container rounding: accepted
  assert.equal(toVideoEvent({ type: 'video.asset.ready', data: { id: 'as1', duration: 60.9, playback_ids: [{ id: 'pb1', policy: 'public' }] } })?.state, 'ready');
});

test('toVideoEvent: failures', () => {
  assert.equal(toVideoEvent({ type: 'video.asset.errored', data: { id: 'as1', upload_id: 'up1', errors: { messages: ['bad input'] } } })?.error, 'bad input');
  assert.equal(toVideoEvent({ type: 'video.upload.cancelled', data: { id: 'up1' } })?.state, 'errored');
  assert.equal(toVideoEvent({ type: 'video.asset.ready', data: { id: 'as1', duration: 10, playback_ids: [] } })?.error, 'no_playback_id');
});

test('toVideoEvent: ignores what the app does not use', () => {
  assert.equal(toVideoEvent({ type: 'video.asset.static_renditions.ready', data: { id: 'as1' } }), null);
  assert.equal(toVideoEvent({ type: 'video.asset.ready', data: {} }), null);
  assert.equal(toVideoEvent(null), null);
  assert.equal(toVideoEvent('nope'), null);
});
