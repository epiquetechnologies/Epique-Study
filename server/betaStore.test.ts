import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  BETA_CODE_HASHES,
  createBetaStore,
  GUEST_TRIAL_MS,
  hashBetaCode,
} from './betaStore';

test('BETA_CODE_HASHES contains exactly 50 unique SHA-256 hashes', () => {
  assert.equal(BETA_CODE_HASHES.length, 50);
  const unique = new Set(BETA_CODE_HASHES);
  assert.equal(unique.size, 50);
  for (const h of BETA_CODE_HASHES) {
    assert.match(h, /^[a-f0-9]{64}$/);
  }
});

test('createBetaStore enforces strictly one-time code redemption and signs tokens', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'epique-beta-test-'));
  try {
    const sampleCode = 'EPQ-TEST-9999';
    const store = createBetaStore({
      dataDir: tmpDir,
      validHashes: [hashBetaCode(sampleCode)],
      signingSecret: 'test-signing-secret-1234567890abcd',
    });

    const invalidFormat = store.redeemCode('BADCODE');
    assert.equal(invalidFormat.ok, false);

    const unknownCode = store.redeemCode('EPQ-AAAA-BBBB');
    assert.equal(unknownCode.ok, false);
    if (!unknownCode.ok) assert.equal(unknownCode.status, 403);

    const first = store.redeemCode('epq-test-9999', 'guest_abc');
    assert.equal(first.ok, true);
    if (first.ok) {
      assert.ok(first.betaToken.includes('.'));
      const verified = store.verifyToken(first.betaToken);
      assert.ok(verified);
      assert.equal(verified?.codeHash, hashBetaCode(sampleCode));
    }

    // Second attempt with the exact same code must fail with 409 Conflict
    const second = store.redeemCode(sampleCode);
    assert.equal(second.ok, false);
    if (!second.ok) assert.equal(second.status, 409);

    // Persisted store instance also remembers redemption
    const reloadedStore = createBetaStore({
      dataDir: tmpDir,
      validHashes: [hashBetaCode(sampleCode)],
      signingSecret: 'test-signing-secret-1234567890abcd',
    });
    const third = reloadedStore.redeemCode(sampleCode);
    assert.equal(third.ok, false);
    if (!third.ok) assert.equal(third.status, 409);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('checkRateLimit enforces 5-min guest trial expiration and smart rate limits', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'epique-beta-limit-'));
  try {
    const sampleCode = 'EPQ-TRIL-2222';
    const store = createBetaStore({
      dataDir: tmpDir,
      validHashes: [hashBetaCode(sampleCode)],
      signingSecret: 'test-signing-secret-1234567890abcd',
    });

    const missingAuth = store.checkRateLimit({});
    assert.equal(missingAuth.allowed, false);
    assert.equal(missingAuth.code, 'BETA_REQUIRED');

    const redeemed = store.redeemCode(sampleCode);
    assert.equal(redeemed.ok, true);
    if (!redeemed.ok) return;

    const withinTrial = store.checkRateLimit({
      betaToken: redeemed.betaToken,
      now: redeemed.trialStartedAt + 60_000,
    });
    assert.equal(withinTrial.allowed, true);

    const expiredTrial = store.checkRateLimit({
      betaToken: redeemed.betaToken,
      now: redeemed.trialStartedAt + GUEST_TRIAL_MS + 1000,
    });
    assert.equal(expiredTrial.allowed, false);
    assert.equal(expiredTrial.code, 'GUEST_TRIAL_EXPIRED');

    // Once signed in with Google (userUid), trial expiry no longer locks them out
    const signedInAfterTrial = store.checkRateLimit({
      betaToken: redeemed.betaToken,
      userUid: 'firebaseUserUid12345',
      now: redeemed.trialStartedAt + GUEST_TRIAL_MS + 1000,
    });
    assert.equal(signedInAfterTrial.allowed, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
