import assert from 'node:assert/strict';
import { test } from 'node:test';

import { replySpeed } from '../replyTime.ts';

test('replySpeed: the hour, a few hours, the day, then nothing', () => {
  assert.equal(replySpeed(null), null);
  assert.equal(replySpeed(undefined), null);
  assert.equal(replySpeed(0), 'hour');
  assert.equal(replySpeed(60), 'hour');
  assert.equal(replySpeed(61), 'hours');
  assert.equal(replySpeed(180), 'hours');
  assert.equal(replySpeed(181), 'day');
  assert.equal(replySpeed(1440), 'day');
  assert.equal(replySpeed(1441), null);
  assert.equal(replySpeed(-5), null);
});
