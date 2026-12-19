import assert from 'node:assert/strict';
import test from 'node:test';
import {
  hashPassword,
  hashVerificationToken,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from '../src/lib/local/crypto.ts';

test('hashPassword and verifyPassword validate scrypt hashes safely', () => {
  const hash = hashPassword('Techmithra@2026');
  assert.equal(verifyPassword('Techmithra@2026', hash), true);
  assert.equal(verifyPassword('WrongPassword', hash), false);
});

test('signSessionToken and verifySessionToken reject tampered tokens', () => {
  const token = signSessionToken({ userId: 'u-123', email: 'owner@shop.in' });
  const verified = verifySessionToken(token);
  assert.deepEqual(verified, { userId: 'u-123', email: 'owner@shop.in' });
  assert.equal(verifySessionToken(`${token}tampered`), null);
});

test('hashVerificationToken is deterministic SHA-256 hex', () => {
  const h1 = hashVerificationToken('abc123');
  const h2 = hashVerificationToken('abc123');
  assert.equal(h1, h2);
  assert.equal(h1.length, 64);
});
