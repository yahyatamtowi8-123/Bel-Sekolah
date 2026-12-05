import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIRESTORE_FREE_TIER_LIMITS,
  buildFirestoreConsoleUpgradeUrl,
  buildFirestoreConsoleUsageUrl,
  buildFirestoreQuotaNotice,
  buildSchoolAccountSyncSignature,
  classifyFirestoreQuotaMetric,
  createQuotaCircuitBreaker,
  formatPacificResetCountdown,
  getPacificDateKey,
  getTimeUntilPacificMidnightMs,
  hashPayloadFingerprint,
  isFirestoreQuotaError,
  type QuotaStorageAdapter,
} from './firestoreQuotaGuard';
import type { SchoolAccount } from '../types/bell';

function makeAccount(overrides: Partial<SchoolAccount> = {}): SchoolAccount {
  return {
    id: 'school-1',
    username: 'sman1jakarta',
    schoolName: 'SMAN 1 Jakarta',
    npsn: '20100001',
    email: 'admin@sman1.sch.id',
    phone: '081234567890',
    passwordHash: 'hash_abc123',
    status: 'approved',
    role: 'school_admin',
    proStatus: 'none',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

test('isFirestoreQuotaError detects Firebase quota limit messages and classifies metric accurately', () => {
  const writeErr = new Error(
    "FirebaseError: [code=resource-exhausted]: Quota limit exceeded. Cause - Quota exceeded for quota metric 'Free daily write units per project (free tier database)'"
  );
  const readErr = new Error(
    "FirebaseError: [code=resource-exhausted]: Quota exceeded for quota metric 'Free daily read units per project (free tier database)'"
  );
  assert.equal(isFirestoreQuotaError(writeErr), true);
  assert.equal(classifyFirestoreQuotaMetric(writeErr), 'write');
  assert.equal(isFirestoreQuotaError(readErr), true);
  assert.equal(classifyFirestoreQuotaMetric(readErr), 'read');

  assert.equal(
    isFirestoreQuotaError({ code: 'resource-exhausted', message: 'Quota exceeded' }),
    true
  );
  assert.equal(
    isFirestoreQuotaError(new Error('permission-denied: Missing or insufficient permissions')),
    false
  );
  assert.equal(isFirestoreQuotaError(null), false);
});

test('buildSchoolAccountSyncSignature ignores updatedAt and createdAt to prevent snapshot write loops', () => {
  const before = makeAccount({
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    proPaymentProofDataUrl: 'data:image/png;base64,' + 'A'.repeat(200),
  });
  const afterServerRoundTrip = makeAccount({
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-05T10:49:49.368Z',
    proPaymentProofDataUrl: 'data:image/png;base64,' + 'A'.repeat(200),
  });
  assert.equal(
    buildSchoolAccountSyncSignature(before),
    buildSchoolAccountSyncSignature(afterServerRoundTrip)
  );

  const proActivated = makeAccount({
    updatedAt: '2026-12-05T10:49:49.368Z',
    proStatus: 'active',
    proActivatedAt: '2026-12-05T10:50:00.000Z',
    proExpiresAt: '2027-01-05T10:50:00.000Z',
  });
  assert.notEqual(
    buildSchoolAccountSyncSignature(before),
    buildSchoolAccountSyncSignature(proActivated)
  );
});

test('hashPayloadFingerprint is key-order invariant and sensitive to content changes', () => {
  const a = hashPayloadFingerprint({ z: 1, a: { c: 3, b: 2 } });
  const b = hashPayloadFingerprint({ a: { b: 2, c: 3 }, z: 1 });
  const c = hashPayloadFingerprint({ a: { b: 2, c: 4 }, z: 1 });
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test('createQuotaCircuitBreaker blocks same Pacific day with metric context and auto-resets on next Pacific day', () => {
  const map = new Map<string, string>();
  const storage: QuotaStorageAdapter = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => {
      map.delete(k);
    },
  };

  const breaker = createQuotaCircuitBreaker('test_quota_key', storage);
  const day1 = Date.parse('2026-12-05T18:00:00.000Z'); // 10:00 PST on 2026-12-05
  const laterSameDay = Date.parse('2026-12-06T07:30:00.000Z'); // 23:30 PST on 2026-12-05
  const nextPacificDay = Date.parse('2026-12-06T08:05:00.000Z'); // 00:05 PST on 2026-12-06

  assert.equal(getPacificDateKey(day1), '2026-12-05');
  assert.equal(getPacificDateKey(laterSameDay), '2026-12-05');
  assert.equal(getPacificDateKey(nextPacificDay), '2026-12-06');

  assert.equal(breaker.isBlocked(day1), false);
  breaker.trip(day1, 'write', 'Free daily write units exceeded');
  assert.equal(breaker.isBlocked(day1), true);
  assert.equal(breaker.getState(day1)?.blockedMetric, 'write');
  assert.equal(breaker.isBlocked(laterSameDay), true);
  assert.equal(breaker.isBlocked(nextPacificDay), false);
  assert.equal(breaker.getState(nextPacificDay), null);

  breaker.trip(nextPacificDay, 'read');
  assert.equal(breaker.isBlocked(nextPacificDay), true);
  assert.equal(breaker.getState(nextPacificDay)?.blockedMetric, 'read');
  breaker.clear();
  assert.equal(breaker.isBlocked(nextPacificDay), false);
});

test('Pacific midnight countdown calculates remaining time accurately until 00:00 America/Los_Angeles', () => {
  // 2026-12-05T18:00:00Z == 10:00:00 PST (14 hours until 00:00 PST on 2026-12-06T08:00:00Z)
  const sampleMs = Date.parse('2026-12-05T18:00:00.000Z');
  const remaining = getTimeUntilPacificMidnightMs(sampleMs);
  assert.equal(remaining, 14 * 3600 * 1000);

  const formatted = formatPacificResetCountdown(sampleMs);
  assert.equal(formatted.hours, 14);
  assert.equal(formatted.minutes, 0);
  assert.equal(formatted.seconds, 0);
  assert.equal(formatted.formatted, '14j 00m 00d');
  assert.equal(formatted.wibResetClock, '15:00 WIB');
});

test('buildFirestoreQuotaNotice and URLs reflect official Enterprise free tier limits', () => {
  assert.equal(FIRESTORE_FREE_TIER_LIMITS.dailyReadUnits, 50_000);
  assert.equal(FIRESTORE_FREE_TIER_LIMITS.dailyWriteUnits, 40_000);
  assert.equal(FIRESTORE_FREE_TIER_LIMITS.dailyRealtimeUpdateUnits, 50_000);

  const notice = buildFirestoreQuotaNotice();
  const expectedUpgradeUrl = buildFirestoreConsoleUpgradeUrl();
  const expectedUsageUrl = buildFirestoreConsoleUsageUrl();
  assert.ok(notice.includes('Pacific'));
  assert.ok(notice.includes(expectedUpgradeUrl));
  assert.ok(expectedUsageUrl.endsWith('/usage'));
});
