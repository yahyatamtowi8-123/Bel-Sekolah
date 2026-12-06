import type { SchoolAccount } from '../types/bell';

export const FIRESTORE_PACIFIC_TIMEZONE = 'America/Los_Angeles';
export const FIRESTORE_WIB_TIMEZONE = 'Asia/Jakarta';
export const FIRESTORE_DEFAULT_PROJECT_ID = 'vital-oasis-xg33w';
export const FIRESTORE_DEFAULT_DATABASE_ID =
  'ai-studio-belsekolahotomat-ca639b04-0cee-4136-8248-a7f32229d81a';

export const FIRESTORE_FREE_TIER_LIMITS = {
  dailyReadUnits: 50_000,
  readUnitSizeKiB: 4,
  dailyWriteUnits: 40_000,
  writeUnitSizeKiB: 1,
  dailyRealtimeUpdateUnits: 50_000,
  realtimeUnitSizeKiB: 4,
} as const;

export type QuotaMetricKind = 'write' | 'read' | 'unknown';
export type FirestoreQuotaMetricStatus = 'available' | 'exhausted' | 'unverified';

export interface FirestoreLiveQuotaReport {
  overallStatus:
    | 'available'
    | 'write_exhausted'
    | 'read_exhausted'
    | 'offline'
    | 'unverified';
  readStatus: FirestoreQuotaMetricStatus;
  writeStatus: FirestoreQuotaMetricStatus;
  realtimeStatus: FirestoreQuotaMetricStatus;
  checkedAtIso: string | null;
  lastWriteProbeIso: string | null;
  pacificDateKey: string;
  source: 'server_probe' | 'runtime_error' | 'persisted_block' | 'idle';
  detailMessage: string;
}

export function buildFirestoreConsoleUpgradeUrl(
  projectId: string = FIRESTORE_DEFAULT_PROJECT_ID,
  databaseId: string = FIRESTORE_DEFAULT_DATABASE_ID
): string {
  return `https://console.firebase.google.com/project/${projectId}/firestore/databases/${databaseId}/data?openUpgradeDialog=true`;
}

export function buildFirestoreConsoleUsageUrl(
  projectId: string = FIRESTORE_DEFAULT_PROJECT_ID,
  databaseId: string = FIRESTORE_DEFAULT_DATABASE_ID
): string {
  return `https://console.firebase.google.com/project/${projectId}/firestore/databases/${databaseId}/usage`;
}

export function extractErrorText(error: unknown): string {
  if (!error) return '';
  if (typeof error === 'string') return error;
  if (error instanceof Error) {
    const code =
      'code' in error && typeof (error as { code?: unknown }).code === 'string'
        ? `${(error as { code: string }).code} `
        : '';
    return `${code}${error.message}`.trim();
  }
  if (typeof error === 'object') {
    const record = error as Record<string, unknown>;
    const parts = [
      typeof record.code === 'string' ? record.code : '',
      typeof record.message === 'string' ? record.message : '',
      typeof record.error === 'string' ? record.error : '',
    ].filter(Boolean);
    if (parts.length > 0) return parts.join(' ');
    try {
      return JSON.stringify(error);
    } catch {
      return String(error);
    }
  }
  return String(error);
}

export function isFirestoreQuotaError(error: unknown): boolean {
  const msg = extractErrorText(error).toLowerCase();
  if (!msg) return false;
  return (
    msg.includes('resource-exhausted') ||
    msg.includes('quota limit exceeded') ||
    msg.includes('quota exceeded') ||
    msg.includes('free daily write units') ||
    msg.includes('free daily read units')
  );
}

export function classifyFirestoreQuotaMetric(error: unknown): QuotaMetricKind {
  const msg = extractErrorText(error).toLowerCase();
  if (!msg) return 'unknown';
  if (msg.includes('free daily read units') || msg.includes('read units')) {
    return 'read';
  }
  if (msg.includes('free daily write units') || msg.includes('write units')) {
    return 'write';
  }
  return 'unknown';
}

export function getPacificDateKey(nowMs: number = Date.now()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: FIRESTORE_PACIFIC_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(nowMs));
    const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${y}-${m}-${d}`;
  } catch {
    return new Date(nowMs).toISOString().slice(0, 10);
  }
}

function getPacificTimeParts(nowMs: number): {
  dateKey: string;
  hour: number;
  minute: number;
  second: number;
} {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: FIRESTORE_PACIFIC_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(nowMs));
    const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
    const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    const second = Number(parts.find((p) => p.type === 'second')?.value ?? '0');
    return { dateKey: `${y}-${m}-${d}`, hour, minute, second };
  } catch {
    const dt = new Date(nowMs);
    return {
      dateKey: dt.toISOString().slice(0, 10),
      hour: dt.getUTCHours(),
      minute: dt.getUTCMinutes(),
      second: dt.getUTCSeconds(),
    };
  }
}

export function getNextPacificMidnightMs(nowMs: number = Date.now()): number {
  const current = getPacificTimeParts(nowMs);
  const approxRemainingMs =
    ((23 - current.hour) * 3600 + (59 - current.minute) * 60 + (60 - current.second)) *
    1000;
  let candidateMs = nowMs + approxRemainingMs;

  // Adjust for DST boundaries (23h or 25h Pacific day)
  for (let i = 0; i < 3; i += 1) {
    const nextParts = getPacificTimeParts(candidateMs);
    if (nextParts.dateKey === current.dateKey) {
      candidateMs += 3600 * 1000;
      continue;
    }
    if (nextParts.hour > 0) {
      candidateMs -= nextParts.hour * 3600 * 1000;
      continue;
    }
    if (nextParts.minute > 0 || nextParts.second > 0) {
      candidateMs -= (nextParts.minute * 60 + nextParts.second) * 1000;
    }
    break;
  }

  return Math.max(nowMs + 1000, Math.floor(candidateMs / 1000) * 1000);
}

export function getTimeUntilPacificMidnightMs(nowMs: number = Date.now()): number {
  return Math.max(0, getNextPacificMidnightMs(nowMs) - nowMs);
}

export function formatPacificResetCountdown(nowMs: number = Date.now()): {
  remainingMs: number;
  hours: number;
  minutes: number;
  seconds: number;
  formatted: string;
  wibResetClock: string;
} {
  const nextMidnightMs = getNextPacificMidnightMs(nowMs);
  const remainingMs = Math.max(0, nextMidnightMs - nowMs);
  const totalSeconds = Math.floor(remainingMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const formatted = `${String(hours).padStart(2, '0')}j ${String(minutes).padStart(
    2,
    '0'
  )}m ${String(seconds).padStart(2, '0')}d`;

  let wibResetClock = '15:00 WIB';
  try {
    const wib = new Intl.DateTimeFormat('en-GB', {
      timeZone: FIRESTORE_WIB_TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(nextMidnightMs));
    wibResetClock = `${wib} WIB`;
  } catch {
    // keep default
  }

  return {
    remainingMs,
    hours,
    minutes,
    seconds,
    formatted,
    wibResetClock,
  };
}

export function buildFirestoreQuotaNotice(
  projectId: string = FIRESTORE_DEFAULT_PROJECT_ID,
  databaseId: string = FIRESTORE_DEFAULT_DATABASE_ID,
  metric: QuotaMetricKind = 'write'
): string {
  const consoleUrl = buildFirestoreConsoleUpgradeUrl(projectId, databaseId);
  const metricLabel =
    metric === 'read'
      ? 'Kuota baca harian gratis (50.000 unit/hari)'
      : 'Kuota tulis harian gratis (40.000 unit/hari)';
  return `${metricLabel} Firebase Firestore telah habis untuk hari ini (reset otomatis setiap tengah malam waktu Pacific / ${formatPacificResetCountdown().wibResetClock}). Aplikasi tetap berjalan normal menggunakan penyimpanan lokal & Google Apps Script. Cek kuota/upgrade di: ${consoleUrl}`;
}

function stableSortValue(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) {
    return value.map((item) => stableSortValue(item));
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    const keys = Object.keys(obj).sort();
    for (const k of keys) {
      const v = obj[k];
      if (v === undefined) continue;
      sorted[k] = stableSortValue(v);
    }
    return sorted;
  }
  return value;
}

export function stableSerialize(value: unknown): string {
  return JSON.stringify(stableSortValue(value));
}

export function hashPayloadFingerprint(value: unknown): string {
  const str = typeof value === 'string' ? value : stableSerialize(value);
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + ((i & 0xff) << 3);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${str.length}:${(h1 >>> 0).toString(16)}_${(h2 >>> 0).toString(16)}`;
}

function summarizeDataUrl(dataUrl: string | null | undefined): string {
  if (!dataUrl) return '';
  if (dataUrl.length <= 64) return dataUrl;
  return `${dataUrl.length}:${dataUrl.slice(0, 32)}:${dataUrl.slice(-32)}`;
}

/**
 * Computes a deterministic sync signature for a SchoolAccount excluding
 * server-mutated timestamps (`createdAt`, `updatedAt`) so Firestore `onSnapshot`
 * round-trips never trigger redundant re-writes.
 */
export function buildSchoolAccountSyncSignature(
  account: Pick<
    SchoolAccount,
    | 'id'
    | 'username'
    | 'schoolName'
    | 'npsn'
    | 'email'
    | 'phone'
    | 'passwordHash'
    | 'status'
    | 'ownerUid'
    | 'approvedAt'
    | 'proStatus'
    | 'proActivatedAt'
    | 'proExpiresAt'
    | 'proRequestedAt'
    | 'proPaymentMethod'
    | 'proPaymentNote'
    | 'proPaymentProofDataUrl'
    | 'proPaymentProofName'
    | 'proPaymentProofMime'
    | 'proPaymentProofSizeBytes'
    | 'proTrialStatus'
    | 'proTrialClaimedAt'
    | 'proIsTrial'
    | 'recoveryProofHash'
  >
): string {
  return hashPayloadFingerprint({
    id: account.id,
    username: account.username.trim().toLowerCase(),
    schoolName: account.schoolName.trim(),
    npsn: account.npsn,
    email: account.email.trim().toLowerCase(),
    phone: account.phone,
    passwordHash: account.passwordHash,
    status: account.status,
    ownerUid: account.ownerUid ?? null,
    approvedAt: account.approvedAt ?? null,
    proStatus: account.proStatus ?? 'none',
    proActivatedAt: account.proActivatedAt ?? null,
    proExpiresAt: account.proExpiresAt ?? null,
    proRequestedAt: account.proRequestedAt ?? null,
    proPaymentMethod: account.proPaymentMethod ?? null,
    proPaymentNote: account.proPaymentNote ?? null,
    proPaymentProofDigest: summarizeDataUrl(account.proPaymentProofDataUrl),
    proPaymentProofName: account.proPaymentProofName ?? null,
    proPaymentProofMime: account.proPaymentProofMime ?? null,
    proPaymentProofSizeBytes: account.proPaymentProofSizeBytes ?? null,
    proTrialStatus: account.proTrialStatus ?? null,
    proTrialClaimedAt: account.proTrialClaimedAt ?? null,
    proIsTrial: account.proIsTrial ?? false,
    recoveryProofHash: account.recoveryProofHash ?? null,
  });
}

export interface QuotaBlockState {
  pacificDateKey: string;
  blockedAtMs: number;
  blockedMetric: QuotaMetricKind;
  lastErrorMessage?: string;
}

export interface QuotaStorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createQuotaCircuitBreaker(
  storageKey: string,
  storage?: QuotaStorageAdapter | null
) {
  let memoryBlock: QuotaBlockState | null = null;

  const readStored = (): QuotaBlockState | null => {
    if (memoryBlock) return memoryBlock;
    if (!storage) return null;
    try {
      const raw = storage.getItem(storageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<QuotaBlockState>;
      if (
        typeof parsed.pacificDateKey === 'string' &&
        typeof parsed.blockedAtMs === 'number'
      ) {
        memoryBlock = {
          pacificDateKey: parsed.pacificDateKey,
          blockedAtMs: parsed.blockedAtMs,
          blockedMetric:
            parsed.blockedMetric === 'read' || parsed.blockedMetric === 'write'
              ? parsed.blockedMetric
              : 'write',
          lastErrorMessage:
            typeof parsed.lastErrorMessage === 'string'
              ? parsed.lastErrorMessage
              : undefined,
        };
        return memoryBlock;
      }
    } catch {
      // ignore invalid storage payload
    }
    return null;
  };

  const clear = (): void => {
    memoryBlock = null;
    if (storage) {
      try {
        storage.removeItem(storageKey);
      } catch {
        // ignore
      }
    }
  };

  const getState = (nowMs: number = Date.now()): QuotaBlockState | null => {
    const state = readStored();
    if (!state) return null;
    const currentDay = getPacificDateKey(nowMs);
    if (state.pacificDateKey !== currentDay) {
      clear();
      return null;
    }
    return state;
  };

  const isBlocked = (nowMs: number = Date.now()): boolean => {
    return getState(nowMs) !== null;
  };

  const trip = (
    nowMs: number = Date.now(),
    blockedMetric: QuotaMetricKind = 'write',
    lastErrorMessage?: string
  ): QuotaBlockState => {
    const next: QuotaBlockState = {
      pacificDateKey: getPacificDateKey(nowMs),
      blockedAtMs: nowMs,
      blockedMetric,
      lastErrorMessage,
    };
    memoryBlock = next;
    if (storage) {
      try {
        storage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
    return next;
  };

  return {
    getState,
    isBlocked,
    trip,
    clear,
  };
}
