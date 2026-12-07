import type {
  AppearanceSettings,
  AudioSettings,
  BroadcastLogEntry,
  CustomAnnouncementPreset,
  GlobalAppSettings,
  ProfileSchedulesMap,
  ScheduleProfileId,
  SchoolAccount,
  SchoolActivityEntry,
  SchoolApprovalStatus,
  SchoolIdentity,
  SupportChatCategory,
  SupportChatMessage,
  SyncConfig,
  UserRole,
} from '../types/bell';
import { getFirebaseIdToken } from './firebaseSync';
import {
  createDeviceSessionId,
  isJsonApiResponse,
  resolveNextSyncTimestamp,
} from './hybridSyncLogic';

const DEVICE_SESSION_STORAGE_KEY = 'bel_sekolah_device_session_id_v1';
const SCHOOL_TOKEN_STORAGE_KEY = 'bel_sekolah_sql_school_token_v1';

let inMemorySchoolToken: string | null = null;
let cachedDeviceSessionId: string | null = null;
let netlifyFunctionsAbsentForSession = false;

export function getDeviceSessionId(): string {
  if (cachedDeviceSessionId) return cachedDeviceSessionId;
  if (typeof window !== 'undefined') {
    try {
      const existing = window.sessionStorage.getItem(DEVICE_SESSION_STORAGE_KEY);
      if (existing && /^[a-zA-Z0-9_-]{4,128}$/.test(existing)) {
        cachedDeviceSessionId = existing;
        return existing;
      }
      const generated = createDeviceSessionId('dev');
      window.sessionStorage.setItem(DEVICE_SESSION_STORAGE_KEY, generated);
      cachedDeviceSessionId = generated;
      return generated;
    } catch {
      // fall through
    }
  }
  cachedDeviceSessionId = createDeviceSessionId('dev');
  return cachedDeviceSessionId;
}

export function setSchoolSessionToken(token: string | null): void {
  const clean = token && token.trim() ? token.trim() : null;
  inMemorySchoolToken = clean;
  if (typeof window !== 'undefined') {
    try {
      if (clean) {
        window.localStorage.setItem(SCHOOL_TOKEN_STORAGE_KEY, clean);
      } else {
        window.localStorage.removeItem(SCHOOL_TOKEN_STORAGE_KEY);
      }
    } catch {
      // ignore storage failure
    }
  }
}

export function getSchoolSessionToken(): string | null {
  if (inMemorySchoolToken) return inMemorySchoolToken;
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(SCHOOL_TOKEN_STORAGE_KEY);
      if (saved && saved.trim()) {
        inMemorySchoolToken = saved.trim();
        return inMemorySchoolToken;
      }
    } catch {
      // ignore
    }
  }
  return null;
}

export interface HybridSyncWorkspacePayload {
  schoolId: string;
  schoolIdentity: Partial<SchoolIdentity>;
  activeProfile: ScheduleProfileId;
  masterEnabled: boolean;
  audioSettings?: Partial<AudioSettings>;
  profileSchedules?: Partial<ProfileSchedulesMap>;
  customPresets?: CustomAnnouncementPreset[];
  broadcastLog?: BroadcastLogEntry[];
  appearanceSettings?: Partial<AppearanceSettings>;
  syncConfig?: Partial<SyncConfig>;
  updatedAt?: string;
}

export interface HybridSyncDataResponse {
  available: boolean;
  configured: boolean;
  incremental: boolean;
  serverTime: string | null;
  scope?: 'master_admin' | 'school_admin' | 'public';
  globalSettings: GlobalAppSettings | null;
  accounts: SchoolAccount[];
  activities: SchoolActivityEntry[];
  supportMessages: SupportChatMessage[];
  workspace: HybridSyncWorkspacePayload | null;
  error?: string;
}

async function buildApiHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const idToken = await getFirebaseIdToken();
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  }
  const schoolToken = getSchoolSessionToken();
  if (schoolToken) {
    headers['X-School-Token'] = schoolToken;
  }
  return headers;
}

async function requestHybridApi<T extends Record<string, unknown>>(
  endpoint: string,
  init?: RequestInit,
  options?: { forceProbe?: boolean }
): Promise<{
  available: boolean;
  configured: boolean;
  status: number;
  data: T | null;
  error?: string;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      available: false,
      configured: false,
      status: 0,
      data: null,
      error: 'Perangkat sedang offline.',
    };
  }

  if (netlifyFunctionsAbsentForSession && !options?.forceProbe) {
    return {
      available: false,
      configured: false,
      status: 404,
      data: null,
    };
  }

  try {
    const authHeaders = await buildApiHeaders();
    const res = await fetch(endpoint, {
      ...init,
      headers: {
        ...authHeaders,
        ...(init?.headers ?? {}),
      },
    });

    const contentType = res.headers.get('content-type');
    if (!isJsonApiResponse(contentType, res.status)) {
      if (res.status === 404) {
        netlifyFunctionsAbsentForSession = true;
      }
      return {
        available: false,
        configured: false,
        status: res.status,
        data: null,
      };
    }

    netlifyFunctionsAbsentForSession = false;

    const parsed = (await res.json()) as T & {
      ok?: boolean;
      configured?: boolean;
      unconfigured?: boolean;
      error?: string;
    };

    if (
      parsed.unconfigured === true ||
      parsed.configured === false ||
      res.status === 503
    ) {
      return {
        available: false,
        configured: false,
        status: res.status,
        data: parsed,
        error: parsed.error,
      };
    }

    return {
      available: res.ok,
      configured: true,
      status: res.status,
      data: parsed,
      error: res.ok ? undefined : parsed.error,
    };
  } catch (err) {
    return {
      available: false,
      configured: false,
      status: 0,
      data: null,
      error: err instanceof Error ? err.message : 'Koneksi server gagal.',
    };
  }
}

export async function hybridFetchSyncData(
  since?: string | null,
  options?: { forceProbe?: boolean }
): Promise<HybridSyncDataResponse> {
  const qs = since ? `?since=${encodeURIComponent(since)}` : '';
  const res = await requestHybridApi<{
    scope?: 'master_admin' | 'school_admin' | 'public';
    incremental?: boolean;
    serverTime?: string;
    globalSettings?: GlobalAppSettings | null;
    accounts?: SchoolAccount[];
    activities?: SchoolActivityEntry[];
    supportMessages?: SupportChatMessage[];
    workspace?: HybridSyncWorkspacePayload | null;
  }>(
    `/.netlify/functions/sync-data${qs}`,
    {
      method: 'GET',
    },
    options
  );

  if (!res.configured || !res.data) {
    return {
      available: false,
      configured: false,
      incremental: Boolean(since),
      serverTime: since ?? null,
      globalSettings: null,
      accounts: [],
      activities: [],
      supportMessages: [],
      workspace: null,
      error: res.error,
    };
  }

  return {
    available: res.available,
    configured: true,
    incremental: Boolean(res.data.incremental ?? since),
    serverTime: resolveNextSyncTimestamp(
      since ?? null,
      res.data.serverTime ?? null
    ),
    scope: res.data.scope,
    globalSettings: res.data.globalSettings ?? null,
    accounts: Array.isArray(res.data.accounts) ? res.data.accounts : [],
    activities: Array.isArray(res.data.activities) ? res.data.activities : [],
    supportMessages: Array.isArray(res.data.supportMessages)
      ? res.data.supportMessages
      : [],
    workspace: res.data.workspace ?? null,
    error: res.error,
  };
}

export async function hybridSaveGlobalSettings(
  settings: GlobalAppSettings
): Promise<{
  ok: boolean;
  configured: boolean;
  serverTime?: string;
  settings?: GlobalAppSettings;
  error?: string;
}> {
  const res = await requestHybridApi<{
    serverTime?: string;
    settings?: GlobalAppSettings;
  }>('/.netlify/functions/global-settings', {
    method: 'POST',
    body: JSON.stringify(settings),
  });
  return {
    ok: res.available,
    configured: res.configured,
    serverTime: res.data?.serverTime,
    settings: res.data?.settings,
    error: res.error,
  };
}

export async function hybridCheckSchoolDuplicate(input: {
  schoolName: string;
  npsn: string;
  email: string;
}): Promise<{
  configured: boolean;
  schoolNameTaken: boolean;
  npsnTaken: boolean;
  emailTaken: boolean;
}> {
  const res = await requestHybridApi<{
    schoolNameTaken?: boolean;
    npsnTaken?: boolean;
    emailTaken?: boolean;
  }>('/.netlify/functions/school-accounts', {
    method: 'POST',
    body: JSON.stringify({
      action: 'check_duplicate',
      ...input,
    }),
  });
  return {
    configured: res.configured,
    schoolNameTaken: Boolean(res.data?.schoolNameTaken),
    npsnTaken: Boolean(res.data?.npsnTaken),
    emailTaken: Boolean(res.data?.emailTaken),
  };
}

export async function hybridRegisterSchoolAccount(
  account: SchoolAccount
): Promise<{
  ok: boolean;
  configured: boolean;
  status: number;
  account?: SchoolAccount;
  serverTime?: string;
  error?: string;
}> {
  const res = await requestHybridApi<{
    account?: SchoolAccount;
    serverTime?: string;
  }>('/.netlify/functions/school-accounts', {
    method: 'POST',
    body: JSON.stringify({
      action: 'register',
      account,
    }),
  });
  return {
    ok: res.available,
    configured: res.configured,
    status: res.status,
    account: res.data?.account,
    serverTime: res.data?.serverTime,
    error: res.error,
  };
}

export async function hybridLoginSchoolAccount(input: {
  identifier: string;
  password: string;
}): Promise<{
  ok: boolean;
  configured: boolean;
  status: number;
  reason?: string;
  account?: SchoolAccount;
  schoolToken?: string;
  serverTime?: string;
  error?: string;
}> {
  const res = await requestHybridApi<{
    reason?: string;
    account?: SchoolAccount;
    schoolToken?: string;
    serverTime?: string;
  }>('/.netlify/functions/school-accounts', {
    method: 'POST',
    body: JSON.stringify({
      action: 'login',
      ...input,
    }),
  });
  if (res.available && res.data?.schoolToken) {
    setSchoolSessionToken(res.data.schoolToken);
  }
  return {
    ok: res.available,
    configured: res.configured,
    status: res.status,
    reason: res.data?.reason,
    account: res.data?.account,
    schoolToken: res.data?.schoolToken,
    serverTime: res.data?.serverTime,
    error: res.error,
  };
}

export async function hybridResetSchoolPassword(input: {
  username: string;
  npsn: string;
  email: string;
  newPasswordHash: string;
}): Promise<{
  ok: boolean;
  configured: boolean;
  status: number;
  account?: SchoolAccount;
  serverTime?: string;
  error?: string;
}> {
  const res = await requestHybridApi<{
    account?: SchoolAccount;
    serverTime?: string;
  }>('/.netlify/functions/school-accounts', {
    method: 'POST',
    body: JSON.stringify({
      action: 'reset_password',
      ...input,
    }),
  });
  return {
    ok: res.available,
    configured: res.configured,
    status: res.status,
    account: res.data?.account,
    serverTime: res.data?.serverTime,
    error: res.error,
  };
}

export async function hybridClaimProTrial(schoolId: string): Promise<{
  ok: boolean;
  configured: boolean;
  account?: SchoolAccount;
  serverTime?: string;
  error?: string;
}> {
  const res = await requestHybridApi<{
    account?: SchoolAccount;
    serverTime?: string;
  }>('/.netlify/functions/school-accounts', {
    method: 'POST',
    body: JSON.stringify({
      action: 'claim_trial',
      schoolId,
    }),
  });
  return {
    ok: res.available,
    configured: res.configured,
    account: res.data?.account,
    serverTime: res.data?.serverTime,
    error: res.error,
  };
}

export async function hybridSubmitProPayment(input: {
  schoolId: string;
  methodId: string;
  methodTitle: string;
  note?: string;
  proofDataUrl?: string | null;
  proofName?: string | null;
  proofMime?: string | null;
  proofSizeBytes?: number;
}): Promise<{
  ok: boolean;
  configured: boolean;
  account?: SchoolAccount;
  serverTime?: string;
  error?: string;
}> {
  const res = await requestHybridApi<{
    account?: SchoolAccount;
    serverTime?: string;
  }>('/.netlify/functions/school-accounts', {
    method: 'POST',
    body: JSON.stringify({
      action: 'submit_pro_payment',
      ...input,
    }),
  });
  return {
    ok: res.available,
    configured: res.configured,
    account: res.data?.account,
    serverTime: res.data?.serverTime,
    error: res.error,
  };
}

export async function hybridUpdateSchoolStatus(
  schoolId: string,
  status: SchoolApprovalStatus
): Promise<{
  ok: boolean;
  configured: boolean;
  account?: SchoolAccount;
  serverTime?: string;
  error?: string;
}> {
  const res = await requestHybridApi<{
    account?: SchoolAccount;
    serverTime?: string;
  }>('/.netlify/functions/school-accounts', {
    method: 'PUT',
    body: JSON.stringify({
      action: 'update_status',
      schoolId,
      status,
    }),
  });
  return {
    ok: res.available,
    configured: res.configured,
    account: res.data?.account,
    serverTime: res.data?.serverTime,
    error: res.error,
  };
}

export async function hybridUpdateSchoolPro(input: {
  schoolId: string;
  proStatus: 'none' | 'pending' | 'active' | 'expired';
  proActivatedAt?: string | null;
  proExpiresAt?: string | null;
}): Promise<{
  ok: boolean;
  configured: boolean;
  account?: SchoolAccount;
  serverTime?: string;
  error?: string;
}> {
  const res = await requestHybridApi<{
    account?: SchoolAccount;
    serverTime?: string;
  }>('/.netlify/functions/school-accounts', {
    method: 'PUT',
    body: JSON.stringify({
      action: 'update_pro',
      ...input,
    }),
  });
  return {
    ok: res.available,
    configured: res.configured,
    account: res.data?.account,
    serverTime: res.data?.serverTime,
    error: res.error,
  };
}

export async function hybridUpsertSchoolAccount(
  account: SchoolAccount
): Promise<{
  ok: boolean;
  configured: boolean;
  account?: SchoolAccount;
  serverTime?: string;
  error?: string;
}> {
  const res = await requestHybridApi<{
    account?: SchoolAccount;
    serverTime?: string;
  }>('/.netlify/functions/school-accounts', {
    method: 'PUT',
    body: JSON.stringify({
      action: 'upsert',
      schoolId: account.id,
      account,
    }),
  });
  return {
    ok: res.available,
    configured: res.configured,
    account: res.data?.account,
    serverTime: res.data?.serverTime,
    error: res.error,
  };
}

export async function hybridDeleteSchoolAccount(schoolId: string): Promise<{
  ok: boolean;
  configured: boolean;
  serverTime?: string;
  error?: string;
}> {
  const res = await requestHybridApi<{
    deletedId?: string;
    serverTime?: string;
  }>(`/.netlify/functions/school-accounts?id=${encodeURIComponent(schoolId)}`, {
    method: 'DELETE',
  });
  return {
    ok: res.available,
    configured: res.configured,
    serverTime: res.data?.serverTime,
    error: res.error,
  };
}

export async function hybridSaveWorkspace(payload: {
  schoolId?: string;
  schoolIdentity: SchoolIdentity;
  activeProfile: ScheduleProfileId;
  masterEnabled: boolean;
  audioSettings: AudioSettings;
  profileSchedules: ProfileSchedulesMap;
  customPresets: CustomAnnouncementPreset[];
  broadcastLog: BroadcastLogEntry[];
  appearanceSettings: AppearanceSettings;
  syncConfig: SyncConfig;
}): Promise<{
  ok: boolean;
  configured: boolean;
  serverTime?: string;
  error?: string;
}> {
  const res = await requestHybridApi<{
    serverTime?: string;
  }>('/.netlify/functions/workspaces', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return {
    ok: res.available,
    configured: res.configured,
    serverTime: res.data?.serverTime,
    error: res.error,
  };
}

export async function hybridSendSupportMessage(input: {
  id: string;
  schoolId: string;
  schoolName: string;
  schoolUsername: string;
  senderRole: UserRole;
  senderName: string;
  category: SupportChatCategory;
  text: string;
  createdAt: string;
}): Promise<{
  ok: boolean;
  configured: boolean;
  message?: SupportChatMessage;
  serverTime?: string;
  error?: string;
}> {
  const res = await requestHybridApi<{
    message?: SupportChatMessage;
    serverTime?: string;
  }>('/.netlify/functions/support-messages', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return {
    ok: res.available,
    configured: res.configured,
    message: res.data?.message,
    serverTime: res.data?.serverTime,
    error: res.error,
  };
}

export async function hybridMarkSupportRead(schoolId: string): Promise<{
  ok: boolean;
  configured: boolean;
  serverTime?: string;
  error?: string;
}> {
  const res = await requestHybridApi<{ serverTime?: string }>(
    '/.netlify/functions/support-messages',
    {
      method: 'PUT',
      body: JSON.stringify({ schoolId }),
    }
  );
  return {
    ok: res.available,
    configured: res.configured,
    serverTime: res.data?.serverTime,
    error: res.error,
  };
}

export async function hybridFetchSupportMessages(
  schoolId?: string
): Promise<{
  ok: boolean;
  configured: boolean;
  messages: SupportChatMessage[];
  serverTime?: string;
  error?: string;
}> {
  const qs = schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : '';
  const res = await requestHybridApi<{
    messages?: SupportChatMessage[];
    serverTime?: string;
  }>(`/.netlify/functions/support-messages${qs}`, {
    method: 'GET',
  });
  return {
    ok: res.available,
    configured: res.configured,
    messages: Array.isArray(res.data?.messages) ? res.data.messages : [],
    serverTime: res.data?.serverTime,
    error: res.error,
  };
}

export async function hybridDeleteSupportMessages(input: {
  schoolId: string;
  messageIds: string[];
  clearAll?: boolean;
}): Promise<{
  ok: boolean;
  configured: boolean;
  deletedIds?: string[];
  serverTime?: string;
  error?: string;
}> {
  const res = await requestHybridApi<{
    deletedIds?: string[];
    serverTime?: string;
  }>('/.netlify/functions/support-messages', {
    method: 'DELETE',
    body: JSON.stringify(input),
  });
  return {
    ok: res.available,
    configured: res.configured,
    deletedIds: res.data?.deletedIds,
    serverTime: res.data?.serverTime,
    error: res.error,
  };
}

export async function hybridLogSchoolActivity(
  entry: SchoolActivityEntry
): Promise<{
  ok: boolean;
  configured: boolean;
  serverTime?: string;
}> {
  const res = await requestHybridApi<{ serverTime?: string }>(
    '/.netlify/functions/school-activities',
    {
      method: 'POST',
      body: JSON.stringify(entry),
    }
  );
  return {
    ok: res.available,
    configured: res.configured,
    serverTime: res.data?.serverTime,
  };
}
