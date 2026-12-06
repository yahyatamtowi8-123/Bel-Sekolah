import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDeviceSessionId,
  isJsonApiResponse,
  resolveNextSyncTimestamp,
  shouldProcessSyncSignal,
} from './hybridSyncLogic';

test('shouldProcessSyncSignal prevents self-echo loops and accepts remote device updates', () => {
  const ownId = 'dev_tab_1';

  // Same device/tab signal must be ignored
  assert.equal(
    shouldProcessSyncSignal({
      signalUpdatedBy: ownId,
      signalLastUpdatedMs: 2000,
      ownDeviceId: ownId,
      lastProcessedSignalMs: 1000,
    }),
    false
  );

  // Older or equal signal timestamp ignored
  assert.equal(
    shouldProcessSyncSignal({
      signalUpdatedBy: 'dev_tab_2',
      signalLastUpdatedMs: 1000,
      ownDeviceId: ownId,
      lastProcessedSignalMs: 1000,
    }),
    false
  );

  // Newer signal from another device accepted
  assert.equal(
    shouldProcessSyncSignal({
      signalUpdatedBy: 'dev_tab_2',
      signalLastUpdatedMs: 2500,
      ownDeviceId: ownId,
      lastProcessedSignalMs: 1000,
    }),
    true
  );

  // Missing emitter or zero timestamp ignored
  assert.equal(
    shouldProcessSyncSignal({
      signalUpdatedBy: '',
      signalLastUpdatedMs: 2500,
      ownDeviceId: ownId,
      lastProcessedSignalMs: 1000,
    }),
    false
  );
});

test('isJsonApiResponse distinguishes JSON lambdas from HTML Vite SPA fallbacks', () => {
  assert.equal(isJsonApiResponse('application/json; charset=utf-8', 200), true);
  assert.equal(isJsonApiResponse('application/json', 503), true);
  assert.equal(isJsonApiResponse('text/html; charset=utf-8', 200), false);
  assert.equal(isJsonApiResponse(null, 200), false);
  assert.equal(isJsonApiResponse('application/json', 204), false);
});

test('resolveNextSyncTimestamp advances monotonically', () => {
  const t1 = '2026-12-06T04:00:00.000Z';
  const t2 = '2026-12-06T04:05:00.000Z';
  assert.equal(resolveNextSyncTimestamp(null, t1), t1);
  assert.equal(resolveNextSyncTimestamp(t1, t2), t2);
  assert.equal(resolveNextSyncTimestamp(t2, t1), t2);
  assert.equal(resolveNextSyncTimestamp(t2, 'invalid'), t2);
});

test('createDeviceSessionId creates unique bounded identifiers', () => {
  const a = createDeviceSessionId('school');
  const b = createDeviceSessionId('school');
  assert.ok(a.startsWith('school_'));
  assert.ok(a.length <= 64);
  assert.notEqual(a, b);
});
