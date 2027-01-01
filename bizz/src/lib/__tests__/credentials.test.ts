import assert from 'node:assert/strict';
import { test } from 'node:test';

import { authProblem, cleanEmail, isValidEmail, passwordProblem } from '../credentials.ts';

test('cleanEmail: as the server stores it', () => {
  assert.equal(cleanEmail('  Lina.Coiffure@Gmail.com '), 'lina.coiffure@gmail.com');
});

test('isValidEmail: catches a typo, does not judge an address', () => {
  for (const ok of ['lina@gmail.com', ' Lina@Gmail.com ', 'a.b+c@sous.domaine.fr']) assert.equal(isValidEmail(ok), true, ok);
  for (const bad of ['', 'lina', 'lina@', 'lina@gmail', '@gmail.com', 'lina @gmail.com', 'lina@gmail.c']) assert.equal(isValidEmail(bad), false, bad);
});

test('passwordProblem: 8 characters, no space at the ends', () => {
  assert.equal(passwordProblem('1234567'), 'short');
  assert.equal(passwordProblem('12345678'), null);
  assert.equal(passwordProblem(' motdepasse'), 'spaces');
  assert.equal(passwordProblem('mot de passe'), null);
});

test('authProblem: reads the code the server gives', () => {
  assert.equal(authProblem({ code: 'invalid_credentials', message: 'Invalid login credentials' }), 'invalid_credentials');
  assert.equal(authProblem({ code: 'email_not_confirmed' }), 'email_not_confirmed');
  assert.equal(authProblem({ code: 'user_already_exists' }), 'email_exists');
  assert.equal(authProblem({ code: 'email_address_invalid' }), 'email_invalid');
  assert.equal(authProblem({ code: 'email_address_not_authorized' }), 'email_not_open');
  assert.equal(authProblem({ code: 'over_email_send_rate_limit' }), 'too_many');
  assert.equal(authProblem({ code: 'weak_password' }), 'weak_password');
  assert.equal(authProblem({ code: 'same_password' }), 'same_password');
  assert.equal(authProblem({ code: 'flow_state_expired' }), 'link_expired');
});

test('authProblem: falls back on the message, then on « unknown »', () => {
  assert.equal(authProblem(new Error('Invalid login credentials')), 'invalid_credentials');
  assert.equal(authProblem(new Error('Email not confirmed')), 'email_not_confirmed');
  assert.equal(authProblem({ message: 'User already registered' }), 'email_exists');
  assert.equal(authProblem({ status: 429, message: 'Too many requests' }), 'too_many');
  assert.equal(authProblem({ message: 'both auth code and code verifier should be non-empty' }), 'link_expired');
  assert.equal(authProblem(new Error('Network request failed')), 'unknown');
  assert.equal(authProblem(null), 'unknown');
});
