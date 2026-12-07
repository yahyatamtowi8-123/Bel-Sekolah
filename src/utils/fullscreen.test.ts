import test from 'node:test';
import assert from 'node:assert/strict';
import {
  exitDocumentFullscreen,
  isDocumentFullscreen,
  isFullscreenSupported,
  requestElementFullscreen,
  toggleAppFullscreen,
  type FullscreenDocumentLike,
  type FullscreenElementLike,
} from './fullscreen';

test('isDocumentFullscreen checks standard and webkit fullscreenElement', () => {
  const dummyEl = {} as Element;
  assert.equal(isDocumentFullscreen({ fullscreenElement: null }), false);
  assert.equal(isDocumentFullscreen({ fullscreenElement: dummyEl }), true);
  assert.equal(isDocumentFullscreen({ webkitFullscreenElement: dummyEl }), true);
});

test('isFullscreenSupported verifies request API and fullscreenEnabled flag', () => {
  const el: FullscreenElementLike = { requestFullscreen: async () => {} };
  assert.equal(
    isFullscreenSupported({ fullscreenEnabled: true }, el),
    true
  );
  assert.equal(
    isFullscreenSupported({ fullscreenEnabled: false }, el),
    false
  );
  assert.equal(isFullscreenSupported({ fullscreenEnabled: true }, {}), false);
});

test('toggleAppFullscreen requests fullscreen when inactive and exits when active', async () => {
  let active: Element | null = null;
  let requested = 0;
  let exited = 0;
  const elObj = {} as Element;

  const doc: FullscreenDocumentLike = {
    get fullscreenElement() {
      return active;
    },
    exitFullscreen: async () => {
      exited += 1;
      active = null;
    },
  };
  const target: FullscreenElementLike = {
    requestFullscreen: async () => {
      requested += 1;
      active = elObj;
    },
  };

  assert.equal(await requestElementFullscreen(doc, target), true);
  assert.equal(requested, 1);
  assert.equal(isDocumentFullscreen(doc), true);

  assert.equal(await toggleAppFullscreen(doc, target), true);
  assert.equal(exited, 1);
  assert.equal(isDocumentFullscreen(doc), false);

  assert.equal(await toggleAppFullscreen(doc, target), true);
  assert.equal(requested, 2);
  assert.equal(isDocumentFullscreen(doc), true);

  assert.equal(await exitDocumentFullscreen(doc), true);
  assert.equal(exited, 2);
  assert.equal(isDocumentFullscreen(doc), false);
});
