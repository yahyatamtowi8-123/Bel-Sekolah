import type {
  AudioSettings,
  BroadcastLogEntry,
  CustomAnnouncementPreset,
  ProBillingSettings,
  ProPaymentMethodId,
  ProSubscriptionStatus,
  ProTrialStatus,
  ProfileSchedulesMap,
  ScheduleProfileId,
  SchoolAccount,
  SchoolActivityEntry,
  SchoolApprovalStatus,
  SchoolIdentity,
  SupportChatMessage,
  UserRole,
} from '../types/bell';
import { normalizeProBillingSettings } from './proTierLogic';
import { sanitizeSupportMessage } from './supportChatLogic';
import {
  loadPendingAppsScriptPayload,
  savePendingAppsScriptPayload,
} from './storage';

export interface AppsScriptSyncPayload {
  action: 'sync_all';
  syncedAt: string;
  schoolIdentity: {
    name: string;
    subtitle: string;
  };
  activeProfile: ScheduleProfileId;
  masterEnabled: boolean;
  audioSettings: Omit<
    AudioSettings,
    'customOpeningAudioDataUrl' | 'customClosingAudioDataUrl'
  >;
  profileSchedules: ProfileSchedulesMap;
  customPresets: CustomAnnouncementPreset[];
  broadcastLog: BroadcastLogEntry[];
  showAuthorCredit?: boolean;
  masterLogoDataUrl?: string | null;
  openingSoundPreset?: import('../types/bell').ChimePresetId;
  openingSoundDataUrl?: string | null;
  openingSoundName?: string | null;
  proBillingSettings?: ProBillingSettings;
  developerWhatsappNumber?: string;
  schoolAccounts?: SchoolAccount[];
  schoolActivities?: SchoolActivityEntry[];
  supportMessages?: SupportChatMessage[];
}

export interface SchoolWorkspaceRemoteData {
  schoolId: string;
  schoolUsername: string;
  syncedAt: string;
  schoolIdentity: SchoolIdentity;
  activeProfile: ScheduleProfileId;
  masterEnabled: boolean;
  audioSettings: Omit<
    AudioSettings,
    'customOpeningAudioDataUrl' | 'customClosingAudioDataUrl'
  >;
  profileSchedules: ProfileSchedulesMap;
  customPresets: CustomAnnouncementPreset[];
  broadcastLog: BroadcastLogEntry[];
}

export interface AppsScriptPullResult {
  ok: boolean;
  data?: Partial<AppsScriptSyncPayload>;
  error?: string;
}

export function isValidAppsScriptUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'script.google.com' ||
        parsed.hostname === 'script.googleusercontent.com')
    );
  } catch {
    return false;
  }
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = 8000
): Promise<Response> {
  if (typeof AbortController === 'undefined') {
    return fetch(url, options);
  }
  const controller = new AbortController();
  const timerId = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    globalThis.clearTimeout(timerId);
  }
}

export function buildAppsScriptPayload(input: {
  schoolIdentity: SchoolIdentity;
  activeProfile: ScheduleProfileId;
  masterEnabled: boolean;
  audioSettings: AudioSettings;
  profileSchedules: ProfileSchedulesMap;
  customPresets: CustomAnnouncementPreset[];
  broadcastLog: BroadcastLogEntry[];
  showAuthorCredit?: boolean;
  masterLogoDataUrl?: string | null;
  openingSoundPreset?: import('../types/bell').ChimePresetId;
  openingSoundDataUrl?: string | null;
  openingSoundName?: string | null;
  proBillingSettings?: ProBillingSettings;
  developerWhatsappNumber?: string;
  schoolAccounts?: SchoolAccount[];
  schoolActivities?: SchoolActivityEntry[];
  supportMessages?: SupportChatMessage[];
}): AppsScriptSyncPayload {
  const {
    customOpeningAudioDataUrl: _openData,
    customClosingAudioDataUrl: _closeData,
    ...safeAudio
  } = input.audioSettings;

  const safeLogo =
    input.masterLogoDataUrl && input.masterLogoDataUrl.length <= 180000
      ? input.masterLogoDataUrl
      : input.masterLogoDataUrl === null
      ? null
      : undefined;

  const safeOpeningSound =
    input.openingSoundDataUrl && input.openingSoundDataUrl.length <= 650000
      ? input.openingSoundDataUrl
      : input.openingSoundDataUrl === null
      ? null
      : undefined;

  return {
    action: 'sync_all',
    syncedAt: new Date().toISOString(),
    schoolIdentity: {
      name: input.schoolIdentity.name,
      subtitle: input.schoolIdentity.subtitle,
    },
    activeProfile: input.activeProfile,
    masterEnabled: input.masterEnabled,
    audioSettings: safeAudio,
    profileSchedules: input.profileSchedules,
    customPresets: input.customPresets,
    broadcastLog: input.broadcastLog.slice(0, 60),
    ...(typeof input.showAuthorCredit === 'boolean'
      ? { showAuthorCredit: input.showAuthorCredit }
      : {}),
    ...(safeLogo !== undefined ? { masterLogoDataUrl: safeLogo } : {}),
    ...(input.openingSoundPreset
      ? { openingSoundPreset: input.openingSoundPreset }
      : {}),
    ...(safeOpeningSound !== undefined
      ? { openingSoundDataUrl: safeOpeningSound }
      : {}),
    ...(input.openingSoundName !== undefined
      ? { openingSoundName: input.openingSoundName }
      : {}),
    ...(input.proBillingSettings
      ? {
          proBillingSettings: normalizeProBillingSettings(
            input.proBillingSettings
          ),
        }
      : {}),
    ...(typeof input.developerWhatsappNumber === 'string'
      ? { developerWhatsappNumber: input.developerWhatsappNumber.trim() }
      : {}),
    ...(Array.isArray(input.schoolAccounts)
      ? { schoolAccounts: input.schoolAccounts }
      : {}),
    ...(Array.isArray(input.schoolActivities)
      ? { schoolActivities: input.schoolActivities.slice(0, 150) }
      : {}),
    ...(Array.isArray(input.supportMessages)
      ? { supportMessages: input.supportMessages.slice(-200) }
      : {}),
  };
}

export async function pushToAppsScript(
  url: string,
  payload: AppsScriptSyncPayload
): Promise<{ ok: boolean; queued: boolean; error?: string }> {
  const trimmed = url.trim();
  if (!isValidAppsScriptUrl(trimmed)) {
    return {
      ok: false,
      queued: false,
      error: 'URL Web App Google Apps Script tidak valid.',
    };
  }

  const serialized = JSON.stringify(payload);

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    savePendingAppsScriptPayload(serialized);
    return { ok: false, queued: true };
  }

  try {
    const res = await fetchWithTimeout(
      trimmed,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: serialized,
      },
      10000
    );

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const body = (await res.json().catch(() => ({ ok: true }))) as {
      ok?: boolean;
      error?: string;
    };

    if (body && body.ok === false) {
      throw new Error(body.error || 'Apps Script mengembalikan status gagal.');
    }

    savePendingAppsScriptPayload(null);
    return { ok: true, queued: false };
  } catch (err) {
    savePendingAppsScriptPayload(serialized);
    return {
      ok: false,
      queued: true,
      error:
        err instanceof Error
          ? err.message
          : 'Gagal terhubung ke Google Apps Script.',
    };
  }
}

export async function flushPendingAppsScriptSync(
  url: string
): Promise<{ flushed: boolean; error?: string }> {
  const pending = loadPendingAppsScriptPayload();
  if (!pending || !isValidAppsScriptUrl(url)) {
    return { flushed: false };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { flushed: false };
  }

  try {
    const res = await fetchWithTimeout(
      url.trim(),
      {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: pending,
      },
      10000
    );
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    savePendingAppsScriptPayload(null);
    return { flushed: true };
  } catch (err) {
    return {
      flushed: false,
      error: err instanceof Error ? err.message : 'Gagal sinkron ulang antrean.',
    };
  }
}

export async function pullFromAppsScript(
  url: string
): Promise<AppsScriptPullResult> {
  const trimmed = url.trim();
  if (!isValidAppsScriptUrl(trimmed)) {
    return { ok: false, error: 'URL Apps Script tidak valid.' };
  }

  try {
    const sep = trimmed.includes('?') ? '&' : '?';
    const res = await fetchWithTimeout(
      `${trimmed}${sep}action=load`,
      { method: 'GET' },
      7500
    );
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const json = (await res.json()) as {
      ok?: boolean;
      data?: Partial<AppsScriptSyncPayload>;
      error?: string;
    };
    if (!json || json.ok === false) {
      return {
        ok: false,
        error: json?.error || 'Respons Apps Script tidak valid.',
      };
    }
    return { ok: true, data: json.data };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Gagal mengambil data dari Google Spreadsheet.',
    };
  }
}

export async function registerSchoolToAppsScript(
  url: string,
  account: SchoolAccount
): Promise<{ ok: boolean; error?: string }> {
  const trimmed = url.trim();
  if (!isValidAppsScriptUrl(trimmed) || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { ok: false };
  }
  try {
    const res = await fetchWithTimeout(
      trimmed,
      {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'register_school',
          account,
        }),
      },
      10000
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json().catch(() => ({ ok: true }))) as {
      ok?: boolean;
      error?: string;
    };
    return { ok: body.ok !== false, error: body.error };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Gagal kirim.' };
  }
}

export async function updateSchoolStatusInAppsScript(
  url: string,
  schoolId: string,
  status: SchoolApprovalStatus,
  proTrialStatus?: ProTrialStatus
): Promise<{ ok: boolean; error?: string }> {
  const trimmed = url.trim();
  if (!isValidAppsScriptUrl(trimmed) || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { ok: false };
  }
  try {
    const res = await fetchWithTimeout(
      trimmed,
      {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'update_school_status',
          schoolId,
          status,
          ...(proTrialStatus ? { proTrialStatus } : {}),
          updatedAt: new Date().toISOString(),
        }),
      },
      9000
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Gagal memperbarui status.' };
  }
}

export async function claimProTrialToAppsScript(
  url: string,
  schoolId: string,
  payload: {
    proActivatedAt: string;
    proExpiresAt: string;
    proTrialClaimedAt: string;
    updatedAt: string;
  }
): Promise<{ ok: boolean; error?: string }> {
  const trimmed = url.trim();
  if (!isValidAppsScriptUrl(trimmed) || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { ok: false };
  }
  try {
    const res = await fetchWithTimeout(
      trimmed,
      {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'claim_pro_trial',
          schoolId,
          ...payload,
        }),
      },
      9000
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json().catch(() => ({ ok: true }))) as {
      ok?: boolean;
      error?: string;
    };
    return { ok: body.ok !== false, error: body.error };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal menyimpan aktivasi demo Pro.',
    };
  }
}

export async function resetSchoolPasswordInAppsScript(
  url: string,
  payload: {
    username: string;
    npsn: string;
    email: string;
    passwordHash: string;
    updatedAt: string;
  }
): Promise<{ ok: boolean; error?: string }> {
  const trimmed = url.trim();
  if (!isValidAppsScriptUrl(trimmed) || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { ok: false };
  }
  try {
    const res = await fetchWithTimeout(
      trimmed,
      {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'reset_school_password',
          ...payload,
        }),
      },
      9000
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json().catch(() => ({ ok: true }))) as {
      ok?: boolean;
      error?: string;
    };
    return { ok: body.ok !== false, error: body.error };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal memperbarui password sekolah.',
    };
  }
}

export async function submitProPaymentToAppsScript(
  url: string,
  schoolId: string,
  payload: {
    schoolUsername: string;
    proStatus: ProSubscriptionStatus;
    proRequestedAt: string;
    proPaymentMethod: ProPaymentMethodId;
    proPaymentNote: string;
    proPaymentProofDataUrl: string;
    proPaymentProofName: string;
    proPaymentProofMime: string;
    proPaymentProofSizeBytes: number;
    updatedAt: string;
  }
): Promise<{ ok: boolean; error?: string }> {
  const trimmed = url.trim();
  if (!isValidAppsScriptUrl(trimmed) || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { ok: false };
  }
  try {
    const res = await fetchWithTimeout(
      trimmed,
      {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'submit_pro_payment',
          schoolId,
          ...payload,
        }),
      },
      12000
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json().catch(() => ({ ok: true }))) as {
      ok?: boolean;
      error?: string;
    };
    return { ok: body.ok !== false, error: body.error };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal mengirim bukti Mode Pro.',
    };
  }
}

export async function updateSchoolProStatusInAppsScript(
  url: string,
  schoolId: string,
  payload: {
    proStatus: ProSubscriptionStatus;
    proActivatedAt?: string;
    proExpiresAt?: string;
    updatedAt: string;
  }
): Promise<{ ok: boolean; error?: string }> {
  const trimmed = url.trim();
  if (!isValidAppsScriptUrl(trimmed) || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { ok: false };
  }
  try {
    const res = await fetchWithTimeout(
      trimmed,
      {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'update_school_pro_status',
          schoolId,
          proStatus: payload.proStatus,
          proActivatedAt: payload.proActivatedAt ?? '',
          proExpiresAt: payload.proExpiresAt ?? '',
          updatedAt: payload.updatedAt,
        }),
      },
      9000
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json().catch(() => ({ ok: true }))) as {
      ok?: boolean;
      error?: string;
    };
    return { ok: body.ok !== false, error: body.error };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal memperbarui status Mode Pro.',
    };
  }
}

export async function fetchSchoolsFromAppsScript(
  url: string
): Promise<{
  ok: boolean;
  accounts: SchoolAccount[];
  showAuthorCredit?: boolean;
  masterLogoDataUrl?: string | null;
  openingSoundPreset?: import('../types/bell').ChimePresetId;
  openingSoundDataUrl?: string | null;
  openingSoundName?: string | null;
  proBillingSettings?: ProBillingSettings;
  developerWhatsappNumber?: string;
}> {
  const trimmed = url.trim();
  if (!isValidAppsScriptUrl(trimmed) || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { ok: false, accounts: [] };
  }
  try {
    const sep = trimmed.includes('?') ? '&' : '?';
    const res = await fetchWithTimeout(
      `${trimmed}${sep}action=list_schools`,
      { method: 'GET' },
      7000
    );
    if (!res.ok) return { ok: false, accounts: [] };
    const json = (await res.json()) as {
      ok?: boolean;
      accounts?: SchoolAccount[];
      showAuthorCredit?: boolean;
      masterLogoDataUrl?: string | null;
      openingSoundPreset?: import('../types/bell').ChimePresetId;
      openingSoundDataUrl?: string | null;
      openingSoundName?: string | null;
      proBillingSettings?: Partial<ProBillingSettings>;
      developerWhatsappNumber?: string;
    };
    if (!json || json.ok === false) return { ok: false, accounts: [] };
    return {
      ok: true,
      accounts: Array.isArray(json.accounts) ? json.accounts : [],
      showAuthorCredit:
        typeof json.showAuthorCredit === 'boolean' ? json.showAuthorCredit : undefined,
      masterLogoDataUrl:
        typeof json.masterLogoDataUrl === 'string'
          ? json.masterLogoDataUrl
          : json.masterLogoDataUrl === null
          ? null
          : undefined,
      openingSoundPreset:
        typeof json.openingSoundPreset === 'string'
          ? json.openingSoundPreset
          : undefined,
      openingSoundDataUrl:
        typeof json.openingSoundDataUrl === 'string'
          ? json.openingSoundDataUrl
          : json.openingSoundDataUrl === null
          ? null
          : undefined,
      openingSoundName:
        typeof json.openingSoundName === 'string'
          ? json.openingSoundName
          : json.openingSoundName === null
          ? null
          : undefined,
      proBillingSettings:
        json.proBillingSettings && typeof json.proBillingSettings === 'object'
          ? normalizeProBillingSettings(json.proBillingSettings)
          : undefined,
      developerWhatsappNumber:
        typeof json.developerWhatsappNumber === 'string'
          ? json.developerWhatsappNumber
          : undefined,
    };
  } catch {
    return { ok: false, accounts: [] };
  }
}

export async function saveSchoolWorkspaceToAppsScript(
  url: string,
  workspace: SchoolWorkspaceRemoteData
): Promise<{ ok: boolean; error?: string }> {
  const trimmed = url.trim();
  if (!isValidAppsScriptUrl(trimmed) || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { ok: false };
  }
  try {
    const res = await fetchWithTimeout(
      trimmed,
      {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'save_school_workspace',
          schoolId: workspace.schoolId,
          schoolUsername: workspace.schoolUsername,
          workspace,
        }),
      },
      10000
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json().catch(() => ({ ok: true }))) as {
      ok?: boolean;
      error?: string;
    };
    return { ok: json.ok !== false, error: json.error };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal sinkronisasi workspace sekolah.',
    };
  }
}

export async function loadSchoolWorkspaceFromAppsScript(
  url: string,
  schoolId: string
): Promise<{ ok: boolean; workspace?: Partial<SchoolWorkspaceRemoteData> | null }> {
  const trimmed = url.trim();
  if (!isValidAppsScriptUrl(trimmed) || !schoolId || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { ok: false };
  }
  try {
    const sep = trimmed.includes('?') ? '&' : '?';
    const res = await fetchWithTimeout(
      `${trimmed}${sep}action=load_school_workspace&schoolId=${encodeURIComponent(schoolId)}`,
      { method: 'GET' },
      7000
    );
    if (!res.ok) return { ok: false };
    const json = (await res.json()) as {
      ok?: boolean;
      workspace?: Partial<SchoolWorkspaceRemoteData> | null;
    };
    if (!json || json.ok === false) return { ok: false };
    return { ok: true, workspace: json.workspace ?? null };
  } catch {
    return { ok: false };
  }
}

export async function logActivityToAppsScript(
  url: string,
  entry: SchoolActivityEntry
): Promise<{ ok: boolean }> {
  const trimmed = url.trim();
  if (!isValidAppsScriptUrl(trimmed) || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { ok: false };
  }
  try {
    const res = await fetchWithTimeout(
      trimmed,
      {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'log_activity',
          activity: entry,
        }),
      },
      7000
    );
    if (!res.ok) return { ok: false };
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function fetchActivitiesFromAppsScript(
  url: string,
  schoolId?: string
): Promise<{ ok: boolean; activities: SchoolActivityEntry[] }> {
  const trimmed = url.trim();
  if (!isValidAppsScriptUrl(trimmed) || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { ok: false, activities: [] };
  }
  try {
    const sep = trimmed.includes('?') ? '&' : '?';
    const qs = schoolId
      ? `&schoolId=${encodeURIComponent(schoolId)}`
      : '';
    const res = await fetchWithTimeout(
      `${trimmed}${sep}action=list_activities${qs}`,
      { method: 'GET' },
      7000
    );
    if (!res.ok) return { ok: false, activities: [] };
    const json = (await res.json()) as {
      ok?: boolean;
      activities?: SchoolActivityEntry[];
    };
    if (!json || json.ok === false) return { ok: false, activities: [] };
    return {
      ok: true,
      activities: Array.isArray(json.activities) ? json.activities : [],
    };
  } catch {
    return { ok: false, activities: [] };
  }
}

export async function sendSupportMessageToAppsScript(
  url: string,
  message: SupportChatMessage
): Promise<{ ok: boolean; error?: string }> {
  const trimmed = url.trim();
  if (
    !isValidAppsScriptUrl(trimmed) ||
    (typeof navigator !== 'undefined' && !navigator.onLine)
  ) {
    return { ok: false };
  }
  try {
    const res = await fetchWithTimeout(
      trimmed,
      {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'send_support_message',
          message,
        }),
      },
      8000
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json().catch(() => ({ ok: true }))) as {
      ok?: boolean;
      error?: string;
    };
    return { ok: json.ok !== false, error: json.error };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal mengirim pesan.',
    };
  }
}

export async function markSupportReadInAppsScript(
  url: string,
  schoolId: string,
  readerRole: UserRole
): Promise<{ ok: boolean }> {
  const trimmed = url.trim();
  if (
    !isValidAppsScriptUrl(trimmed) ||
    !schoolId ||
    (typeof navigator !== 'undefined' && !navigator.onLine)
  ) {
    return { ok: false };
  }
  try {
    const res = await fetchWithTimeout(
      trimmed,
      {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'mark_support_read',
          schoolId,
          readerRole,
        }),
      },
      7000
    );
    return { ok: res.ok };
  } catch {
    return { ok: false };
  }
}

export async function fetchSupportMessagesFromAppsScript(
  url: string,
  schoolId?: string
): Promise<{ ok: boolean; messages: SupportChatMessage[] }> {
  const trimmed = url.trim();
  if (
    !isValidAppsScriptUrl(trimmed) ||
    (typeof navigator !== 'undefined' && !navigator.onLine)
  ) {
    return { ok: false, messages: [] };
  }
  try {
    const sep = trimmed.includes('?') ? '&' : '?';
    const qs = schoolId
      ? `&schoolId=${encodeURIComponent(schoolId)}`
      : '';
    const res = await fetchWithTimeout(
      `${trimmed}${sep}action=list_support_messages${qs}`,
      { method: 'GET' },
      7000
    );
    if (!res.ok) return { ok: false, messages: [] };
    const json = (await res.json()) as {
      ok?: boolean;
      messages?: Partial<SupportChatMessage>[];
    };
    if (!json || json.ok === false) return { ok: false, messages: [] };
    const cleaned = Array.isArray(json.messages)
      ? json.messages
          .map((m) => sanitizeSupportMessage(m))
          .filter((m): m is SupportChatMessage => m !== null)
      : [];
    return { ok: true, messages: cleaned };
  } catch {
    return { ok: false, messages: [] };
  }
}

export function generateSchoolBellAppsScriptCode(): string {
  return `// =====================================================================
// GOOGLE APPS SCRIPT - DATABASE SPREADSHEET BEL SEKOLAH DWIBAHASA
// Tempelkan kode ini di: Spreadsheet > Ekstensi > Apps Script > Deploy Web App
// Akses: "Anyone" (Siapa saja), Jalankan sebagai: "Me" (Saya)
// Mendukung Sinkronisasi Multi-Perangkat: Jadwal per Sekolah, Daftar Sekolah,
// Logo Global, serta Riwayat & Aktivitas Admin Sekolah.
// =====================================================================

var DAYS = ['senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu'];
var PROFILES = ['reguler', 'ujian', 'ramadhan'];

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getOrCreateSheet(ss, name, headers) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0 && headers && headers.length > 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function readProofChunksMap(ss) {
  var sh = ss.getSheetByName('Pro_Proof_Chunks');
  var map = {};
  if (!sh || sh.getLastRow() < 2) return map;
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues();
  rows.forEach(function(r) {
    var sid = String(r[0] || '').trim();
    var idx = Number(r[1]) || 0;
    var chunk = String(r[2] || '');
    if (!sid || !chunk) return;
    if (!map[sid]) map[sid] = [];
    map[sid].push({ idx: idx, chunk: chunk });
  });
  var out = {};
  Object.keys(map).forEach(function(sid) {
    map[sid].sort(function(a, b) { return a.idx - b.idx; });
    out[sid] = map[sid].map(function(item) { return item.chunk; }).join('');
  });
  return out;
}

function upsertProofChunksForSchool(ss, schoolId, dataUrl, nowStr) {
  if (!schoolId) return;
  var sh = getOrCreateSheet(ss, 'Pro_Proof_Chunks', ['School_ID', 'Chunk_Index', 'Data_Chunk', 'Diperbarui']);
  if (sh.getLastRow() >= 2) {
    var existing = sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues();
    var kept = existing.filter(function(r) { return String(r[0] || '').trim() !== String(schoolId); });
    sh.clearContents();
    sh.getRange(1, 1, 1, 4).setValues([['School_ID', 'Chunk_Index', 'Data_Chunk', 'Diperbarui']]).setFontWeight('bold');
    if (kept.length > 0) {
      sh.getRange(2, 1, kept.length, 4).setValues(kept);
    }
  }
  if (!dataUrl) return;
  var CHUNK_SIZE = 45000;
  var chunks = [];
  for (var pos = 0; pos < dataUrl.length; pos += CHUNK_SIZE) {
    chunks.push([schoolId, Math.floor(pos / CHUNK_SIZE), dataUrl.slice(pos, pos + CHUNK_SIZE), nowStr]);
  }
  if (chunks.length > 0) {
    var startRow = Math.max(2, sh.getLastRow() + 1);
    sh.getRange(startRow, 1, chunks.length, 4).setValues(chunks);
  }
}

function readAccountsFromSheet(ss) {
  var sh = ss.getSheetByName('Sekolah_Terdaftar');
  if (!sh || sh.getLastRow() < 2) return [];
  var colCount = Math.min(21, Math.max(10, sh.getLastColumn()));
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, colCount).getValues();
  var proofMap = readProofChunksMap(ss);
  return rows.filter(function(r) { return r[0]; }).map(function(r) {
    var sid = String(r[0]).trim();
    var trialStatus = r[18] ? String(r[18]).trim() : '';
    var trialClaimedAt = r[19] ? String(r[19]).trim() : '';
    var isTrialRaw = r[20];
    return {
      id: sid,
      username: String(r[1]).trim().toLowerCase(),
      schoolName: String(r[2]).trim(),
      npsn: String(r[3]).trim(),
      email: String(r[4]).trim().toLowerCase(),
      phone: String(r[5]).trim(),
      status: String(r[6]).trim() || 'pending',
      passwordHash: String(r[7]).trim(),
      role: 'school_admin',
      createdAt: String(r[8]) || new Date().toISOString(),
      updatedAt: String(r[9]) || new Date().toISOString(),
      proStatus: r[10] ? String(r[10]).trim() : 'none',
      proActivatedAt: r[11] ? String(r[11]).trim() : undefined,
      proExpiresAt: r[12] ? String(r[12]).trim() : undefined,
      proRequestedAt: r[13] ? String(r[13]).trim() : undefined,
      proPaymentMethod: r[14] ? String(r[14]).trim() : undefined,
      proPaymentNote: r[15] ? String(r[15]).trim() : undefined,
      proPaymentProofName: r[16] ? String(r[16]).trim() : undefined,
      proPaymentProofMime: r[17] ? String(r[17]).trim() : undefined,
      proPaymentProofDataUrl: proofMap[sid] || undefined,
      proTrialStatus: (trialStatus === 'eligible' || trialStatus === 'claimed' || trialStatus === 'consumed') ? trialStatus : undefined,
      proTrialClaimedAt: trialClaimedAt || undefined,
      proIsTrial: isTrialRaw === true || String(isTrialRaw).toUpperCase() === 'TRUE'
    };
  });
}

function writeAccountsToSheet(ss, accounts) {
  var headers = [
    'ID', 'Username', 'Nama Sekolah', 'NPSN', 'Email', 'Nomor HP', 'Status', 'Password_Hash', 'Dibuat', 'Diperbarui',
    'Pro_Status', 'Pro_Aktif_Mulai', 'Pro_Berakhir', 'Pro_Diajukan', 'Metode_Bayar', 'Catatan_Bayar', 'Nama_Bukti', 'Tipe_Bukti',
    'Pro_Trial_Status', 'Pro_Trial_Diklaim', 'Pro_Is_Trial'
  ];
  var sh = getOrCreateSheet(ss, 'Sekolah_Terdaftar', headers);
  sh.clearContents();
  sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
  if (accounts && accounts.length > 0) {
    var rows = accounts.map(function(a) {
      return [
        a.id, a.username, a.schoolName, a.npsn, a.email, a.phone, a.status, a.passwordHash, a.createdAt, a.updatedAt,
        a.proStatus || 'none', a.proActivatedAt || '', a.proExpiresAt || '', a.proRequestedAt || '',
        a.proPaymentMethod || '', a.proPaymentNote || '', a.proPaymentProofName || '', a.proPaymentProofMime || '',
        a.proTrialStatus || '', a.proTrialClaimedAt || '', Boolean(a.proIsTrial)
      ];
    });
    sh.getRange(2, 1, rows.length, headers.length).setValues(rows);
  }
}

function readActivitiesFromSheet(ss, filterSchoolId) {
  var sh = ss.getSheetByName('Sekolah_Aktivitas');
  if (!sh || sh.getLastRow() < 2) return [];
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, 8).getValues();
  return rows.filter(function(r) {
    if (!r[0]) return false;
    if (filterSchoolId && String(r[1]) !== String(filterSchoolId)) return false;
    return true;
  }).map(function(r) {
    return {
      id: String(r[0]),
      schoolId: String(r[1]),
      schoolName: String(r[2]),
      username: String(r[3]),
      actionType: String(r[4]) || 'broadcast',
      description: String(r[5]),
      timeLabel: String(r[6]),
      timestamp: String(r[7])
    };
  });
}

function appendActivityToSheet(ss, act) {
  var headers = ['ID', 'School_ID', 'Nama_Sekolah', 'Username', 'Jenis_Aktivitas', 'Keterangan', 'Jam', 'Timestamp'];
  var sh = getOrCreateSheet(ss, 'Sekolah_Aktivitas', headers);
  var existing = readActivitiesFromSheet(ss, '');
  if (existing.some(function(item) { return item.id === act.id; })) {
    return;
  }
  sh.insertRowBefore(2);
  sh.getRange(2, 1, 1, 8).setValues([[
    act.id, act.schoolId, act.schoolName, act.username,
    act.actionType, act.description, act.timeLabel, act.timestamp
  ]]);
  if (sh.getLastRow() > 202) {
    sh.deleteRows(202, sh.getLastRow() - 201);
  }
}

function readSupportMessagesFromSheet(ss, filterSchoolId) {
  var sh = ss.getSheetByName('Pesan_Pelanggan');
  if (!sh || sh.getLastRow() < 2) return [];
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, 11).getValues();
  return rows.filter(function(r) {
    if (!r[0] || !r[1]) return false;
    if (filterSchoolId && String(r[1]) !== String(filterSchoolId)) return false;
    return true;
  }).map(function(r) {
    return {
      id: String(r[0]),
      schoolId: String(r[1]),
      schoolName: String(r[2]),
      schoolUsername: String(r[3]),
      senderRole: String(r[4]) === 'master_admin' ? 'master_admin' : 'school_admin',
      senderName: String(r[5]),
      category: String(r[6]) || 'umum',
      text: String(r[7]),
      readByMaster: r[8] === true || String(r[8]).toUpperCase() === 'TRUE',
      readBySchool: r[9] === true || String(r[9]).toUpperCase() === 'TRUE',
      createdAt: String(r[10]) || new Date().toISOString()
    };
  });
}

function upsertSupportMessageToSheet(ss, msg) {
  var headers = [
    'ID', 'School_ID', 'Nama_Sekolah', 'Username', 'Pengirim_Role',
    'Nama_Pengirim', 'Kategori', 'Pesan', 'Dibaca_Master', 'Dibaca_Sekolah', 'Created_At'
  ];
  var sh = getOrCreateSheet(ss, 'Pesan_Pelanggan', headers);
  if (sh.getLastRow() >= 2) {
    var existingIds = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
    for (var i = 0; i < existingIds.length; i++) {
      if (String(existingIds[i][0]) === String(msg.id)) {
        return;
      }
    }
  }
  sh.appendRow([
    msg.id, msg.schoolId, msg.schoolName, msg.schoolUsername, msg.senderRole,
    msg.senderName, msg.category || 'umum', msg.text,
    Boolean(msg.readByMaster), Boolean(msg.readBySchool), msg.createdAt
  ]);
  if (sh.getLastRow() > 402) {
    sh.deleteRows(2, sh.getLastRow() - 401);
  }
}

function markSupportReadInSheet(ss, schoolId, readerRole) {
  var sh = ss.getSheetByName('Pesan_Pelanggan');
  if (!sh || sh.getLastRow() < 2 || !schoolId) return;
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, 11).getValues();
  var changed = false;
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][1]) !== String(schoolId)) continue;
    if (readerRole === 'master_admin' && String(rows[i][4]) === 'school_admin' && rows[i][8] !== true) {
      rows[i][8] = true;
      changed = true;
    }
    if (readerRole === 'school_admin' && String(rows[i][4]) === 'master_admin' && rows[i][9] !== true) {
      rows[i][9] = true;
      changed = true;
    }
  }
  if (changed) {
    sh.getRange(2, 1, rows.length, 11).setValues(rows);
  }
}

function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'load';
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'list_schools') {
      var accounts = readAccountsFromSheet(ss);
      var shDb = ss.getSheetByName('DB_JSON');
      var showCredit = true;
      var masterLogoDataUrl = null;
      var openingSoundPreset = 'westminster';
      var openingSoundDataUrl = null;
      var openingSoundName = null;
      var proBillingSettings = null;
      var developerWhatsappNumber = '';
      if (shDb && shDb.getLastRow() >= 2) {
        var rawState = shDb.getRange(2, 2).getValue();
        if (rawState) {
          var parsedState = JSON.parse(rawState);
          if (typeof parsedState.showAuthorCredit === 'boolean') {
            showCredit = parsedState.showAuthorCredit;
          }
          if (typeof parsedState.masterLogoDataUrl === 'string') {
            masterLogoDataUrl = parsedState.masterLogoDataUrl;
          }
          if (typeof parsedState.openingSoundPreset === 'string') {
            openingSoundPreset = parsedState.openingSoundPreset;
          }
          if (typeof parsedState.openingSoundDataUrl === 'string') {
            openingSoundDataUrl = parsedState.openingSoundDataUrl;
          }
          if (typeof parsedState.openingSoundName === 'string') {
            openingSoundName = parsedState.openingSoundName;
          }
          if (parsedState.proBillingSettings && typeof parsedState.proBillingSettings === 'object') {
            proBillingSettings = parsedState.proBillingSettings;
          }
          if (typeof parsedState.developerWhatsappNumber === 'string') {
            developerWhatsappNumber = parsedState.developerWhatsappNumber;
          }
        }
      }
      return jsonResponse({
        ok: true,
        accounts: accounts,
        showAuthorCredit: showCredit,
        masterLogoDataUrl: masterLogoDataUrl,
        openingSoundPreset: openingSoundPreset,
        openingSoundDataUrl: openingSoundDataUrl,
        openingSoundName: openingSoundName,
        proBillingSettings: proBillingSettings,
        developerWhatsappNumber: developerWhatsappNumber
      });
    }

    if (action === 'load_school_workspace') {
      var targetId = (e && e.parameter && e.parameter.schoolId) ? e.parameter.schoolId : '';
      var shWs = ss.getSheetByName('Workspace_Sekolah');
      if (!shWs || shWs.getLastRow() < 2 || !targetId) {
        return jsonResponse({ ok: true, workspace: null });
      }
      var wsRows = shWs.getRange(2, 1, shWs.getLastRow() - 1, 4).getValues();
      for (var i = 0; i < wsRows.length; i++) {
        if (String(wsRows[i][0]) === String(targetId) && wsRows[i][2]) {
          return jsonResponse({ ok: true, workspace: JSON.parse(wsRows[i][2]) });
        }
      }
      return jsonResponse({ ok: true, workspace: null });
    }

    if (action === 'list_activities') {
      var filterId = (e && e.parameter && e.parameter.schoolId) ? e.parameter.schoolId : '';
      return jsonResponse({ ok: true, activities: readActivitiesFromSheet(ss, filterId) });
    }

    if (action === 'list_support_messages') {
      var chatSchoolId = (e && e.parameter && e.parameter.schoolId) ? e.parameter.schoolId : '';
      return jsonResponse({ ok: true, messages: readSupportMessagesFromSheet(ss, chatSchoolId) });
    }

    var sheetState = ss.getSheetByName('DB_JSON');
    if (!sheetState || sheetState.getLastRow() < 2) {
      return jsonResponse({ ok: true, data: null });
    }
    var raw = sheetState.getRange(2, 2).getValue();
    var parsed = raw ? JSON.parse(raw) : null;
    return jsonResponse({ ok: true, data: parsed });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var payload = JSON.parse(raw);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var nowStr = new Date().toISOString();

    if (payload.action === 'register_school' && payload.account) {
      var list = readAccountsFromSheet(ss);
      var normalizeSchoolName = function(str) {
        return String(str || '').toLowerCase().replace(/[^a-z0-9\\s]/g, ' ').replace(/\\s+/g, ' ').trim();
      };
      var reqNameNorm = normalizeSchoolName(payload.account.schoolName);
      var reqNpsn = String(payload.account.npsn || '').trim();
      var reqEmail = String(payload.account.email || '').trim().toLowerCase();
      var dup = list.filter(function(a) {
        return a.id === payload.account.id ||
          a.username === payload.account.username ||
          (reqNameNorm && normalizeSchoolName(a.schoolName) === reqNameNorm) ||
          (reqNpsn && String(a.npsn || '').trim() === reqNpsn) ||
          (reqEmail && String(a.email || '').trim().toLowerCase() === reqEmail);
      })[0];
      if (dup) {
        return jsonResponse({
          ok: false,
          error: 'Sekolah dengan Nama Sekolah, NPSN, atau Email tersebut sudah terdaftar.'
        });
      }
      list.unshift(payload.account);
      writeAccountsToSheet(ss, list);
      return jsonResponse({ ok: true, registered: true });
    }

    if (payload.action === 'update_school_status' && payload.schoolId) {
      var accList = readAccountsFromSheet(ss).map(function(a) {
        if (a.id === payload.schoolId) {
          a.status = payload.status;
          if (payload.proTrialStatus) {
            a.proTrialStatus = payload.proTrialStatus;
          }
          a.updatedAt = payload.updatedAt || nowStr;
        }
        return a;
      });
      writeAccountsToSheet(ss, accList);
      return jsonResponse({ ok: true, updated: true });
    }

    if (payload.action === 'claim_pro_trial' && payload.schoolId) {
      var trialUpdated = false;
      var trialList = readAccountsFromSheet(ss).map(function(a) {
        if (a.id === payload.schoolId) {
          if (a.proTrialStatus === 'claimed' || a.proTrialStatus === 'consumed' || a.proStatus === 'active') {
            return a;
          }
          a.proStatus = 'active';
          a.proActivatedAt = payload.proActivatedAt || nowStr;
          a.proExpiresAt = payload.proExpiresAt || nowStr;
          a.proTrialStatus = 'claimed';
          a.proTrialClaimedAt = payload.proTrialClaimedAt || nowStr;
          a.proIsTrial = true;
          a.updatedAt = payload.updatedAt || nowStr;
          trialUpdated = true;
        }
        return a;
      });
      if (trialUpdated) {
        writeAccountsToSheet(ss, trialList);
      }
      return jsonResponse({ ok: trialUpdated, claimed: trialUpdated });
    }

    if (payload.action === 'reset_school_password' && payload.username && payload.npsn && payload.email && payload.passwordHash) {
      var matched = false;
      var reqUser = String(payload.username).trim().toLowerCase();
      var reqResetNpsn = String(payload.npsn).trim();
      var reqResetEmail = String(payload.email).trim().toLowerCase();
      var resetList = readAccountsFromSheet(ss).map(function(a) {
        if (
          String(a.username || '').trim().toLowerCase() === reqUser &&
          String(a.npsn || '').trim() === reqResetNpsn &&
          String(a.email || '').trim().toLowerCase() === reqResetEmail &&
          a.status !== 'rejected'
        ) {
          a.passwordHash = payload.passwordHash;
          a.updatedAt = payload.updatedAt || nowStr;
          matched = true;
        }
        return a;
      });
      if (!matched) {
        return jsonResponse({ ok: false, error: 'Username, NPSN, dan Email tidak cocok.' });
      }
      writeAccountsToSheet(ss, resetList);
      return jsonResponse({ ok: true, reset: true });
    }

    if (payload.action === 'submit_pro_payment' && payload.schoolId) {
      var payList = readAccountsFromSheet(ss).map(function(a) {
        if (a.id === payload.schoolId) {
          a.proStatus = payload.proStatus || 'pending';
          a.proRequestedAt = payload.proRequestedAt || nowStr;
          a.proPaymentMethod = payload.proPaymentMethod || '';
          a.proPaymentNote = payload.proPaymentNote || '';
          a.proPaymentProofName = payload.proPaymentProofName || '';
          a.proPaymentProofMime = payload.proPaymentProofMime || '';
          a.updatedAt = payload.updatedAt || nowStr;
        }
        return a;
      });
      writeAccountsToSheet(ss, payList);
      upsertProofChunksForSchool(ss, payload.schoolId, payload.proPaymentProofDataUrl || '', nowStr);
      return jsonResponse({ ok: true, submitted: true });
    }

    if (payload.action === 'update_school_pro_status' && payload.schoolId) {
      var proList = readAccountsFromSheet(ss).map(function(a) {
        if (a.id === payload.schoolId) {
          a.proStatus = payload.proStatus || 'none';
          a.proActivatedAt = payload.proActivatedAt || '';
          a.proExpiresAt = payload.proExpiresAt || '';
          if (payload.proStatus === 'active') {
            a.proIsTrial = false;
            if (a.proTrialStatus === 'eligible' || a.proTrialStatus === 'claimed') {
              a.proTrialStatus = 'consumed';
            }
          }
          a.updatedAt = payload.updatedAt || nowStr;
        }
        return a;
      });
      writeAccountsToSheet(ss, proList);
      return jsonResponse({ ok: true, updated: true });
    }

    if (payload.action === 'save_school_workspace' && payload.schoolId && payload.workspace) {
      var shWs = getOrCreateSheet(ss, 'Workspace_Sekolah', ['School_ID', 'Username', 'Payload_JSON', 'Diperbarui']);
      var wsJson = JSON.stringify(payload.workspace);
      var foundRow = -1;
      if (shWs.getLastRow() >= 2) {
        var ids = shWs.getRange(2, 1, shWs.getLastRow() - 1, 1).getValues();
        for (var idx = 0; idx < ids.length; idx++) {
          if (String(ids[idx][0]) === String(payload.schoolId)) {
            foundRow = idx + 2;
            break;
          }
        }
      }
      if (foundRow > 0) {
        shWs.getRange(foundRow, 1, 1, 4).setValues([[payload.schoolId, payload.schoolUsername || '', wsJson, nowStr]]);
      } else {
        shWs.appendRow([payload.schoolId, payload.schoolUsername || '', wsJson, nowStr]);
      }
      return jsonResponse({ ok: true, updatedAt: nowStr });
    }

    if (payload.action === 'log_activity' && payload.activity) {
      appendActivityToSheet(ss, payload.activity);
      return jsonResponse({ ok: true, logged: true });
    }

    if (payload.action === 'send_support_message' && payload.message) {
      upsertSupportMessageToSheet(ss, payload.message);
      return jsonResponse({ ok: true, sent: true });
    }

    if (payload.action === 'mark_support_read' && payload.schoolId) {
      markSupportReadInSheet(ss, payload.schoolId, payload.readerRole || 'master_admin');
      return jsonResponse({ ok: true, marked: true });
    }

    // 1. Sheet Identitas & Status
    var shId = getOrCreateSheet(ss, 'Identitas', ['Kunci', 'Nilai', 'Diperbarui']);
    shId.clearContents();
    shId.getRange(1, 1, 1, 3).setValues([['Kunci', 'Nilai', 'Diperbarui']]).setFontWeight('bold');
    shId.getRange(2, 1, 4, 3).setValues([
      ['Nama Sekolah', (payload.schoolIdentity && payload.schoolIdentity.name) || '', nowStr],
      ['Subjudul / Kota', (payload.schoolIdentity && payload.schoolIdentity.subtitle) || '', nowStr],
      ['Profil Aktif', payload.activeProfile || 'reguler', nowStr],
      ['Otomatis Aktif', payload.masterEnabled ? 'ON' : 'OFF', nowStr]
    ]);

    // 2. Sheet Pengaturan Audio
    if (payload.audioSettings) {
      var shAudio = getOrCreateSheet(ss, 'Pengaturan_Audio', ['Parameter', 'Nilai']);
      var keys = Object.keys(payload.audioSettings);
      var rows = keys.map(function(k) { return [k, String(payload.audioSettings[k])]; });
      shAudio.clearContents();
      shAudio.getRange(1, 1, 1, 2).setValues([['Parameter', 'Nilai']]).setFontWeight('bold');
      if (rows.length > 0) {
        shAudio.getRange(2, 1, rows.length, 2).setValues(rows);
      }
    }

    // 3. Sheet Jadwal Pelajaran
    var shJadwal = getOrCreateSheet(ss, 'Jadwal_Bel', ['Profil', 'Hari', 'Jam', 'Nama Sesi', 'Kategori', 'Nada Bel', 'Aktif', 'Teks Indonesia', 'Teks Inggris', 'ID']);
    var jadwalRows = [];
    if (payload.profileSchedules) {
      PROFILES.forEach(function(prof) {
        var wk = payload.profileSchedules[prof];
        if (!wk) return;
        DAYS.forEach(function(day) {
          var list = wk[day] || [];
          list.forEach(function(item) {
            jadwalRows.push([
              prof, day, item.time, item.name, item.category,
              item.bellTone, item.enabled ? 'AKTIF' : 'NONAKTIF',
              item.textId, item.textEn, item.id
            ]);
          });
        });
      });
    }
    shJadwal.clearContents();
    shJadwal.getRange(1, 1, 1, 10).setValues([['Profil', 'Hari', 'Jam', 'Nama Sesi', 'Kategori', 'Nada Bel', 'Aktif', 'Teks Indonesia', 'Teks Inggris', 'ID']]).setFontWeight('bold');
    if (jadwalRows.length > 0) {
      shJadwal.getRange(2, 1, jadwalRows.length, 10).setValues(jadwalRows);
    }

    // 4. Sheet Riwayat Siaran
    var shLog = getOrCreateSheet(ss, 'Riwayat_Siaran', ['Waktu', 'Judul Sesi', 'Sumber', 'Mode Bahasa', 'Status', 'Timestamp']);
    var logRows = (payload.broadcastLog || []).map(function(l) {
      return [l.timeLabel, l.title, l.source, l.languageMode, l.status, l.timestamp];
    });
    shLog.clearContents();
    shLog.getRange(1, 1, 1, 6).setValues([['Waktu', 'Judul Sesi', 'Sumber', 'Mode Bahasa', 'Status', 'Timestamp']]).setFontWeight('bold');
    if (logRows.length > 0) {
      shLog.getRange(2, 1, logRows.length, 6).setValues(logRows);
    }

    // 5. Sheet Sekolah_Terdaftar & Pro_Proof_Chunks (jika disinkronkan oleh Master Admin)
    var compactPayload = payload;
    if (Array.isArray(payload.schoolAccounts)) {
      writeAccountsToSheet(ss, payload.schoolAccounts);
      payload.schoolAccounts.forEach(function(a) {
        if (a && a.id && a.proPaymentProofDataUrl) {
          upsertProofChunksForSchool(ss, a.id, a.proPaymentProofDataUrl, nowStr);
        }
      });
      compactPayload = Object.assign({}, payload, {
        schoolAccounts: payload.schoolAccounts.map(function(a) {
          var copy = Object.assign({}, a);
          delete copy.proPaymentProofDataUrl;
          return copy;
        })
      });
    }

    // 6. Sheet Sekolah_Aktivitas (jika disertakan)
    if (Array.isArray(payload.schoolActivities)) {
      payload.schoolActivities.forEach(function(act) {
        appendActivityToSheet(ss, act);
      });
    }

    // 7. Sheet DB_JSON untuk Auto-Pull dua arah (tanpa bukti base64 besar agar aman batas 50rb karakter sel)
    var dbJsonStr = JSON.stringify(compactPayload);
    if (dbJsonStr.length > 48000 && compactPayload.openingSoundDataUrl) {
      var trimmedCompact = Object.assign({}, compactPayload);
      delete trimmedCompact.openingSoundDataUrl;
      dbJsonStr = JSON.stringify(trimmedCompact);
    }
    var shDb = getOrCreateSheet(ss, 'DB_JSON', ['Kunci', 'Payload_JSON', 'Diperbarui']);
    shDb.getRange(2, 1, 1, 3).setValues([['workspace', dbJsonStr.slice(0, 49500), nowStr]]);

    return jsonResponse({ ok: true, updatedAt: nowStr });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
`;
}
