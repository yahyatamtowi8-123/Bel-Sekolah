import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  getAuth,
  getRedirectResult,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  disableNetwork,
  doc,
  enableNetwork,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  memoryLocalCache,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AudioSettings,
  BroadcastLogEntry,
  ChimePresetId,
  CustomAnnouncementPreset,
  CustomBellNote,
  GlobalAppSettings,
  ProBillingSettings,
  ProSubscriptionStatus,
  ProfileSchedulesMap,
  ScheduleProfileId,
  SchoolAccount,
  SchoolActivityEntry,
  SchoolIdentity,
  SupportChatMessage,
  SyncConfig,
  UserRole,
  WeeklySchedule,
} from '../types/bell';
import {
  normalizeLoginIdentifier,
  normalizeUsernameSlug,
  sha256Hex,
} from './authLogic';
import { normalizeProBillingSettings } from './proTierLogic';
import { ORDERED_DAYS, sortScheduleItems } from './scheduleLogic';
import {
  sanitizeSupportId,
  sanitizeSupportMessage,
} from './supportChatLogic';
import {
  buildFirestoreQuotaNotice,
  classifyFirestoreQuotaMetric,
  createQuotaCircuitBreaker,
  extractErrorText,
  getPacificDateKey,
  hashPayloadFingerprint,
  isFirestoreQuotaError,
  type FirestoreLiveQuotaReport,
  type QuotaMetricKind,
} from './firestoreQuotaGuard';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

const app = initializeApp(firebaseConfig);

// Use memoryLocalCache because app state is already persisted reliably in
// localStorage + Apps Script; persistentLocalCache replays failed write
// mutations from IndexedDB across reloads and causes maximum-backoff loops.
function createFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        localCache: memoryLocalCache(),
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);

void setPersistence(auth, browserLocalPersistence).catch(() => {
  // Fallback safely if storage is restricted
});

const QUOTA_BREAKER_KEY = `bel_sekolah_fs_quota_v1_${firebaseConfig.projectId}_${firebaseConfig.firestoreDatabaseId}`;
const QUOTA_PROBE_SESSION_KEY = `bel_sekolah_fs_probe_v1_${firebaseConfig.projectId}_${firebaseConfig.firestoreDatabaseId}`;
const quotaCircuitBreaker = createQuotaCircuitBreaker(
  QUOTA_BREAKER_KEY,
  typeof window !== 'undefined' ? window.localStorage : null
);

const syncedDocFingerprints = new Map<string, string>();
const knownExistingDocPaths = new Set<string>();
const quotaStatusListeners = new Set<
  (blocked: boolean, notice: string | null) => void
>();
const quotaReportListeners = new Set<(report: FirestoreLiveQuotaReport) => void>();

function readSessionWriteProbe(): { pacificDateKey: string; checkedAtIso: string } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(QUOTA_PROBE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      pacificDateKey?: string;
      checkedAtIso?: string;
    };
    if (
      parsed.pacificDateKey === getPacificDateKey() &&
      typeof parsed.checkedAtIso === 'string'
    ) {
      return {
        pacificDateKey: parsed.pacificDateKey,
        checkedAtIso: parsed.checkedAtIso,
      };
    }
  } catch {
    // ignore
  }
  return null;
}

function saveSessionWriteProbe(checkedAtIso: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      QUOTA_PROBE_SESSION_KEY,
      JSON.stringify({
        pacificDateKey: getPacificDateKey(),
        checkedAtIso,
      })
    );
  } catch {
    // ignore
  }
}

function clearSessionWriteProbe(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(QUOTA_PROBE_SESSION_KEY);
  } catch {
    // ignore
  }
}

export function getFirestoreQuotaNoticeMessage(metric: QuotaMetricKind = 'write'): string {
  const activeState = quotaCircuitBreaker.getState();
  const effectiveMetric = metric === 'unknown' ? activeState?.blockedMetric ?? 'write' : metric;
  return buildFirestoreQuotaNotice(
    firebaseConfig.projectId,
    firebaseConfig.firestoreDatabaseId,
    effectiveMetric
  );
}

function buildInitialQuotaReport(): FirestoreLiveQuotaReport {
  const blockedState = quotaCircuitBreaker.getState();
  const pacificDateKey = getPacificDateKey();
  if (blockedState) {
    const isRead = blockedState.blockedMetric === 'read';
    return {
      overallStatus: isRead ? 'read_exhausted' : 'write_exhausted',
      readStatus: isRead ? 'exhausted' : 'unverified',
      writeStatus: isRead ? 'unverified' : 'exhausted',
      realtimeStatus: isRead ? 'exhausted' : 'unverified',
      checkedAtIso: new Date(blockedState.blockedAtMs).toISOString(),
      lastWriteProbeIso: null,
      pacificDateKey,
      source: 'persisted_block',
      detailMessage: getFirestoreQuotaNoticeMessage(blockedState.blockedMetric),
    };
  }
  const sessionProbe = readSessionWriteProbe();
  if (sessionProbe) {
    return {
      overallStatus: 'available',
      readStatus: 'available',
      writeStatus: 'available',
      realtimeStatus: 'available',
      checkedAtIso: sessionProbe.checkedAtIso,
      lastWriteProbeIso: sessionProbe.checkedAtIso,
      pacificDateKey,
      source: 'server_probe',
      detailMessage:
        'Server Firebase merespons normal pada pengecekan sesi ini (kuota baca & tulis harian tersedia).',
    };
  }
  return {
    overallStatus: 'unverified',
    readStatus: 'unverified',
    writeStatus: 'unverified',
    realtimeStatus: 'unverified',
    checkedAtIso: null,
    lastWriteProbeIso: null,
    pacificDateKey,
    source: 'idle',
    detailMessage:
      'Menunggu pengecekan langsung ke server Firebase untuk memverifikasi status kuota harian hari ini.',
  };
}

let currentQuotaReport: FirestoreLiveQuotaReport = buildInitialQuotaReport();

function publishQuotaReport(next: FirestoreLiveQuotaReport): FirestoreLiveQuotaReport {
  currentQuotaReport = next;
  quotaReportListeners.forEach((listener) => {
    try {
      listener(next);
    } catch {
      // ignore listener failure
    }
  });
  return next;
}

export function getFirestoreQuotaReport(): FirestoreLiveQuotaReport {
  const blockedState = quotaCircuitBreaker.getState();
  if (!blockedState && (currentQuotaReport.overallStatus === 'write_exhausted' || currentQuotaReport.overallStatus === 'read_exhausted')) {
    currentQuotaReport = buildInitialQuotaReport();
  }
  return currentQuotaReport;
}

export function subscribeFirestoreQuotaReport(
  listener: (report: FirestoreLiveQuotaReport) => void
): Unsubscribe {
  quotaReportListeners.add(listener);
  return () => {
    quotaReportListeners.delete(listener);
  };
}

export function isFirestoreQuotaBlocked(): boolean {
  return quotaCircuitBreaker.isBlocked();
}

export function subscribeFirestoreQuotaStatus(
  listener: (blocked: boolean, notice: string | null) => void
): Unsubscribe {
  quotaStatusListeners.add(listener);
  return () => {
    quotaStatusListeners.delete(listener);
  };
}

function markFirestoreQuotaBlocked(
  metricHint: QuotaMetricKind = 'write',
  rawError?: unknown
): void {
  const detectedMetric = rawError ? classifyFirestoreQuotaMetric(rawError) : 'unknown';
  const effectiveMetric: QuotaMetricKind =
    detectedMetric !== 'unknown'
      ? detectedMetric
      : metricHint !== 'unknown'
      ? metricHint
      : 'write';

  const prevState = quotaCircuitBreaker.getState();
  const prevMetric = prevState?.blockedMetric;
  quotaCircuitBreaker.trip(
    Date.now(),
    effectiveMetric,
    rawError ? extractErrorText(rawError) : undefined
  );
  clearSessionWriteProbe();

  // Immediately halt SDK write-stream backoff retries in the current session
  void disableNetwork(db).catch(() => {});

  const notice = getFirestoreQuotaNoticeMessage(effectiveMetric);
  const nowIso = new Date().toISOString();
  const isRead = effectiveMetric === 'read';
  publishQuotaReport({
    overallStatus: isRead ? 'read_exhausted' : 'write_exhausted',
    readStatus: isRead
      ? 'exhausted'
      : currentQuotaReport.readStatus === 'available'
      ? 'available'
      : 'unverified',
    writeStatus: isRead
      ? currentQuotaReport.writeStatus === 'available'
        ? 'available'
        : 'unverified'
      : 'exhausted',
    realtimeStatus: isRead ? 'exhausted' : currentQuotaReport.realtimeStatus,
    checkedAtIso: nowIso,
    lastWriteProbeIso: isRead ? currentQuotaReport.lastWriteProbeIso : nowIso,
    pacificDateKey: getPacificDateKey(),
    source: 'runtime_error',
    detailMessage: notice,
  });

  if (!prevState || prevMetric !== effectiveMetric) {
    quotaStatusListeners.forEach((listener) => {
      try {
        listener(true, notice);
      } catch {
        // ignore listener failure
      }
    });
  }
}

export async function resetFirestoreQuotaBlockAndReconnect(): Promise<void> {
  quotaCircuitBreaker.clear();
  clearSessionWriteProbe();
  try {
    await enableNetwork(db);
  } catch {
    // ignore network toggle failure
  }
  publishQuotaReport(buildInitialQuotaReport());
  quotaStatusListeners.forEach((listener) => {
    try {
      listener(false, null);
    } catch {
      // ignore listener failure
    }
  });
}

function isNotFoundFirestoreError(error: unknown): boolean {
  const msg =
    error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code).toLowerCase()
      : '';
  return code === 'not-found' || msg.includes('not-found') || msg.includes('no document to update');
}

function isPermissionDeniedFirestoreError(error: unknown): boolean {
  const msg =
    error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code).toLowerCase()
      : '';
  return (
    code === 'permission-denied' ||
    msg.includes('permission-denied') ||
    msg.includes('missing or insufficient permissions')
  );
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  if (isFirestoreQuotaError(error)) {
    const inferredMetric: QuotaMetricKind =
      operationType === OperationType.GET || operationType === OperationType.LIST
        ? 'read'
        : 'write';
    const detected = classifyFirestoreQuotaMetric(error);
    const effective = detected === 'unknown' ? inferredMetric : detected;
    markFirestoreQuotaBlocked(effective, error);
    throw new Error(getFirestoreQuotaNoticeMessage(effective));
  }

  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  if (isFirestoreQuotaBlocked()) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      markFirestoreQuotaBlocked('read', error);
      return;
    }
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export async function probeFirestoreLiveQuota(
  uid: string | null,
  options?: { checkWrite?: boolean; forceWriteProbe?: boolean }
): Promise<FirestoreLiveQuotaReport> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return publishQuotaReport({
      ...getFirestoreQuotaReport(),
      overallStatus: 'offline',
      checkedAtIso: new Date().toISOString(),
      pacificDateKey: getPacificDateKey(),
      detailMessage:
        'Perangkat sedang offline. Pengecekan kuota langsung Firebase memerlukan koneksi internet.',
    });
  }

  if (options?.forceWriteProbe) {
    await resetFirestoreQuotaBlockAndReconnect();
  } else if (isFirestoreQuotaBlocked()) {
    return publishQuotaReport(buildInitialQuotaReport());
  }

  const nowIso = new Date().toISOString();
  const pacificDateKey = getPacificDateKey();

  // Step 1: Verify live Read access via public single-document appSettings/global
  try {
    await enableNetwork(db).catch(() => {});
    await getDocFromServer(doc(db, 'appSettings', 'global'));
  } catch (readErr) {
    if (isFirestoreQuotaError(readErr)) {
      markFirestoreQuotaBlocked('read', readErr);
      return getFirestoreQuotaReport();
    }
    if (
      readErr instanceof Error &&
      readErr.message.toLowerCase().includes('offline')
    ) {
      return publishQuotaReport({
        ...getFirestoreQuotaReport(),
        overallStatus: 'offline',
        checkedAtIso: nowIso,
        pacificDateKey,
        source: 'server_probe',
        detailMessage: 'Server Firebase tidak terjangkau (periksa koneksi internet Anda).',
      });
    }
  }

  // Step 2: Verify live Write quota once per browser session (or when explicitly forced by user)
  const existingSessionProbe = readSessionWriteProbe();
  const shouldRunWriteProbe =
    Boolean(options?.checkWrite && uid) &&
    (Boolean(options?.forceWriteProbe) || !existingSessionProbe);

  if (shouldRunWriteProbe && uid) {
    try {
      if (auth.currentUser) {
        await auth.currentUser.getIdToken();
      }
      await setDoc(doc(db, 'quotaProbes', uid), {
        ownerUid: uid,
        checkedAt: serverTimestamp(),
      });
      const verifiedIso = new Date().toISOString();
      saveSessionWriteProbe(verifiedIso);
      return publishQuotaReport({
        overallStatus: 'available',
        readStatus: 'available',
        writeStatus: 'available',
        realtimeStatus: 'available',
        checkedAtIso: verifiedIso,
        lastWriteProbeIso: verifiedIso,
        pacificDateKey,
        source: 'server_probe',
        detailMessage:
          'Server Firebase merespons normal: Kuota Baca (50.000/hari) dan Kuota Tulis (40.000/hari) saat ini tersedia.',
      });
    } catch (writeErr) {
      if (isFirestoreQuotaError(writeErr)) {
        markFirestoreQuotaBlocked('write', writeErr);
        return getFirestoreQuotaReport();
      }
      // Permission denied or network issue during probe does not mean quota is exhausted
      return publishQuotaReport({
        overallStatus: 'available',
        readStatus: 'available',
        writeStatus: existingSessionProbe ? 'available' : 'unverified',
        realtimeStatus: 'available',
        checkedAtIso: nowIso,
        lastWriteProbeIso: existingSessionProbe?.checkedAtIso ?? null,
        pacificDateKey,
        source: 'server_probe',
        detailMessage: isPermissionDeniedFirestoreError(writeErr)
          ? 'Kuota Baca tersedia. Pastikan akun Master Admin sudah tertaut Google untuk verifikasi kuota tulis.'
          : 'Kuota Baca tersedia dari server Firebase.',
      });
    }
  }

  return publishQuotaReport({
    overallStatus: existingSessionProbe ? 'available' : 'available',
    readStatus: 'available',
    writeStatus: existingSessionProbe ? 'available' : 'unverified',
    realtimeStatus: 'available',
    checkedAtIso: nowIso,
    lastWriteProbeIso: existingSessionProbe?.checkedAtIso ?? null,
    pacificDateKey,
    source: 'server_probe',
    detailMessage: existingSessionProbe
      ? 'Server Firebase merespons normal: Kuota Baca & Tulis terverifikasi tersedia pada sesi ini.'
      : 'Kuota Baca server Firebase tersedia. Klik "Cek Status Kuota Live" setelah menautkan Google untuk menguji status tulis.',
  });
}

export function subscribeAuthUser(
  callback: (user: User | null) => void
): Unsubscribe {
  return onAuthStateChanged(auth, (user) => {
    void (async () => {
      try {
        await auth.authStateReady();
        if (user) {
          await user.getIdToken();
        }
      } catch {
        // Proceed with current user state even if network refresh is offline
      }
      callback(user);
    })();
  });
}

function isInsideIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export async function consumeGoogleRedirectResult(): Promise<User | null> {
  const result = await getRedirectResult(auth);
  return result?.user ?? null;
}

export async function signInWithGoogleOnce(): Promise<{
  user: User | null;
  redirected: boolean;
}> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  // Always prefer signInWithPopup inside click activation first (works across Android Chrome & iOS Safari
  // without losing OAuth state to third-party storage partitioning on cross-origin domains like netlify.app).
  try {
    const cred = await signInWithPopup(auth, provider);
    return { user: cred.user, redirected: false };
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    const msg = err instanceof Error ? err.message : String(err);
    const shouldFallbackRedirect =
      !isInsideIframe() &&
      (code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/cancelled-popup-request' ||
        msg.includes('popup-blocked'));
    if (shouldFallbackRedirect) {
      await signInWithRedirect(auth, provider);
      return { user: null, redirected: true };
    }
    throw err;
  }
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

function clampString(value: string | null | undefined, maxLen: number): string {
  return String(value ?? '').slice(0, maxLen);
}

function sanitizeCustomNotes(notes: CustomBellNote[] | undefined) {
  if (!Array.isArray(notes)) return [];
  return notes.slice(0, 16).map((note, idx) => ({
    id: clampString(note.id || `note-${idx + 1}`, 64),
    noteName: clampString(note.noteName || 'C5', 40),
    freq: Math.max(110, Math.min(2200, Number(note.freq) || 523.25)),
    startOffsetSec: Math.max(0, Math.min(10, Number(note.startOffsetSec) || 0)),
    durationSec: Math.max(0.12, Math.min(4, Number(note.durationSec) || 0.7)),
    waveform:
      note.waveform === 'triangle' ||
      note.waveform === 'square' ||
      note.waveform === 'sawtooth'
        ? note.waveform
        : 'sine',
    gainScale: Math.max(0.1, Math.min(1.1, Number(note.gainScale) || 0.9)),
  }));
}

export function sanitizeAudioSettingsForFirestore(settings: AudioSettings) {
  return {
    openingChime: clampString(settings.openingChime || 'westminster', 40),
    closingChime: clampString(settings.closingChime || 'chime_desc', 40),
    customOpeningAudioName: settings.customOpeningAudioName
      ? clampString(settings.customOpeningAudioName, 160)
      : null,
    customClosingAudioName: settings.customClosingAudioName
      ? clampString(settings.customClosingAudioName, 160)
      : null,
    ...(Array.isArray(settings.customOpeningNotes)
      ? { customOpeningNotes: sanitizeCustomNotes(settings.customOpeningNotes) }
      : {}),
    ...(Array.isArray(settings.customClosingNotes)
      ? { customClosingNotes: sanitizeCustomNotes(settings.customClosingNotes) }
      : {}),
    bellVolume: Math.max(0, Math.min(1, Number(settings.bellVolume) || 0)),
    bellSoundMuted: Boolean(settings.bellSoundMuted),
    voiceAnnouncementMuted: Boolean(settings.voiceAnnouncementMuted),
    bellChimeScope:
      settings.bellChimeScope === 'opening_only'
        ? 'opening_only'
        : 'opening_and_closing',
    speechVolume: Math.max(0, Math.min(1, Number(settings.speechVolume) || 0)),
    speechRate: Math.max(0.5, Math.min(1.6, Number(settings.speechRate) || 1)),
    speechPitch: Math.max(0.5, Math.min(1.6, Number(settings.speechPitch) || 1)),
    voiceGender: settings.voiceGender ?? 'auto',
    voiceCharacter: clampString(settings.voiceCharacter || 'energik_pagi', 40),
    speechEnergy: settings.speechEnergy ?? 'bertenaga',
    preferredVoiceIdUri: clampString(settings.preferredVoiceIdUri, 200),
    preferredVoiceEnUri: clampString(settings.preferredVoiceEnUri, 200),
    languageMode: settings.languageMode ?? 'bilingual',
    gapAfterOpeningMs: Math.max(
      0,
      Math.min(5000, Math.round(settings.gapAfterOpeningMs ?? 600))
    ),
    gapBetweenLanguagesMs: Math.max(
      0,
      Math.min(5000, Math.round(settings.gapBetweenLanguagesMs ?? 800))
    ),
    gapBeforeClosingMs: Math.max(
      0,
      Math.min(5000, Math.round(settings.gapBeforeClosingMs ?? 600))
    ),
    preBellEnabled: Boolean(settings.preBellEnabled),
    preBellMinutesBefore: Math.max(
      1,
      Math.min(30, Math.round(settings.preBellMinutesBefore ?? 2))
    ),
    preBellChime: clampString(settings.preBellChime || 'pre_bell_ping', 40),
    preBellVolume: Math.max(
      0,
      Math.min(
        1,
        typeof settings.preBellVolume === 'number'
          ? settings.preBellVolume
          : 0.75
      )
    ),
    customPreBellAudioName: settings.customPreBellAudioName
      ? clampString(settings.customPreBellAudioName, 160)
      : null,
    ...(Array.isArray(settings.customPreBellNotes)
      ? { customPreBellNotes: sanitizeCustomNotes(settings.customPreBellNotes) }
      : {}),
    preBellSpeakEnabled: Boolean(settings.preBellSpeakEnabled),
    preBellCustomTextId: clampString(settings.preBellCustomTextId ?? '', 400),
    preBellCustomTextEn: clampString(settings.preBellCustomTextEn ?? '', 400),
    backgroundKeepaliveEnabled: Boolean(
      settings.backgroundKeepaliveEnabled ?? true
    ),
  };
}

function sanitizeWeeklyScheduleForFirestore(weekly: WeeklySchedule) {
  const result: Record<string, unknown[]> = {};
  for (const { key } of ORDERED_DAYS) {
    const list = sortScheduleItems(weekly[key] ?? []).slice(0, 40);
    result[key] = list.map((item) => ({
      id: clampString(item.id, 128),
      time: clampString(item.time, 10),
      name: clampString(item.name, 120),
      category: item.category,
      bellTone: item.bellTone,
      textId: clampString(item.textId, 1000),
      textEn: clampString(item.textEn, 1000),
      enabled: Boolean(item.enabled),
    }));
  }
  return result;
}

export interface RemoteWorkspaceState {
  schoolIdentity?: Partial<SchoolIdentity>;
  activeProfile?: ScheduleProfileId;
  masterEnabled?: boolean;
  audioSettings?: Partial<AudioSettings>;
  syncConfig?: Partial<SyncConfig>;
}

function buildWorkspaceDocCorePayload(
  uid: string,
  data: {
    schoolIdentity: SchoolIdentity;
    activeProfile: ScheduleProfileId;
    masterEnabled: boolean;
    audioSettings: AudioSettings;
    syncConfig: SyncConfig;
  }
) {
  return {
    ownerUid: uid,
    schoolName: clampString(data.schoolIdentity.name.trim(), 120) || 'Sekolah',
    schoolSubtitle: clampString(data.schoolIdentity.subtitle, 160),
    activeProfile: data.activeProfile,
    masterEnabled: Boolean(data.masterEnabled),
    audioSettings: sanitizeAudioSettingsForFirestore(data.audioSettings),
    appsScriptUrl: clampString(data.syncConfig.appsScriptUrl.trim(), 400),
    spreadsheetUrl: clampString(data.syncConfig.spreadsheetUrl.trim(), 400),
    autoSyncEnabled: Boolean(data.syncConfig.autoSyncEnabled),
  };
}

function seedRemoteWorkspaceFingerprint(
  uid: string,
  d: Record<string, unknown>
): void {
  const path = `schools/${uid}`;
  knownExistingDocPaths.add(path);
  const core = {
    ownerUid: uid,
    schoolName:
      clampString(typeof d.schoolName === 'string' ? d.schoolName.trim() : '', 120) ||
      'Sekolah',
    schoolSubtitle: clampString(
      typeof d.schoolSubtitle === 'string' ? d.schoolSubtitle : '',
      160
    ),
    activeProfile: (d.activeProfile as ScheduleProfileId) || 'reguler',
    masterEnabled: typeof d.masterEnabled === 'boolean' ? d.masterEnabled : true,
    audioSettings: sanitizeAudioSettingsForFirestore(
      (d.audioSettings ?? {}) as AudioSettings
    ),
    appsScriptUrl: clampString(
      typeof d.appsScriptUrl === 'string' ? d.appsScriptUrl.trim() : '',
      400
    ),
    spreadsheetUrl: clampString(
      typeof d.spreadsheetUrl === 'string' ? d.spreadsheetUrl.trim() : '',
      400
    ),
    autoSyncEnabled:
      typeof d.autoSyncEnabled === 'boolean' ? d.autoSyncEnabled : true,
  };
  syncedDocFingerprints.set(path, hashPayloadFingerprint(core));
}

export async function pushSchoolWorkspaceToFirestore(
  uid: string,
  data: {
    schoolIdentity: SchoolIdentity;
    activeProfile: ScheduleProfileId;
    masterEnabled: boolean;
    audioSettings: AudioSettings;
    syncConfig: SyncConfig;
  }
): Promise<void> {
  if (isFirestoreQuotaBlocked()) return;

  const path = `schools/${uid}`;
  const ref = doc(db, 'schools', uid);
  const corePayload = buildWorkspaceDocCorePayload(uid, data);
  const fp = hashPayloadFingerprint(corePayload);

  if (syncedDocFingerprints.get(path) === fp) {
    return;
  }

  try {
    let exists = knownExistingDocPaths.has(path);
    if (!exists) {
      const snap = await getDoc(ref);
      exists = snap.exists();
      if (exists) knownExistingDocPaths.add(path);
    }

    if (!exists) {
      await setDoc(ref, {
        ...corePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      knownExistingDocPaths.add(path);
    } else {
      try {
        await updateDoc(ref, {
          ...corePayload,
          updatedAt: serverTimestamp(),
        });
      } catch (updateErr) {
        if (isNotFoundFirestoreError(updateErr)) {
          await setDoc(ref, {
            ...corePayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          knownExistingDocPaths.add(path);
        } else {
          throw updateErr;
        }
      }
    }
    syncedDocFingerprints.set(path, fp);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function pushProfileSchedulesToFirestore(
  uid: string,
  profileSchedules: ProfileSchedulesMap
): Promise<void> {
  if (isFirestoreQuotaBlocked()) return;

  const profileKeys: Array<Exclude<ScheduleProfileId, 'libur'>> = [
    'reguler',
    'ujian',
    'ramadhan',
  ];

  for (const profileId of profileKeys) {
    if (isFirestoreQuotaBlocked()) return;
    const path = `schools/${uid}/profileSchedules/${profileId}`;
    const ref = doc(db, 'schools', uid, 'profileSchedules', profileId);
    const weekly = sanitizeWeeklyScheduleForFirestore(profileSchedules[profileId]);
    const fp = hashPayloadFingerprint(weekly);

    if (syncedDocFingerprints.get(path) === fp) {
      continue;
    }

    try {
      let exists = knownExistingDocPaths.has(path);
      if (!exists) {
        const snap = await getDoc(ref);
        exists = snap.exists();
        if (exists) knownExistingDocPaths.add(path);
      }

      if (!exists) {
        await setDoc(ref, {
          ownerUid: uid,
          profileId,
          ...weekly,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        knownExistingDocPaths.add(path);
      } else {
        try {
          await updateDoc(ref, {
            ...weekly,
            updatedAt: serverTimestamp(),
          });
        } catch (updateErr) {
          if (isNotFoundFirestoreError(updateErr)) {
            await setDoc(ref, {
              ownerUid: uid,
              profileId,
              ...weekly,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            knownExistingDocPaths.add(path);
          } else {
            throw updateErr;
          }
        }
      }
      syncedDocFingerprints.set(path, fp);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}

export async function pushBroadcastLogToFirestore(
  uid: string,
  entry: BroadcastLogEntry
): Promise<void> {
  if (isFirestoreQuotaBlocked()) return;
  const safeId = entry.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `schools/${uid}/broadcastLogs/${safeId}`;
  const payload = {
    ownerUid: uid,
    timeLabel: clampString(entry.timeLabel, 12),
    title: clampString(entry.title, 140) || 'Siaran Bel',
    source: entry.source,
    languageMode: entry.languageMode,
    status: entry.status,
  };
  const fp = hashPayloadFingerprint(payload);
  if (syncedDocFingerprints.get(path) === fp) return;

  try {
    await setDoc(doc(db, 'schools', uid, 'broadcastLogs', safeId), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    syncedDocFingerprints.set(path, fp);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function pushCustomPresetToFirestore(
  uid: string,
  preset: CustomAnnouncementPreset
): Promise<void> {
  if (isFirestoreQuotaBlocked()) return;
  const safeId = preset.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `schools/${uid}/customPresets/${safeId}`;
  const payload = {
    ownerUid: uid,
    title: clampString(preset.title, 120) || 'Preset',
    textId: clampString(preset.textId, 1000) || '-',
    textEn: clampString(preset.textEn, 1000) || '-',
  };
  const fp = hashPayloadFingerprint(payload);
  if (syncedDocFingerprints.get(path) === fp) return;

  try {
    await setDoc(doc(db, 'schools', uid, 'customPresets', safeId), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    syncedDocFingerprints.set(path, fp);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadInitialCloudWorkspace(uid: string): Promise<{
  workspace: RemoteWorkspaceState | null;
  profileSchedules: Partial<ProfileSchedulesMap>;
}> {
  const schoolPath = `schools/${uid}`;
  let workspace: RemoteWorkspaceState | null = null;
  try {
    if (auth.currentUser) {
      await auth.currentUser.getIdToken();
    }
    const ref = doc(db, 'schools', uid);
    const snap = await getDoc(ref).catch(async (firstErr) => {
      if (auth.currentUser && isPermissionDeniedFirestoreError(firstErr)) {
        await auth.currentUser.getIdToken(true);
        await new Promise((resolve) => setTimeout(resolve, 250));
        return getDoc(ref);
      }
      throw firstErr;
    });
    if (snap.exists()) {
      const d = snap.data() as Record<string, unknown>;
      seedRemoteWorkspaceFingerprint(uid, d);
      workspace = {
        schoolIdentity: {
          name: typeof d.schoolName === 'string' ? d.schoolName : undefined,
          subtitle:
            typeof d.schoolSubtitle === 'string' ? d.schoolSubtitle : undefined,
        },
        activeProfile: d.activeProfile as ScheduleProfileId,
        masterEnabled:
          typeof d.masterEnabled === 'boolean' ? d.masterEnabled : undefined,
        audioSettings: d.audioSettings as Partial<AudioSettings>,
        syncConfig: {
          appsScriptUrl:
            typeof d.appsScriptUrl === 'string' ? d.appsScriptUrl : '',
          spreadsheetUrl:
            typeof d.spreadsheetUrl === 'string' ? d.spreadsheetUrl : '',
          autoSyncEnabled:
            typeof d.autoSyncEnabled === 'boolean' ? d.autoSyncEnabled : true,
        },
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, schoolPath);
  }

  const profileSchedules: Partial<ProfileSchedulesMap> = {};
  const schedPath = `schools/${uid}/profileSchedules`;
  try {
    const colRef = collection(db, 'schools', uid, 'profileSchedules');
    const snaps = await getDocs(colRef).catch(async (firstErr) => {
      if (auth.currentUser && isPermissionDeniedFirestoreError(firstErr)) {
        await auth.currentUser.getIdToken(true);
        await new Promise((resolve) => setTimeout(resolve, 250));
        return getDocs(colRef);
      }
      throw firstErr;
    });
    snaps.forEach((docSnap) => {
      const id = docSnap.id as Exclude<ScheduleProfileId, 'libur'>;
      if (id === 'reguler' || id === 'ujian' || id === 'ramadhan') {
        const d = docSnap.data();
        const weekly: WeeklySchedule = {
          senin: Array.isArray(d.senin) ? d.senin : [],
          selasa: Array.isArray(d.selasa) ? d.selasa : [],
          rabu: Array.isArray(d.rabu) ? d.rabu : [],
          kamis: Array.isArray(d.kamis) ? d.kamis : [],
          jumat: Array.isArray(d.jumat) ? d.jumat : [],
          sabtu: Array.isArray(d.sabtu) ? d.sabtu : [],
        };
        profileSchedules[id] = weekly;
        const pPath = `schools/${uid}/profileSchedules/${id}`;
        knownExistingDocPaths.add(pPath);
        syncedDocFingerprints.set(
          pPath,
          hashPayloadFingerprint(sanitizeWeeklyScheduleForFirestore(weekly))
        );
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, schedPath);
  }

  return { workspace, profileSchedules };
}

export function subscribeSchoolWorkspace(
  uid: string,
  onWorkspaceUpdate: (remote: RemoteWorkspaceState) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const path = `schools/${uid}`;
  return onSnapshot(
    doc(db, 'schools', uid),
    (snap) => {
      if (!snap.exists()) return;
      if (snap.metadata.hasPendingWrites) return;
      const d = snap.data() as Record<string, unknown>;
      seedRemoteWorkspaceFingerprint(uid, d);
      onWorkspaceUpdate({
        schoolIdentity: {
          name: typeof d.schoolName === 'string' ? d.schoolName : undefined,
          subtitle:
            typeof d.schoolSubtitle === 'string' ? d.schoolSubtitle : undefined,
        },
        activeProfile: d.activeProfile as ScheduleProfileId,
        masterEnabled:
          typeof d.masterEnabled === 'boolean' ? d.masterEnabled : undefined,
        audioSettings: d.audioSettings as Partial<AudioSettings>,
        syncConfig: {
          appsScriptUrl:
            typeof d.appsScriptUrl === 'string' ? d.appsScriptUrl : '',
          spreadsheetUrl:
            typeof d.spreadsheetUrl === 'string' ? d.spreadsheetUrl : '',
          autoSyncEnabled:
            typeof d.autoSyncEnabled === 'boolean' ? d.autoSyncEnabled : true,
        },
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

function toIsoStringSafe(value: unknown, fallback: string): string {
  if (typeof value === 'string') return value;
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return fallback;
}

export async function pushSchoolAuthLookupEntries(
  account: SchoolAccount
): Promise<void> {
  if (isFirestoreQuotaBlocked()) return;

  const safeSchoolId = account.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const cleanUsername = normalizeUsernameSlug(account.username).slice(0, 40);
  if (cleanUsername.length < 3 || !account.passwordHash) return;

  const lookupKeys = [`u_${cleanUsername}`];
  const cleanEmail = account.email.trim().toLowerCase();
  if (cleanEmail && cleanEmail.includes('@')) {
    const emailHash = await sha256Hex(cleanEmail);
    lookupKeys.push(`e_${emailHash.slice(0, 64)}`);
  }

  for (const key of lookupKeys) {
    if (isFirestoreQuotaBlocked()) return;
    const safeKey = key.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
    const path = `schoolAuthLookup/${safeKey}`;
    const corePayload = {
      id: safeKey,
      schoolId: safeSchoolId,
      username: cleanUsername,
      schoolName: clampString(account.schoolName, 140) || cleanUsername,
      passwordHash: clampString(account.passwordHash, 200),
      status: account.status,
      role: 'school_admin' as const,
      proStatus: account.proStatus ?? 'none',
      proActivatedAt: account.proActivatedAt
        ? clampString(account.proActivatedAt, 60)
        : null,
      proExpiresAt: account.proExpiresAt
        ? clampString(account.proExpiresAt, 60)
        : null,
    };
    const fp = hashPayloadFingerprint(corePayload);
    if (syncedDocFingerprints.get(path) === fp) {
      continue;
    }
    try {
      await setDoc(doc(db, 'schoolAuthLookup', safeKey), {
        ...corePayload,
        updatedAt: serverTimestamp(),
      });
      syncedDocFingerprints.set(path, fp);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}

export async function fetchSchoolAuthLookupFromFirestore(
  rawIdentifier: string
): Promise<SchoolAccount | null> {
  const cleanIdent = normalizeLoginIdentifier(rawIdentifier);
  if (!cleanIdent) return null;

  const candidateKeys: string[] = [];
  if (cleanIdent.includes('@')) {
    const emailHash = await sha256Hex(cleanIdent);
    candidateKeys.push(`e_${emailHash.slice(0, 64)}`);
  } else {
    const slug = normalizeUsernameSlug(rawIdentifier);
    if (slug.length >= 3 && slug.length <= 40) {
      candidateKeys.push(`u_${slug}`);
    }
  }

  for (const key of candidateKeys) {
    try {
      const ref = doc(db, 'schoolAuthLookup', key);
      const snap = await getDocFromServer(ref).catch(() => getDoc(ref));
      if (snap.exists()) {
        const d = snap.data();
        if (
          typeof d.schoolId === 'string' &&
          typeof d.username === 'string' &&
          typeof d.passwordHash === 'string'
        ) {
          const nowIso = new Date().toISOString();
          return {
            id: d.schoolId,
            username: d.username,
            schoolName:
              typeof d.schoolName === 'string' ? d.schoolName : d.username,
            npsn: '00000000',
            email: cleanIdent.includes('@') ? cleanIdent : '',
            phone: '',
            passwordHash: d.passwordHash,
            status:
              d.status === 'approved' || d.status === 'rejected'
                ? d.status
                : 'pending',
            role: 'school_admin',
            proStatus:
              d.proStatus === 'pending' ||
              d.proStatus === 'active' ||
              d.proStatus === 'expired'
                ? (d.proStatus as ProSubscriptionStatus)
                : 'none',
            proActivatedAt:
              typeof d.proActivatedAt === 'string' && d.proActivatedAt
                ? d.proActivatedAt
                : undefined,
            proExpiresAt:
              typeof d.proExpiresAt === 'string' && d.proExpiresAt
                ? d.proExpiresAt
                : undefined,
            createdAt: nowIso,
            updatedAt: toIsoStringSafe(d.updatedAt, nowIso),
          };
        }
      }
    } catch {
      // Continue silently so Apps Script or local cache can still resolve
    }
  }

  return null;
}

function buildSchoolAccountBasePayload(account: SchoolAccount) {
  const safeId = account.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const safeProofDataUrl =
    account.proPaymentProofDataUrl &&
    account.proPaymentProofDataUrl.length <= 450000
      ? account.proPaymentProofDataUrl
      : null;

  return {
    id: safeId,
    username: clampString(account.username.trim().toLowerCase(), 40),
    schoolName: clampString(account.schoolName, 140),
    npsn: clampString(account.npsn, 8),
    email: clampString(account.email.trim().toLowerCase(), 160),
    phone: clampString(account.phone, 30),
    passwordHash: clampString(account.passwordHash, 200),
    status: account.status,
    role: 'school_admin' as const,
    ownerUid: account.ownerUid ? clampString(account.ownerUid, 128) : null,
    approvedAt: account.approvedAt ? clampString(account.approvedAt, 60) : null,
    proStatus: account.proStatus ?? ('none' as const),
    proActivatedAt: account.proActivatedAt
      ? clampString(account.proActivatedAt, 60)
      : null,
    proExpiresAt: account.proExpiresAt
      ? clampString(account.proExpiresAt, 60)
      : null,
    proRequestedAt: account.proRequestedAt
      ? clampString(account.proRequestedAt, 60)
      : null,
    proPaymentMethod: account.proPaymentMethod
      ? clampString(account.proPaymentMethod, 48)
      : null,
    proPaymentNote: account.proPaymentNote
      ? clampString(account.proPaymentNote, 240)
      : null,
    proPaymentProofDataUrl: safeProofDataUrl,
    proPaymentProofName: account.proPaymentProofName
      ? clampString(account.proPaymentProofName, 160)
      : null,
    proPaymentProofMime: account.proPaymentProofMime
      ? clampString(account.proPaymentProofMime, 60)
      : null,
    proPaymentProofSizeBytes:
      typeof account.proPaymentProofSizeBytes === 'number'
        ? Math.max(
            0,
            Math.min(307200, Math.round(account.proPaymentProofSizeBytes))
          )
        : null,
  };
}

function seedSchoolAccountFingerprint(account: SchoolAccount): void {
  const basePayload = buildSchoolAccountBasePayload(account);
  const path = `schoolAccounts/${basePayload.id}`;
  knownExistingDocPaths.add(path);
  syncedDocFingerprints.set(path, hashPayloadFingerprint(basePayload));
}

export async function pushSchoolAccountToFirestore(
  account: SchoolAccount
): Promise<void> {
  if (isFirestoreQuotaBlocked()) return;

  const basePayload = buildSchoolAccountBasePayload(account);
  const safeId = basePayload.id;
  const path = `schoolAccounts/${safeId}`;
  const ref = doc(db, 'schoolAccounts', safeId);
  const fp = hashPayloadFingerprint(basePayload);

  try {
    if (syncedDocFingerprints.get(path) !== fp) {
      let exists = knownExistingDocPaths.has(path);
      if (!exists) {
        const snap = await getDoc(ref);
        exists = snap.exists();
        if (exists) knownExistingDocPaths.add(path);
      }

      if (!exists) {
        await setDoc(ref, {
          ...basePayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        knownExistingDocPaths.add(path);
      } else {
        try {
          await updateDoc(ref, {
            ...basePayload,
            updatedAt: serverTimestamp(),
          });
        } catch (updateErr) {
          if (isNotFoundFirestoreError(updateErr)) {
            await setDoc(ref, {
              ...basePayload,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            knownExistingDocPaths.add(path);
          } else {
            throw updateErr;
          }
        }
      }
      syncedDocFingerprints.set(path, fp);
    }

    await pushSchoolAuthLookupEntries(account);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncSchoolAccountsToFirestore(
  accounts: SchoolAccount[]
): Promise<void> {
  for (const acc of accounts) {
    if (isFirestoreQuotaBlocked()) return;
    await pushSchoolAccountToFirestore(acc);
  }
}

function mapSchoolAccountDoc(
  docSnapId: string,
  d: Record<string, unknown>,
  nowIso: string
): SchoolAccount | null {
  if (
    typeof d.username !== 'string' ||
    typeof d.schoolName !== 'string' ||
    typeof d.passwordHash !== 'string'
  ) {
    return null;
  }
  return {
    id: typeof d.id === 'string' ? d.id : docSnapId,
    username: d.username,
    schoolName: d.schoolName,
    npsn: typeof d.npsn === 'string' ? d.npsn : '00000000',
    email: typeof d.email === 'string' ? d.email : '',
    phone: typeof d.phone === 'string' ? d.phone : '',
    passwordHash: d.passwordHash,
    status:
      d.status === 'approved' || d.status === 'rejected'
        ? d.status
        : 'pending',
    role: 'school_admin',
    ownerUid: typeof d.ownerUid === 'string' ? d.ownerUid : undefined,
    approvedAt: typeof d.approvedAt === 'string' ? d.approvedAt : undefined,
    proStatus:
      d.proStatus === 'pending' ||
      d.proStatus === 'active' ||
      d.proStatus === 'expired'
        ? (d.proStatus as ProSubscriptionStatus)
        : 'none',
    proActivatedAt:
      typeof d.proActivatedAt === 'string' && d.proActivatedAt
        ? d.proActivatedAt
        : undefined,
    proExpiresAt:
      typeof d.proExpiresAt === 'string' && d.proExpiresAt
        ? d.proExpiresAt
        : undefined,
    proRequestedAt:
      typeof d.proRequestedAt === 'string' && d.proRequestedAt
        ? d.proRequestedAt
        : undefined,
    proPaymentMethod:
      typeof d.proPaymentMethod === 'string' && d.proPaymentMethod.trim()
        ? d.proPaymentMethod.trim()
        : undefined,
    proPaymentNote:
      typeof d.proPaymentNote === 'string' && d.proPaymentNote
        ? d.proPaymentNote
        : undefined,
    proPaymentProofDataUrl:
      typeof d.proPaymentProofDataUrl === 'string' && d.proPaymentProofDataUrl
        ? d.proPaymentProofDataUrl
        : undefined,
    proPaymentProofName:
      typeof d.proPaymentProofName === 'string' && d.proPaymentProofName
        ? d.proPaymentProofName
        : undefined,
    proPaymentProofMime:
      typeof d.proPaymentProofMime === 'string' && d.proPaymentProofMime
        ? d.proPaymentProofMime
        : undefined,
    proPaymentProofSizeBytes:
      typeof d.proPaymentProofSizeBytes === 'number'
        ? d.proPaymentProofSizeBytes
        : undefined,
    createdAt: toIsoStringSafe(d.createdAt, nowIso),
    updatedAt: toIsoStringSafe(d.updatedAt, nowIso),
  };
}

export async function loadSchoolAccountsFromFirestore(): Promise<
  SchoolAccount[]
> {
  const path = 'schoolAccounts';
  try {
    const snaps = await getDocs(
      query(collection(db, 'schoolAccounts'), limit(100))
    );
    const list: SchoolAccount[] = [];
    const nowIso = new Date().toISOString();
    snaps.forEach((docSnap) => {
      const mapped = mapSchoolAccountDoc(
        docSnap.id,
        docSnap.data() as Record<string, unknown>,
        nowIso
      );
      if (mapped) {
        seedSchoolAccountFingerprint(mapped);
        list.push(mapped);
      }
    });
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeSchoolAccountsFirestore(
  onChange: (accounts: SchoolAccount[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'schoolAccounts';
  return onSnapshot(
    query(collection(db, 'schoolAccounts'), limit(100)),
    (snaps) => {
      if (snaps.metadata.hasPendingWrites) return;
      const list: SchoolAccount[] = [];
      const nowIso = new Date().toISOString();
      snaps.forEach((docSnap) => {
        const mapped = mapSchoolAccountDoc(
          docSnap.id,
          docSnap.data() as Record<string, unknown>,
          nowIso
        );
        if (mapped) {
          seedSchoolAccountFingerprint(mapped);
          list.push(mapped);
        }
      });
      onChange(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function deleteSchoolAccountFromFirestore(
  schoolId: string,
  account?: SchoolAccount
): Promise<void> {
  if (isFirestoreQuotaBlocked()) return;
  const safeId = schoolId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `schoolAccounts/${safeId}`;
  try {
    await deleteDoc(doc(db, 'schoolAccounts', safeId));
    knownExistingDocPaths.delete(path);
    syncedDocFingerprints.delete(path);
    if (account) {
      const cleanUser = normalizeUsernameSlug(account.username).slice(0, 40);
      if (cleanUser.length >= 3) {
        const uKey = `u_${cleanUser}`;
        syncedDocFingerprints.delete(`schoolAuthLookup/${uKey}`);
        await deleteDoc(doc(db, 'schoolAuthLookup', uKey)).catch(() => {});
      }
      const cleanEmail = account.email.trim().toLowerCase();
      if (cleanEmail && cleanEmail.includes('@')) {
        const emailHash = await sha256Hex(cleanEmail);
        const eKey = `e_${emailHash.slice(0, 64)}`;
        syncedDocFingerprints.delete(`schoolAuthLookup/${eKey}`);
        await deleteDoc(doc(db, 'schoolAuthLookup', eKey)).catch(() => {});
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function buildGlobalSettingsCorePayload(settings: Partial<GlobalAppSettings>) {
  const safeLogo =
    settings.masterLogoDataUrl &&
    settings.masterLogoDataUrl.length <= 180000
      ? settings.masterLogoDataUrl
      : null;
  const safeOpeningData =
    settings.openingSoundDataUrl &&
    settings.openingSoundDataUrl.length <= 650000
      ? settings.openingSoundDataUrl
      : null;
  const safeOpeningPreset = clampString(
    settings.openingSoundPreset || (safeOpeningData ? 'custom' : 'westminster'),
    40
  );
  const safeOpeningName = settings.openingSoundName
    ? clampString(settings.openingSoundName, 160)
    : null;
  const normalizedBilling = normalizeProBillingSettings(
    settings.proBillingSettings
  );
  const safeProBillingSettings = {
    monthlyPrice: normalizedBilling.monthlyPrice,
    priceLabel: clampString(normalizedBilling.priceLabel, 80),
    methods: normalizedBilling.methods.slice(0, 12).map((m) => ({
      id: clampString(m.id, 48),
      title: clampString(m.title, 80),
      provider: clampString(m.provider, 100),
      accountNumber: clampString(m.accountNumber, 100),
      accountName: clampString(m.accountName, 80),
      notes: clampString(m.notes, 300),
      enabled: Boolean(m.enabled),
      qrisImageDataUrl:
        typeof m.qrisImageDataUrl === 'string' &&
        m.qrisImageDataUrl.length <= 180000
          ? m.qrisImageDataUrl
          : null,
    })),
  };

  return {
    showAuthorCredit:
      typeof settings.showAuthorCredit === 'boolean'
        ? settings.showAuthorCredit
        : true,
    masterLogoDataUrl: safeLogo,
    openingSoundPreset: safeOpeningPreset,
    openingSoundDataUrl: safeOpeningData,
    openingSoundName: safeOpeningName,
    appsScriptUrl: clampString((settings.appsScriptUrl ?? '').trim(), 400),
    spreadsheetUrl: clampString((settings.spreadsheetUrl ?? '').trim(), 400),
    proBillingSettings: safeProBillingSettings,
  };
}

export async function pushGlobalSettingsToFirestore(
  settings: GlobalAppSettings,
  updatedByEmail: string
): Promise<void> {
  if (isFirestoreQuotaBlocked()) return;

  const path = 'appSettings/global';
  const corePayload = buildGlobalSettingsCorePayload(settings);
  const fp = hashPayloadFingerprint(corePayload);
  if (syncedDocFingerprints.get(path) === fp) {
    return;
  }

  try {
    await setDoc(doc(db, 'appSettings', 'global'), {
      ...corePayload,
      updatedBy: clampString(updatedByEmail || 'master_admin', 160),
      updatedAt: serverTimestamp(),
    });
    syncedDocFingerprints.set(path, fp);
    knownExistingDocPaths.add(path);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function mapGlobalSettingsDoc(
  d: Record<string, unknown>
): Partial<GlobalAppSettings> {
  return {
    showAuthorCredit:
      typeof d.showAuthorCredit === 'boolean'
        ? d.showAuthorCredit
        : undefined,
    masterLogoDataUrl:
      typeof d.masterLogoDataUrl === 'string'
        ? d.masterLogoDataUrl
        : d.masterLogoDataUrl === null
        ? null
        : undefined,
    openingSoundPreset:
      typeof d.openingSoundPreset === 'string'
        ? (d.openingSoundPreset as ChimePresetId)
        : undefined,
    openingSoundDataUrl:
      typeof d.openingSoundDataUrl === 'string'
        ? d.openingSoundDataUrl
        : d.openingSoundDataUrl === null
        ? null
        : undefined,
    openingSoundName:
      typeof d.openingSoundName === 'string'
        ? d.openingSoundName
        : d.openingSoundName === null
        ? null
        : undefined,
    appsScriptUrl:
      typeof d.appsScriptUrl === 'string' ? d.appsScriptUrl : undefined,
    spreadsheetUrl:
      typeof d.spreadsheetUrl === 'string' ? d.spreadsheetUrl : undefined,
    proBillingSettings:
      d.proBillingSettings && typeof d.proBillingSettings === 'object'
        ? normalizeProBillingSettings(
            d.proBillingSettings as Partial<ProBillingSettings>
          )
        : undefined,
  };
}

export async function fetchGlobalSettingsFromFirestore(): Promise<
  Partial<GlobalAppSettings> | null
> {
  try {
    const ref = doc(db, 'appSettings', 'global');
    const snap = await getDocFromServer(ref).catch(() => getDoc(ref));
    if (!snap.exists()) return null;
    const mapped = mapGlobalSettingsDoc(snap.data() as Record<string, unknown>);
    knownExistingDocPaths.add('appSettings/global');
    syncedDocFingerprints.set(
      'appSettings/global',
      hashPayloadFingerprint(buildGlobalSettingsCorePayload(mapped))
    );
    return mapped;
  } catch {
    return null;
  }
}

export function subscribeGlobalSettings(
  onChange: (remote: Partial<GlobalAppSettings>) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'appSettings', 'global'),
    (snap) => {
      if (!snap.exists()) return;
      if (snap.metadata.hasPendingWrites) return;
      const mapped = mapGlobalSettingsDoc(snap.data() as Record<string, unknown>);
      knownExistingDocPaths.add('appSettings/global');
      syncedDocFingerprints.set(
        'appSettings/global',
        hashPayloadFingerprint(buildGlobalSettingsCorePayload(mapped))
      );
      onChange(mapped);
    },
    () => {
      // Ignore quietly when offline
    }
  );
}

export async function pushSchoolActivityToFirestore(
  entry: SchoolActivityEntry
): Promise<void> {
  if (isFirestoreQuotaBlocked()) return;
  const safeId = entry.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `schoolActivities/${safeId}`;
  const payload = {
    id: safeId,
    schoolId: clampString(entry.schoolId, 128) || 'unknown',
    schoolName: clampString(entry.schoolName, 140) || 'Sekolah',
    username: clampString(entry.username, 60) || 'admin',
    actionType: entry.actionType,
    description: clampString(entry.description, 500) || '-',
    timeLabel: clampString(entry.timeLabel, 12) || '00:00:00',
    timestamp: clampString(entry.timestamp, 40) || new Date().toISOString(),
  };
  const fp = hashPayloadFingerprint(payload);
  if (syncedDocFingerprints.get(path) === fp) return;

  try {
    await setDoc(doc(db, 'schoolActivities', safeId), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    syncedDocFingerprints.set(path, fp);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadSchoolActivitiesFromFirestore(): Promise<
  SchoolActivityEntry[]
> {
  const path = 'schoolActivities';
  try {
    const snaps = await getDocs(
      query(
        collection(db, 'schoolActivities'),
        orderBy('timestamp', 'desc'),
        limit(50)
      )
    );
    const list: SchoolActivityEntry[] = [];
    snaps.forEach((docSnap) => {
      const d = docSnap.data();
      if (
        typeof d.schoolName === 'string' &&
        typeof d.username === 'string' &&
        typeof d.description === 'string'
      ) {
        list.push({
          id: typeof d.id === 'string' ? d.id : docSnap.id,
          schoolId: typeof d.schoolId === 'string' ? d.schoolId : '',
          schoolName: d.schoolName,
          username: d.username,
          actionType: d.actionType ?? 'broadcast',
          description: d.description,
          timeLabel: typeof d.timeLabel === 'string' ? d.timeLabel : '00:00:00',
          timestamp:
            typeof d.timestamp === 'string'
              ? d.timestamp
              : toIsoStringSafe(d.createdAt, new Date().toISOString()),
        });
      }
    });
    return list.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function mapSupportMessageDoc(
  docId: string,
  d: Record<string, unknown>,
  nowIso: string
): SupportChatMessage | null {
  return sanitizeSupportMessage({
    id: typeof d.id === 'string' ? d.id : docId,
    schoolId: typeof d.schoolId === 'string' ? d.schoolId : '',
    schoolName: typeof d.schoolName === 'string' ? d.schoolName : 'Sekolah',
    schoolUsername:
      typeof d.schoolUsername === 'string' ? d.schoolUsername : 'admin',
    senderRole:
      d.senderRole === 'master_admin' ? 'master_admin' : 'school_admin',
    senderName: typeof d.senderName === 'string' ? d.senderName : 'Pengguna',
    category: d.category as SupportChatMessage['category'],
    text: typeof d.text === 'string' ? d.text : '',
    readByMaster: Boolean(d.readByMaster),
    readBySchool: Boolean(d.readBySchool),
    createdAt:
      typeof d.createdAtIso === 'string'
        ? d.createdAtIso
        : toIsoStringSafe(d.createdAt, nowIso),
  });
}

export async function pushSupportMessageToFirestore(
  message: SupportChatMessage
): Promise<void> {
  if (isFirestoreQuotaBlocked()) return;

  const clean = sanitizeSupportMessage(message);
  if (!clean) return;

  const schoolId = sanitizeSupportId(clean.schoolId);
  const msgId = sanitizeSupportId(clean.id);
  const threadPath = `supportThreads/${schoolId}`;
  const threadRef = doc(db, 'supportThreads', schoolId);
  const msgRef = doc(db, 'supportThreads', schoolId, 'messages', msgId);
  const path = `supportThreads/${schoolId}/messages/${msgId}`;

  const msgPayload = {
    id: msgId,
    schoolId,
    schoolName: clampString(clean.schoolName, 140) || 'Sekolah',
    schoolUsername: clampString(clean.schoolUsername, 60) || 'admin',
    senderRole: clean.senderRole,
    senderName: clampString(clean.senderName, 140) || 'Admin',
    category: clean.category,
    text: clampString(clean.text, 1500),
    readByMaster: Boolean(clean.readByMaster),
    readBySchool: Boolean(clean.readBySchool),
    createdAtIso: clampString(clean.createdAt, 40),
  };
  const fp = hashPayloadFingerprint(msgPayload);
  if (syncedDocFingerprints.get(path) === fp) return;

  try {
    let threadExists = knownExistingDocPaths.has(threadPath);
    if (!threadExists) {
      const threadSnap = await getDoc(threadRef);
      threadExists = threadSnap.exists();
      if (threadExists) knownExistingDocPaths.add(threadPath);
    }

    const batch = writeBatch(db);

    if (!threadExists) {
      batch.set(threadRef, {
        schoolId,
        schoolName: msgPayload.schoolName,
        schoolUsername: msgPayload.schoolUsername,
        lastMessageText: clampString(clean.text, 240),
        lastSenderRole: clean.senderRole,
        lastMessageAt: msgPayload.createdAtIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(threadRef, {
        schoolName: msgPayload.schoolName,
        schoolUsername: msgPayload.schoolUsername,
        lastMessageText: clampString(clean.text, 240),
        lastSenderRole: clean.senderRole,
        lastMessageAt: msgPayload.createdAtIso,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(msgRef, {
      ...msgPayload,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    knownExistingDocPaths.add(threadPath);
    syncedDocFingerprints.set(path, fp);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function markSupportMessagesReadInFirestore(
  schoolId: string,
  readerRole: UserRole,
  messageIds: string[]
): Promise<void> {
  if (isFirestoreQuotaBlocked()) return;
  if (!schoolId || messageIds.length === 0) return;
  const safeSchoolId = sanitizeSupportId(schoolId);
  const path = `supportThreads/${safeSchoolId}/messages`;

  try {
    const batch = writeBatch(db);
    for (const rawId of messageIds.slice(0, 40)) {
      const safeMsgId = sanitizeSupportId(rawId);
      const ref = doc(db, 'supportThreads', safeSchoolId, 'messages', safeMsgId);
      if (readerRole === 'master_admin') {
        batch.update(ref, { readByMaster: true });
      } else {
        batch.update(ref, { readBySchool: true });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadAllSupportMessagesFromFirestore(): Promise<
  SupportChatMessage[]
> {
  const path = 'supportThreads';
  try {
    const threadSnaps = await getDocs(
      query(collection(db, 'supportThreads'), limit(50))
    );
    const allMessages: SupportChatMessage[] = [];
    const nowIso = new Date().toISOString();

    await Promise.all(
      threadSnaps.docs.map(async (threadDoc) => {
        knownExistingDocPaths.add(`supportThreads/${threadDoc.id}`);
        const msgSnaps = await getDocs(
          query(
            collection(db, 'supportThreads', threadDoc.id, 'messages'),
            orderBy('createdAtIso', 'asc'),
            limit(80)
          )
        );
        msgSnaps.forEach((docSnap) => {
          const mapped = mapSupportMessageDoc(
            docSnap.id,
            docSnap.data() as Record<string, unknown>,
            nowIso
          );
          if (mapped) allMessages.push(mapped);
        });
      })
    );

    return allMessages;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeSupportThreadsFirestore(
  onThreadsChanged: (schoolIds: string[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'supportThreads';
  return onSnapshot(
    query(collection(db, 'supportThreads'), limit(60)),
    (snaps) => {
      if (snaps.metadata.hasPendingWrites) return;
      snaps.docs.forEach((d) =>
        knownExistingDocPaths.add(`supportThreads/${d.id}`)
      );
      onThreadsChanged(snaps.docs.map((d) => d.id));
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeThreadMessagesFirestore(
  schoolId: string,
  onMessages: (messages: SupportChatMessage[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const safeSchoolId = sanitizeSupportId(schoolId);
  const path = `supportThreads/${safeSchoolId}/messages`;
  return onSnapshot(
    query(
      collection(db, 'supportThreads', safeSchoolId, 'messages'),
      orderBy('createdAtIso', 'asc'),
      limit(120)
    ),
    (snaps) => {
      if (snaps.metadata.hasPendingWrites) return;
      const nowIso = new Date().toISOString();
      const list: SupportChatMessage[] = [];
      snaps.forEach((docSnap) => {
        const mapped = mapSupportMessageDoc(
          docSnap.id,
          docSnap.data() as Record<string, unknown>,
          nowIso
        );
        if (mapped) list.push(mapped);
      });
      onMessages(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}
