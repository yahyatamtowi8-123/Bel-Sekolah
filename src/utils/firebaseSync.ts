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
  disableNetwork,
  doc,
  enableNetwork,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  increment,
  limit,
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
  CustomBellNote,
  ScheduleProfileId,
  SchoolIdentity,
  SupportChatMessage,
  SyncConfig,
  UserRole,
} from '../types/bell';
import {
  FIRESTORE_DEFAULT_DATABASE_ID,
  buildFirestoreQuotaNotice,
  classifyFirestoreQuotaMetric,
  createQuotaCircuitBreaker,
  extractErrorText,
  getPacificDateKey,
  isFirestoreQuotaError,
  type FirestoreLiveQuotaReport,
  type QuotaMetricKind,
} from './firestoreQuotaGuard';
import {
  buildSupportThreadMeta,
  computeThreadSummaryAfterDelete,
  sanitizeSupportId,
  sanitizeSupportMessage,
  threadSummaryToFallbackMessage,
  type SupportThreadSummaryDoc,
} from './supportChatLogic';

export const GOOGLE_WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
] as const;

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

export interface SyncSignalPayload {
  lastUpdatedIso: string | null;
  lastUpdatedMs: number;
  updatedBy: string;
}

export interface RemoteWorkspaceState {
  schoolIdentity?: Partial<SchoolIdentity>;
  activeProfile?: ScheduleProfileId;
  masterEnabled?: boolean;
  audioSettings?: Partial<AudioSettings>;
  syncConfig?: Partial<SyncConfig>;
}

const FIRESTORE_DATABASE_ID =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  FIRESTORE_DEFAULT_DATABASE_ID;

const app = initializeApp(firebaseConfig);

export const db: Firestore =
  FIRESTORE_DATABASE_ID === '(default)'
    ? getFirestore(app)
    : getFirestore(app, FIRESTORE_DATABASE_ID);
export const auth = getAuth(app);

void setPersistence(auth, browserLocalPersistence).catch(() => {
  // Fallback safely if storage is restricted
});

// Strictly in-memory OAuth access token cache for Google Sheets & Drive APIs.
// Never persisted in localStorage or sessionStorage.
let cachedGoogleAccessToken: string | null = null;
const googleTokenListeners = new Set<(hasToken: boolean) => void>();

function setCachedGoogleAccessToken(token: string | null): void {
  const clean = token && token.trim() ? token.trim() : null;
  if (cachedGoogleAccessToken === clean) return;
  cachedGoogleAccessToken = clean;
  googleTokenListeners.forEach((listener) => {
    try {
      listener(Boolean(clean));
    } catch {
      // ignore listener errors
    }
  });
}

export function getCachedGoogleAccessToken(): string | null {
  return cachedGoogleAccessToken;
}

export function clearCachedGoogleAccessToken(): void {
  setCachedGoogleAccessToken(null);
}

export function subscribeGoogleAccessTokenStatus(
  listener: (hasToken: boolean) => void
): Unsubscribe {
  googleTokenListeners.add(listener);
  return () => {
    googleTokenListeners.delete(listener);
  };
}

export async function getFirebaseIdToken(): Promise<string | null> {
  if (!auth.currentUser) return null;
  try {
    return await auth.currentUser.getIdToken();
  } catch {
    return null;
  }
}

const QUOTA_BREAKER_KEY = `bel_sekolah_fs_quota_v1_${firebaseConfig.projectId}_${FIRESTORE_DATABASE_ID}`;
const QUOTA_PROBE_SESSION_KEY = `bel_sekolah_fs_probe_v1_${firebaseConfig.projectId}_${FIRESTORE_DATABASE_ID}`;
const quotaCircuitBreaker = createQuotaCircuitBreaker(
  QUOTA_BREAKER_KEY,
  typeof window !== 'undefined' ? window.localStorage : null
);

const quotaStatusListeners = new Set<
  (blocked: boolean, notice: string | null) => void
>();
const quotaReportListeners = new Set<(report: FirestoreLiveQuotaReport) => void>();

function readSessionWriteProbe(): {
  pacificDateKey: string;
  checkedAtIso: string;
} | null {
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

export function getFirestoreQuotaNoticeMessage(
  metric: QuotaMetricKind = 'write'
): string {
  const activeState = quotaCircuitBreaker.getState();
  const effectiveMetric =
    metric === 'unknown' ? activeState?.blockedMetric ?? 'write' : metric;
  return buildFirestoreQuotaNotice(
    firebaseConfig.projectId,
    FIRESTORE_DATABASE_ID,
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
        'Sinyal sinkronisasi Firestore (sync_signals/global) merespons normal pada sesi ini.',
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
      'Firestore hanya digunakan untuk sinyal ringan sync_signals/global (penyimpanan utama berjalan di Cloud SQL PostgreSQL).',
  };
}

let currentQuotaReport: FirestoreLiveQuotaReport = buildInitialQuotaReport();

function publishQuotaReport(
  next: FirestoreLiveQuotaReport
): FirestoreLiveQuotaReport {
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
  if (
    !blockedState &&
    (currentQuotaReport.overallStatus === 'write_exhausted' ||
      currentQuotaReport.overallStatus === 'read_exhausted')
  ) {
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
  const detectedMetric = rawError
    ? classifyFirestoreQuotaMetric(rawError)
    : 'unknown';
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

function isPermissionDeniedFirestoreError(error: unknown): boolean {
  const msg =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error).toLowerCase();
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

function sanitizeSyncActorId(raw: string): string {
  const cleaned = String(raw || 'device')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  return cleaned || 'device';
}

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
        'Perangkat sedang offline. Pengecekan sinyal Firestore memerlukan koneksi internet.',
    });
  }

  if (options?.forceWriteProbe) {
    await resetFirestoreQuotaBlockAndReconnect();
  } else if (isFirestoreQuotaBlocked()) {
    return publishQuotaReport(buildInitialQuotaReport());
  }

  const nowIso = new Date().toISOString();
  const pacificDateKey = getPacificDateKey();

  // Read probe strictly against sync_signals/global
  try {
    await getDocFromServer(doc(db, 'sync_signals', 'global'));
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
        detailMessage:
          'Server Firebase tidak terjangkau (periksa koneksi internet Anda).',
      });
    }
  }

  const existingSessionProbe = readSessionWriteProbe();
  const shouldRunWriteProbe =
    Boolean(options?.checkWrite && uid && auth.currentUser?.emailVerified) &&
    (Boolean(options?.forceWriteProbe) || !existingSessionProbe);

  if (shouldRunWriteProbe && uid) {
    try {
      if (auth.currentUser) {
        await auth.currentUser.getIdToken();
      }
      await setDoc(doc(db, 'sync_signals', 'global'), {
        last_updated: serverTimestamp(),
        updated_by: sanitizeSyncActorId(`probe_${uid}`),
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
          'Sinyal sinkronisasi Firestore (sync_signals/global) terverifikasi aktif & hemat kuota.',
      });
    } catch (writeErr) {
      if (isFirestoreQuotaError(writeErr)) {
        markFirestoreQuotaBlocked('write', writeErr);
        return getFirestoreQuotaReport();
      }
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
          ? 'Kuota baca sinyal tersedia. Tautkan akun Google terverifikasi untuk menguji tulis sinyal.'
          : 'Kuota baca sinyal tersedia dari server Firebase.',
      });
    }
  }

  return publishQuotaReport({
    overallStatus: 'available',
    readStatus: 'available',
    writeStatus: existingSessionProbe ? 'available' : 'unverified',
    realtimeStatus: 'available',
    checkedAtIso: nowIso,
    lastWriteProbeIso: existingSessionProbe?.checkedAtIso ?? null,
    pacificDateKey,
    source: 'server_probe',
    detailMessage: existingSessionProbe
      ? 'Sinyal sinkronisasi Firestore terverifikasi tersedia pada sesi ini.'
      : 'Sinyal baca Firestore tersedia. Data utama tersimpan aman di Cloud SQL PostgreSQL.',
  });
}

export async function emitFirestoreSyncSignal(
  deviceSessionId: string
): Promise<boolean> {
  if (isFirestoreQuotaBlocked()) return false;
  if (!auth.currentUser || !auth.currentUser.emailVerified) {
    return false;
  }

  const safeActor = sanitizeSyncActorId(deviceSessionId);
  try {
    await setDoc(doc(db, 'sync_signals', 'global'), {
      last_updated: serverTimestamp(),
      updated_by: safeActor,
    });
    return true;
  } catch (err) {
    if (isFirestoreQuotaError(err)) {
      markFirestoreQuotaBlocked('write', err);
      return false;
    }
    console.warn('Gagal mengirim sinyal sync_signals/global:', extractErrorText(err));
    return false;
  }
}

export function subscribeFirestoreSyncSignal(
  onSignal: (signal: SyncSignalPayload) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'sync_signals/global';
  return onSnapshot(
    doc(db, 'sync_signals', 'global'),
    (snap) => {
      if (!snap.exists()) return;
      if (snap.metadata.hasPendingWrites) return;
      const d = snap.data() as Record<string, unknown>;
      const updatedBy =
        typeof d.updated_by === 'string' ? d.updated_by.trim() : '';
      let lastUpdatedMs = 0;
      let lastUpdatedIso: string | null = null;
      const rawTs = d.last_updated;
      if (
        rawTs &&
        typeof rawTs === 'object' &&
        'toDate' in rawTs &&
        typeof (rawTs as { toDate: () => Date }).toDate === 'function'
      ) {
        const dt = (rawTs as { toDate: () => Date }).toDate();
        lastUpdatedMs = dt.getTime();
        lastUpdatedIso = dt.toISOString();
      } else if (typeof rawTs === 'string') {
        const parsed = Date.parse(rawTs);
        if (!Number.isNaN(parsed)) {
          lastUpdatedMs = parsed;
          lastUpdatedIso = new Date(parsed).toISOString();
        }
      }
      if (!updatedBy || lastUpdatedMs <= 0) return;
      onSignal({
        lastUpdatedIso,
        lastUpdatedMs,
        updatedBy,
      });
    },
    (err) => {
      if (!auth.currentUser && isPermissionDeniedFirestoreError(err)) {
        onError?.(err instanceof Error ? err : new Error(String(err)));
        return;
      }
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(
          wrapped instanceof Error ? wrapped : new Error(String(wrapped))
        );
      }
    }
  );
}

export function subscribeAuthUser(
  callback: (user: User | null) => void
): Unsubscribe {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      clearCachedGoogleAccessToken();
    }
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

function buildGoogleProvider(forceConsent = false): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of GOOGLE_WORKSPACE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters(
    forceConsent
      ? { prompt: 'consent select_account' }
      : { prompt: 'select_account' }
  );
  return provider;
}

export async function consumeGoogleRedirectResult(): Promise<User | null> {
  const result = await getRedirectResult(auth);
  if (!result) return null;
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (credential?.accessToken) {
    setCachedGoogleAccessToken(credential.accessToken);
  }
  return result.user ?? null;
}

export async function signInWithGoogleOnce(): Promise<{
  user: User | null;
  redirected: boolean;
  accessToken: string | null;
}> {
  const provider = buildGoogleProvider(false);

  try {
    const cred = await signInWithPopup(auth, provider);
    const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
    if (oauthCred?.accessToken) {
      setCachedGoogleAccessToken(oauthCred.accessToken);
    }
    return {
      user: cred.user,
      redirected: false,
      accessToken: oauthCred?.accessToken ?? cachedGoogleAccessToken,
    };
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
      return { user: null, redirected: true, accessToken: null };
    }
    throw err;
  }
}

export async function connectGoogleSheetsOAuth(): Promise<{
  user: User;
  accessToken: string;
}> {
  const provider = buildGoogleProvider(true);
  const cred = await signInWithPopup(auth, provider);
  const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
  if (!oauthCred?.accessToken) {
    throw new Error(
      'Izin akses Google Sheets/Drive tidak diperoleh. Pastikan Anda menyetujui izin akses Spreadsheet pada jendela Google.'
    );
  }
  setCachedGoogleAccessToken(oauthCred.accessToken);
  return {
    user: cred.user,
    accessToken: oauthCred.accessToken,
  };
}

export async function signOutFirebase(): Promise<void> {
  clearCachedGoogleAccessToken();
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
    startOffsetSec: Math.max(
      0,
      Math.min(10, Number(note.startOffsetSec) || 0)
    ),
    durationSec: Math.max(
      0.12,
      Math.min(4, Number(note.durationSec) || 0.7)
    ),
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
    speechPitch: Math.max(
      0.5,
      Math.min(1.6, Number(settings.speechPitch) || 1)
    ),
    voiceGender: settings.voiceGender ?? 'auto',
    voiceCharacter: clampString(
      settings.voiceCharacter || 'energik_pagi',
      40
    ),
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

// =====================================================================
// Realtime Support Chat (Admin Sekolah <-> Master Admin via Firestore)
// =====================================================================

export async function sendSupportMessageToFirestore(
  msg: SupportChatMessage
): Promise<boolean> {
  if (isFirestoreQuotaBlocked()) return false;
  const meta = buildSupportThreadMeta(msg);
  if (!meta.schoolId || !meta.lastMessageId || !meta.lastMessageText) {
    return false;
  }

  if (meta.lastSenderRole === 'master_admin' && auth.currentUser) {
    try {
      await auth.currentUser.getIdToken();
    } catch {
      // proceed with existing auth state
    }
  }

  const threadRef = doc(db, 'support_threads', meta.schoolId);
  const msgRef = doc(
    db,
    'support_threads',
    meta.schoolId,
    'messages',
    meta.lastMessageId
  );

  const batch = writeBatch(db);
  batch.set(
    threadRef,
    {
      schoolId: meta.schoolId,
      schoolName: meta.schoolName,
      schoolUsername: meta.schoolUsername,
      lastMessageId: meta.lastMessageId,
      lastMessageText: meta.lastMessageText,
      lastSenderRole: meta.lastSenderRole,
      lastCategory: meta.lastCategory,
      lastCreatedAt: meta.lastCreatedAt,
      unreadForMaster:
        meta.lastSenderRole === 'school_admin' ? increment(1) : 0,
      unreadForSchool:
        meta.lastSenderRole === 'master_admin' ? increment(1) : 0,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  const senderName =
    (
      msg.senderName ||
      (meta.lastSenderRole === 'master_admin'
        ? 'Master Admin'
        : meta.schoolName)
    )
      .trim()
      .slice(0, 140) || 'Admin';

  batch.set(msgRef, {
    id: meta.lastMessageId,
    schoolId: meta.schoolId,
    schoolName: meta.schoolName,
    schoolUsername: meta.schoolUsername,
    senderRole: meta.lastSenderRole,
    senderName,
    category: meta.lastCategory,
    text: meta.lastMessageText,
    readByMaster: meta.lastSenderRole === 'master_admin',
    readBySchool: meta.lastSenderRole === 'school_admin',
    createdAt: meta.lastCreatedAt,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return true;
  } catch (err) {
    if (isFirestoreQuotaError(err)) {
      markFirestoreQuotaBlocked('write', err);
      return false;
    }
    console.warn(
      'Gagal mengirim pesan chat ke Firestore:',
      extractErrorText(err)
    );
    return false;
  }
}

export async function markSupportThreadReadInFirestore(
  schoolId: string,
  readerRole: UserRole,
  messageIds: string[]
): Promise<boolean> {
  if (isFirestoreQuotaBlocked()) return false;
  const safeSchoolId = sanitizeSupportId(schoolId);
  if (!safeSchoolId) return false;
  if (readerRole === 'master_admin' && !auth.currentUser) {
    return false;
  }

  const threadRef = doc(db, 'support_threads', safeSchoolId);
  try {
    const threadSnap = await getDoc(threadRef);
    if (!threadSnap.exists()) return false;

    const unreadField =
      readerRole === 'master_admin' ? 'unreadForMaster' : 'unreadForSchool';
    const msgReadField =
      readerRole === 'master_admin' ? 'readByMaster' : 'readBySchool';

    const uniqueIds = Array.from(
      new Set(
        messageIds
          .map((id) => sanitizeSupportId(id))
          .filter((id) => Boolean(id))
      )
    ).slice(0, 40);

    const batch = writeBatch(db);
    batch.update(threadRef, {
      [unreadField]: 0,
      updatedAt: serverTimestamp(),
    });
    for (const msgId of uniqueIds) {
      batch.update(
        doc(db, 'support_threads', safeSchoolId, 'messages', msgId),
        {
          [msgReadField]: true,
          updatedAt: serverTimestamp(),
        }
      );
    }

    try {
      await batch.commit();
      return true;
    } catch (batchErr) {
      if (isFirestoreQuotaError(batchErr)) {
        markFirestoreQuotaBlocked('write', batchErr);
        return false;
      }
      // Fallback: update thread unread counter and individual docs if a stale local ID wasn't in Firestore
      await updateDoc(threadRef, {
        [unreadField]: 0,
        updatedAt: serverTimestamp(),
      });
      if (uniqueIds.length > 0) {
        await Promise.allSettled(
          uniqueIds.map((msgId) =>
            updateDoc(
              doc(db, 'support_threads', safeSchoolId, 'messages', msgId),
              {
                [msgReadField]: true,
                updatedAt: serverTimestamp(),
              }
            )
          )
        );
      }
      return true;
    }
  } catch (err) {
    if (isFirestoreQuotaError(err)) {
      markFirestoreQuotaBlocked('write', err);
      return false;
    }
    return false;
  }
}

export async function fetchSupportMessagesFromFirestore(options: {
  isMasterAdmin: boolean;
  schoolId?: string;
}): Promise<SupportChatMessage[]> {
  if (isFirestoreQuotaBlocked()) return [];
  const results: SupportChatMessage[] = [];

  try {
    if (options.isMasterAdmin) {
      if (!auth.currentUser) return [];
      const threadsSnap = await getDocs(
        query(
          collection(db, 'support_threads'),
          orderBy('updatedAt', 'desc'),
          limit(100)
        )
      );
      threadsSnap.forEach((docSnap) => {
        const preview = threadSummaryToFallbackMessage(
          docSnap.data() as Partial<SupportThreadSummaryDoc>
        );
        if (preview) results.push(preview);
      });
    }

    if (options.schoolId) {
      const safeSchoolId = sanitizeSupportId(options.schoolId);
      const msgsSnap = await getDocs(
        query(
          collection(db, 'support_threads', safeSchoolId, 'messages'),
          orderBy('createdAt', 'asc'),
          limit(100)
        )
      );
      msgsSnap.forEach((docSnap) => {
        const clean = sanitizeSupportMessage(
          docSnap.data() as Partial<SupportChatMessage>
        );
        if (clean) results.push(clean);
      });
    }
    return results;
  } catch (err) {
    if (isFirestoreQuotaError(err)) {
      markFirestoreQuotaBlocked('read', err);
      return [];
    }
    console.warn(
      'Gagal memuat pesan chat dari Firestore:',
      extractErrorText(err)
    );
    return results;
  }
}

export async function deleteSupportMessagesInFirestore(options: {
  schoolId: string;
  messageIds: string[];
  remainingMessages: SupportChatMessage[];
  clearAll?: boolean;
}): Promise<boolean> {
  if (isFirestoreQuotaBlocked()) return false;
  const safeSchoolId = sanitizeSupportId(options.schoolId);
  if (!safeSchoolId) return false;

  const threadRef = doc(db, 'support_threads', safeSchoolId);
  const idsToDelete = new Set<string>(
    options.messageIds
      .map((id) => sanitizeSupportId(id))
      .filter((id) => Boolean(id))
  );

  try {
    if (options.clearAll) {
      const existingSnap = await getDocs(
        query(
          collection(db, 'support_threads', safeSchoolId, 'messages'),
          limit(150)
        )
      );
      existingSnap.forEach((docSnap) => {
        const cleanId = sanitizeSupportId(docSnap.id);
        if (cleanId) idsToDelete.add(cleanId);
      });
    }

    const threadSnap = await getDoc(threadRef);
    const idList = Array.from(idsToDelete);

    for (let i = 0; i < idList.length; i += 400) {
      const chunk = idList.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const msgId of chunk) {
        batch.delete(doc(db, 'support_threads', safeSchoolId, 'messages', msgId));
      }
      await batch.commit();
    }

    if (threadSnap.exists()) {
      const summary = options.clearAll
        ? null
        : computeThreadSummaryAfterDelete(options.remainingMessages);
      if (!summary) {
        const batch = writeBatch(db);
        batch.delete(threadRef);
        await batch.commit();
      } else {
        const existingData = threadSnap.data() as Partial<SupportThreadSummaryDoc>;
        const existingUnreadMaster =
          typeof existingData.unreadForMaster === 'number' &&
          Number.isFinite(existingData.unreadForMaster)
            ? Math.max(0, Math.round(existingData.unreadForMaster))
            : summary.unreadForMaster;
        const existingUnreadSchool =
          typeof existingData.unreadForSchool === 'number' &&
          Number.isFinite(existingData.unreadForSchool)
            ? Math.max(0, Math.round(existingData.unreadForSchool))
            : summary.unreadForSchool;

        await updateDoc(threadRef, {
          lastMessageId: summary.lastMessageId,
          lastMessageText: summary.lastMessageText,
          lastSenderRole: summary.lastSenderRole,
          lastCategory: summary.lastCategory,
          lastCreatedAt: summary.lastCreatedAt,
          unreadForMaster: Math.min(summary.unreadForMaster, existingUnreadMaster),
          unreadForSchool: Math.min(summary.unreadForSchool, existingUnreadSchool),
          updatedAt: serverTimestamp(),
        });
      }
    }

    return true;
  } catch (err) {
    if (isFirestoreQuotaError(err)) {
      markFirestoreQuotaBlocked('write', err);
      return false;
    }
    console.warn(
      'Gagal menghapus pesan chat di Firestore:',
      extractErrorText(err)
    );
    return false;
  }
}

export function subscribeFirestoreSupportThreads(
  onUpdate: (payload: {
    messages: SupportChatMessage[];
    readClearedSchoolIdsForMaster: string[];
    removedSchoolIds: string[];
  }) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'support_threads';
  const q = query(
    collection(db, 'support_threads'),
    orderBy('updatedAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const messages: SupportChatMessage[] = [];
      const readClearedSchoolIdsForMaster: string[] = [];
      const removedSchoolIds: string[] = [];
      snap.docChanges().forEach((change) => {
        if (change.type === 'removed') {
          removedSchoolIds.push(sanitizeSupportId(change.doc.id));
        }
      });
      snap.forEach((docSnap) => {
        const data = docSnap.data() as Partial<SupportThreadSummaryDoc>;
        const preview = threadSummaryToFallbackMessage(data);
        if (preview) {
          messages.push(preview);
        }
        if (
          typeof data.schoolId === 'string' &&
          data.unreadForMaster === 0
        ) {
          readClearedSchoolIdsForMaster.push(sanitizeSupportId(data.schoolId));
        }
      });
      onUpdate({
        messages,
        readClearedSchoolIdsForMaster,
        removedSchoolIds,
      });
    },
    (err) => {
      if (!auth.currentUser && isPermissionDeniedFirestoreError(err)) {
        onError?.(err instanceof Error ? err : new Error(String(err)));
        return;
      }
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(
          wrapped instanceof Error ? wrapped : new Error(String(wrapped))
        );
      }
    }
  );
}

export function subscribeFirestoreSupportThreadMessages(
  schoolId: string,
  onMessages: (
    messages: SupportChatMessage[],
    removedIds: string[]
  ) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const safeSchoolId = sanitizeSupportId(schoolId);
  const path = `support_threads/${safeSchoolId}/messages`;
  const q = query(
    collection(db, 'support_threads', safeSchoolId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: SupportChatMessage[] = [];
      const removedIds: string[] = [];
      snap.docChanges().forEach((change) => {
        if (change.type === 'removed') {
          removedIds.push(sanitizeSupportId(change.doc.id));
        }
      });
      snap.forEach((docSnap) => {
        const clean = sanitizeSupportMessage(
          docSnap.data() as Partial<SupportChatMessage>
        );
        if (clean) {
          list.push(clean);
        }
      });
      onMessages(list, removedIds);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(
          wrapped instanceof Error ? wrapped : new Error(String(wrapped))
        );
      }
    }
  );
}

