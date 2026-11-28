import assert from 'node:assert/strict';
import { test } from 'node:test';

import { decodeJwtClaims, staffClaims, staffClaimsOutdated } from '../jwt.ts';

const token = (payload: unknown) => `h.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.s`;

test('decodeJwtClaims reads the payload, accents included', () => {
  assert.deepEqual(decodeJwtClaims(token({ sub: 'u1', name: 'Zoé' })), { sub: 'u1', name: 'Zoé' });
});

test('decodeJwtClaims returns null for anything that is not a token', () => {
  assert.equal(decodeJwtClaims(null), null);
  assert.equal(decodeJwtClaims('not a token'), null);
  assert.equal(decodeJwtClaims('a.%%%.c'), null);
  assert.equal(decodeJwtClaims(token([1, 2])), null);
});

test('staffClaims reads the rights written by the auth hook', () => {
  assert.deepEqual(staffClaims(token({ app_metadata: { is_moderator: true, is_admin: false, mod_scope: 'department', mod_zone: '69' } })), { isModerator: true, isAdmin: false, scope: 'department', zone: '69' });
  assert.deepEqual(staffClaims(token({})), { isModerator: false, isAdmin: false, scope: '', zone: '' });
  assert.deepEqual(staffClaims(undefined), { isModerator: false, isAdmin: false, scope: '', zone: '' });
});

test('staffClaimsOutdated spots a token older than a change of rights', () => {
  const none = { is_moderator: false, is_admin: false, moderation_scope: null, moderation_zone: null };
  assert.equal(staffClaimsOutdated(staffClaims(token({})), none), false);
  assert.equal(staffClaimsOutdated(staffClaims(token({})), { ...none, is_moderator: true, moderation_scope: 'all' }), true);
  const mod = staffClaims(token({ app_metadata: { is_moderator: true, mod_scope: 'department', mod_zone: '69' } }));
  assert.equal(staffClaimsOutdated(mod, { is_moderator: true, is_admin: false, moderation_scope: 'department', moderation_zone: '69' }), false);
  assert.equal(staffClaimsOutdated(mod, { is_moderator: true, is_admin: false, moderation_scope: 'department', moderation_zone: '75' }), true);
  assert.equal(staffClaimsOutdated(mod, none), true);
});
