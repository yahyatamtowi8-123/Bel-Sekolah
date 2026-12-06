export interface SyncSignalEvaluationInput {
  signalUpdatedBy: string | null | undefined;
  signalLastUpdatedMs: number;
  ownDeviceId: string;
  lastProcessedSignalMs: number;
}

/**
 * Prevents self-echo loops by ignoring sync signals emitted by the current
 * browser tab/session, while accepting newer signals from other devices or tabs.
 */
export function shouldProcessSyncSignal(
  input: SyncSignalEvaluationInput
): boolean {
  const emitter = (input.signalUpdatedBy ?? '').trim();
  if (!emitter) return false;
  if (emitter === input.ownDeviceId) return false;
  if (!Number.isFinite(input.signalLastUpdatedMs) || input.signalLastUpdatedMs <= 0) {
    return false;
  }
  return input.signalLastUpdatedMs > input.lastProcessedSignalMs;
}

/**
 * Detects whether a fetch response from /.netlify/functions/* actually
 * returned a JSON API payload vs a Vite SPA HTML fallback when Netlify CLI
 * is not running locally.
 */
export function isJsonApiResponse(
  contentType: string | null | undefined,
  statusCode: number
): boolean {
  if (statusCode === 204) return false;
  if (!contentType) return false;
  return contentType.toLowerCase().includes('application/json');
}

/**
 * Advances local lastSyncTime monotonically using server timestamps from Cloud SQL.
 */
export function resolveNextSyncTimestamp(
  currentIso: string | null,
  serverTimeIso: string | null | undefined
): string | null {
  if (!serverTimeIso) return currentIso;
  const nextMs = Date.parse(serverTimeIso);
  if (!Number.isFinite(nextMs)) return currentIso;
  if (!currentIso) return new Date(nextMs).toISOString();
  const prevMs = Date.parse(currentIso);
  if (!Number.isFinite(prevMs) || nextMs >= prevMs) {
    return new Date(nextMs).toISOString();
  }
  return currentIso;
}

/**
 * Builds a deterministic session-unique identifier per browser tab so multi-tab
 * and multi-device updates both trigger incremental Cloud SQL refreshes without
 * echoing back on the originating tab.
 */
export function createDeviceSessionId(prefix = 'dev'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`.slice(0, 64);
}
