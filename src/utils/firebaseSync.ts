import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  getAuth,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AudioSettings,
  BroadcastLogEntry,
  CustomAnnouncementPreset,
  GlobalAppSettings,
  ProfileSchedulesMap,
  ScheduleProfileId,
  SchoolActivityEntry,
  SchoolIdentity,
  SyncConfig,
  WeeklySchedule,
} from '../types/bell';
import { ORDERED_DAYS, sortScheduleItems } from './scheduleLogic';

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

function createFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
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
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function subscribeAuthUser(
  callback: (user: User | null) => void
): Unsubscribe {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogleOnce(): Promise<User> {
  await setPersistence(auth, browserLocalPersistence).catch(() => {});
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

function clampString(value: string | null | undefined, maxLen: number): string {
  return String(value ?? '').slice(0, maxLen);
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
    bellVolume: Math.max(0, Math.min(1, Number(settings.bellVolume) || 0)),
    bellSoundMuted: Boolean(settings.bellSoundMuted),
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
      Math.min(15, Math.round(settings.preBellMinutesBefore ?? 2))
    ),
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
  const path = `schools/${uid}`;
  const ref = doc(db, 'schools', uid);
  const sanitizedAudio = sanitizeAudioSettingsForFirestore(data.audioSettings);
  const schoolName =
    clampString(data.schoolIdentity.name.trim(), 120) || 'Sekolah';
  const schoolSubtitle = clampString(data.schoolIdentity.subtitle, 160);
  const appsScriptUrl = clampString(data.syncConfig.appsScriptUrl.trim(), 400);
  const spreadsheetUrl = clampString(data.syncConfig.spreadsheetUrl.trim(), 400);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerUid: uid,
        schoolName,
        schoolSubtitle,
        activeProfile: data.activeProfile,
        masterEnabled: Boolean(data.masterEnabled),
        audioSettings: sanitizedAudio,
        appsScriptUrl,
        spreadsheetUrl,
        autoSyncEnabled: Boolean(data.syncConfig.autoSyncEnabled),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        schoolName,
        schoolSubtitle,
        activeProfile: data.activeProfile,
        masterEnabled: Boolean(data.masterEnabled),
        audioSettings: sanitizedAudio,
        appsScriptUrl,
        spreadsheetUrl,
        autoSyncEnabled: Boolean(data.syncConfig.autoSyncEnabled),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function pushProfileSchedulesToFirestore(
  uid: string,
  profileSchedules: ProfileSchedulesMap
): Promise<void> {
  const profileKeys: Array<Exclude<ScheduleProfileId, 'libur'>> = [
    'reguler',
    'ujian',
    'ramadhan',
  ];

  for (const profileId of profileKeys) {
    const path = `schools/${uid}/profileSchedules/${profileId}`;
    const ref = doc(db, 'schools', uid, 'profileSchedules', profileId);
    const weekly = sanitizeWeeklyScheduleForFirestore(profileSchedules[profileId]);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          ownerUid: uid,
          profileId,
          ...weekly,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          ...weekly,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}

export async function pushBroadcastLogToFirestore(
  uid: string,
  entry: BroadcastLogEntry
): Promise<void> {
  const safeId = entry.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `schools/${uid}/broadcastLogs/${safeId}`;
  try {
    await setDoc(doc(db, 'schools', uid, 'broadcastLogs', safeId), {
      ownerUid: uid,
      timeLabel: clampString(entry.timeLabel, 12),
      title: clampString(entry.title, 140) || 'Siaran Bel',
      source: entry.source,
      languageMode: entry.languageMode,
      status: entry.status,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function pushCustomPresetToFirestore(
  uid: string,
  preset: CustomAnnouncementPreset
): Promise<void> {
  const safeId = preset.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `schools/${uid}/customPresets/${safeId}`;
  try {
    await setDoc(doc(db, 'schools', uid, 'customPresets', safeId), {
      ownerUid: uid,
      title: clampString(preset.title, 120) || 'Preset',
      textId: clampString(preset.textId, 1000) || '-',
      textEn: clampString(preset.textEn, 1000) || '-',
      createdAt: serverTimestamp(),
    });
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
    const snap = await getDoc(doc(db, 'schools', uid));
    if (snap.exists()) {
      const d = snap.data();
      workspace = {
        schoolIdentity: {
          name: typeof d.schoolName === 'string' ? d.schoolName : undefined,
          subtitle:
            typeof d.schoolSubtitle === 'string' ? d.schoolSubtitle : undefined,
        },
        activeProfile: d.activeProfile,
        masterEnabled:
          typeof d.masterEnabled === 'boolean' ? d.masterEnabled : undefined,
        audioSettings: d.audioSettings,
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
    const snaps = await getDocs(
      collection(db, 'schools', uid, 'profileSchedules')
    );
    snaps.forEach((docSnap) => {
      const id = docSnap.id as Exclude<ScheduleProfileId, 'libur'>;
      if (id === 'reguler' || id === 'ujian' || id === 'ramadhan') {
        const d = docSnap.data();
        profileSchedules[id] = {
          senin: Array.isArray(d.senin) ? d.senin : [],
          selasa: Array.isArray(d.selasa) ? d.selasa : [],
          rabu: Array.isArray(d.rabu) ? d.rabu : [],
          kamis: Array.isArray(d.kamis) ? d.kamis : [],
          jumat: Array.isArray(d.jumat) ? d.jumat : [],
          sabtu: Array.isArray(d.sabtu) ? d.sabtu : [],
        };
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
      const d = snap.data();
      onWorkspaceUpdate({
        schoolIdentity: {
          name: typeof d.schoolName === 'string' ? d.schoolName : undefined,
          subtitle:
            typeof d.schoolSubtitle === 'string' ? d.schoolSubtitle : undefined,
        },
        activeProfile: d.activeProfile,
        masterEnabled:
          typeof d.masterEnabled === 'boolean' ? d.masterEnabled : undefined,
        audioSettings: d.audioSettings,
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

export async function pushSchoolAccountToFirestore(
  account: import('../types/bell').SchoolAccount
): Promise<void> {
  const safeId = account.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `schoolAccounts/${safeId}`;
  const ref = doc(db, 'schoolAccounts', safeId);

  const basePayload = {
    id: safeId,
    username: clampString(account.username.toLowerCase(), 40),
    schoolName: clampString(account.schoolName, 140),
    npsn: clampString(account.npsn, 8),
    email: clampString(account.email, 160),
    phone: clampString(account.phone, 30),
    passwordHash: clampString(account.passwordHash, 200),
    status: account.status,
    role: 'school_admin' as const,
    ownerUid: account.ownerUid ? clampString(account.ownerUid, 128) : null,
    approvedAt: account.approvedAt ? clampString(account.approvedAt, 60) : null,
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...basePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...basePayload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncSchoolAccountsToFirestore(
  accounts: import('../types/bell').SchoolAccount[]
): Promise<void> {
  for (const acc of accounts) {
    await pushSchoolAccountToFirestore(acc);
  }
}

export async function loadSchoolAccountsFromFirestore(): Promise<
  import('../types/bell').SchoolAccount[]
> {
  const path = 'schoolAccounts';
  try {
    const snaps = await getDocs(collection(db, 'schoolAccounts'));
    const list: import('../types/bell').SchoolAccount[] = [];
    const nowIso = new Date().toISOString();
    snaps.forEach((docSnap) => {
      const d = docSnap.data();
      if (
        typeof d.username === 'string' &&
        typeof d.schoolName === 'string' &&
        typeof d.passwordHash === 'string'
      ) {
        list.push({
          id: typeof d.id === 'string' ? d.id : docSnap.id,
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
          createdAt: toIsoStringSafe(d.createdAt, nowIso),
          updatedAt: toIsoStringSafe(d.updatedAt, nowIso),
        });
      }
    });
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteSchoolAccountFromFirestore(
  schoolId: string
): Promise<void> {
  const safeId = schoolId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `schoolAccounts/${safeId}`;
  try {
    const { deleteDoc } = await import('firebase/firestore');
    await deleteDoc(doc(db, 'schoolAccounts', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function pushGlobalSettingsToFirestore(
  settings: GlobalAppSettings,
  updatedByEmail: string
): Promise<void> {
  const path = 'appSettings/global';
  const safeLogo =
    settings.masterLogoDataUrl &&
    settings.masterLogoDataUrl.length <= 180000
      ? settings.masterLogoDataUrl
      : null;

  try {
    await setDoc(doc(db, 'appSettings', 'global'), {
      showAuthorCredit: Boolean(settings.showAuthorCredit),
      masterLogoDataUrl: safeLogo,
      appsScriptUrl: clampString(settings.appsScriptUrl.trim(), 400),
      spreadsheetUrl: clampString(settings.spreadsheetUrl.trim(), 400),
      updatedBy: clampString(updatedByEmail || 'master_admin', 160),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchGlobalSettingsFromFirestore(): Promise<
  Partial<GlobalAppSettings> | null
> {
  try {
    const snap = await getDoc(doc(db, 'appSettings', 'global'));
    if (!snap.exists()) return null;
    const d = snap.data();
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
      appsScriptUrl:
        typeof d.appsScriptUrl === 'string' ? d.appsScriptUrl : undefined,
      spreadsheetUrl:
        typeof d.spreadsheetUrl === 'string' ? d.spreadsheetUrl : undefined,
    };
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
      const d = snap.data();
      onChange({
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
        appsScriptUrl:
          typeof d.appsScriptUrl === 'string' ? d.appsScriptUrl : undefined,
        spreadsheetUrl:
          typeof d.spreadsheetUrl === 'string' ? d.spreadsheetUrl : undefined,
      });
    },
    () => {
      // Ignore quietly when offline
    }
  );
}

export async function pushSchoolActivityToFirestore(
  entry: SchoolActivityEntry
): Promise<void> {
  const safeId = entry.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `schoolActivities/${safeId}`;
  try {
    await setDoc(doc(db, 'schoolActivities', safeId), {
      id: safeId,
      schoolId: clampString(entry.schoolId, 128) || 'unknown',
      schoolName: clampString(entry.schoolName, 140) || 'Sekolah',
      username: clampString(entry.username, 60) || 'admin',
      actionType: entry.actionType,
      description: clampString(entry.description, 500) || '-',
      timeLabel: clampString(entry.timeLabel, 12) || '00:00:00',
      timestamp: clampString(entry.timestamp, 40) || new Date().toISOString(),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadSchoolActivitiesFromFirestore(): Promise<
  SchoolActivityEntry[]
> {
  const path = 'schoolActivities';
  try {
    const snaps = await getDocs(collection(db, 'schoolActivities'));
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
