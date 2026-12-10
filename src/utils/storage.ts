import {
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_SCHOOL_IDENTITY,
  createDefaultProfileSchedules,
  createDefaultWeeklySchedule,
} from '../data/defaultSchedules';
import type {
  AppearanceSettings,
  AudioSettings,
  AuthSession,
  BroadcastLogEntry,
  ChimePresetId,
  CustomAnnouncementPreset,
  ProBillingSettings,
  ProfileSchedulesMap,
  ScheduleProfileId,
  SchoolAccount,
  SchoolActivityEntry,
  SchoolIdentity,
  SyncConfig,
  WeeklySchedule,
} from '../types/bell';
import { DEFAULT_APPEARANCE_SETTINGS } from './appearanceMeta';
import {
  DEFAULT_PRO_BILLING_SETTINGS,
  normalizeProBillingSettings,
} from './proTierLogic';
import { mergeSupportMessages } from './supportChatLogic';
import { normalizeAlertSoundPreferences } from './alertToneLogic';
import type { SupportChatMessage } from '../types/bell';

export const SCHOOL_ACCOUNTS_STORAGE_KEY = 'bel_sekolah_accounts_v1';
export const SUPPORT_MESSAGES_STORAGE_KEY = 'bel_sekolah_support_messages_v1';

const STORAGE_KEYS = {
  SCHEDULES: 'bel_sekolah_schedules_v1',
  PROFILE_SCHEDULES: 'bel_sekolah_profile_schedules_v2',
  ACTIVE_PROFILE: 'bel_sekolah_active_profile_v2',
  SETTINGS: 'bel_sekolah_audio_settings_v1',
  IDENTITY: 'bel_sekolah_identity_v1',
  MASTER_ENABLED: 'bel_sekolah_master_enabled_v1',
  CUSTOM_PRESETS: 'bel_sekolah_custom_presets_v2',
  BROADCAST_LOG: 'bel_sekolah_broadcast_log_v2',
  SYNC_CONFIG: 'bel_sekolah_sync_config_v1',
  PENDING_APPS_SCRIPT: 'bel_sekolah_pending_apps_script_v1',
  AUTH_SESSION: 'bel_sekolah_auth_session_v1',
  SCHOOL_ACCOUNTS: SCHOOL_ACCOUNTS_STORAGE_KEY,
  APPEARANCE: 'bel_sekolah_appearance_v1',
  GLOBAL_AUTHOR_CREDIT: 'bel_sekolah_global_author_credit_v1',
  GLOBAL_MASTER_LOGO: 'bel_sekolah_global_master_logo_v1',
  GLOBAL_OPENING_SOUND: 'bel_sekolah_global_opening_sound_v1',
  GLOBAL_PRO_BILLING: 'bel_sekolah_global_pro_billing_v1',
  GLOBAL_DEV_WHATSAPP: 'bel_sekolah_global_dev_whatsapp_v1',
  SCHOOL_ACTIVITIES: 'bel_sekolah_activities_v1',
  SUPPORT_MESSAGES: SUPPORT_MESSAGES_STORAGE_KEY,
  DELETED_SUPPORT_IDS: 'bel_sekolah_deleted_support_ids_v1',
};

function scopedKey(baseKey: string, scopeKey?: string): string {
  if (!scopeKey || scopeKey === 'master') {
    return baseKey;
  }
  return `${baseKey}__${scopeKey}`;
}

export function loadAuthSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.AUTH_SESSION);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (
      parsed &&
      (parsed.role === 'master_admin' || parsed.role === 'school_admin') &&
      typeof parsed.userId === 'string' &&
      typeof parsed.schoolName === 'string'
    ) {
      return parsed as AuthSession;
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveAuthSession(session: AuthSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
    } else {
      localStorage.setItem(STORAGE_KEYS.AUTH_SESSION, JSON.stringify(session));
    }
  } catch {
    // ignore
  }
}

export function loadSchoolAccounts(): SchoolAccount[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SCHOOL_ACCOUNTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SchoolAccount[]) : [];
  } catch {
    return [];
  }
}

export function saveSchoolAccounts(accounts: SchoolAccount[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SCHOOL_ACCOUNTS, JSON.stringify(accounts));
  } catch {
    // ignore
  }
}

export function loadGlobalAuthorCredit(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.GLOBAL_AUTHOR_CREDIT);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

export function saveGlobalAuthorCredit(visible: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEYS.GLOBAL_AUTHOR_CREDIT, String(visible));
  } catch {
    // ignore
  }
}

export function loadGlobalMasterLogo(): string | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.GLOBAL_MASTER_LOGO);
    return raw && raw.length > 0 ? raw : null;
  } catch {
    return null;
  }
}

export function saveGlobalMasterLogo(logoDataUrl: string | null): void {
  try {
    if (!logoDataUrl) {
      localStorage.removeItem(STORAGE_KEYS.GLOBAL_MASTER_LOGO);
    } else {
      localStorage.setItem(STORAGE_KEYS.GLOBAL_MASTER_LOGO, logoDataUrl);
    }
  } catch {
    // ignore
  }
}

export interface GlobalOpeningSoundConfig {
  preset: ChimePresetId;
  dataUrl: string | null;
  name: string | null;
}

export function loadGlobalOpeningSound(): GlobalOpeningSoundConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.GLOBAL_OPENING_SOUND);
    if (!raw) {
      return { preset: 'westminster', dataUrl: null, name: null };
    }
    const parsed = JSON.parse(raw) as Partial<GlobalOpeningSoundConfig>;
    return {
      preset: parsed.preset || 'westminster',
      dataUrl: typeof parsed.dataUrl === 'string' && parsed.dataUrl ? parsed.dataUrl : null,
      name: typeof parsed.name === 'string' && parsed.name ? parsed.name : null,
    };
  } catch {
    return { preset: 'westminster', dataUrl: null, name: null };
  }
}

export function saveGlobalOpeningSound(config: GlobalOpeningSoundConfig): void {
  try {
    localStorage.setItem(STORAGE_KEYS.GLOBAL_OPENING_SOUND, JSON.stringify(config));
  } catch {
    // ignore
  }
}

export function loadGlobalProBillingSettings(): ProBillingSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.GLOBAL_PRO_BILLING);
    if (!raw) {
      return normalizeProBillingSettings(DEFAULT_PRO_BILLING_SETTINGS);
    }
    const parsed = JSON.parse(raw) as Partial<ProBillingSettings>;
    return normalizeProBillingSettings(parsed);
  } catch {
    return normalizeProBillingSettings(DEFAULT_PRO_BILLING_SETTINGS);
  }
}

export function saveGlobalProBillingSettings(
  settings: ProBillingSettings
): void {
  try {
    const normalized = normalizeProBillingSettings(settings);
    localStorage.setItem(
      STORAGE_KEYS.GLOBAL_PRO_BILLING,
      JSON.stringify(normalized)
    );
  } catch {
    // ignore
  }
}

export function loadGlobalDeveloperWhatsapp(): string {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.GLOBAL_DEV_WHATSAPP);
    return raw ? raw.trim() : '';
  } catch {
    return '';
  }
}

export function saveGlobalDeveloperWhatsapp(phone: string): void {
  try {
    const trimmed = phone.trim().slice(0, 32);
    if (!trimmed) {
      localStorage.removeItem(STORAGE_KEYS.GLOBAL_DEV_WHATSAPP);
    } else {
      localStorage.setItem(STORAGE_KEYS.GLOBAL_DEV_WHATSAPP, trimmed);
    }
  } catch {
    // ignore
  }
}

export function loadSchoolActivities(): SchoolActivityEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SCHOOL_ACTIVITIES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SchoolActivityEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveSchoolActivities(entries: SchoolActivityEntry[]): void {
  try {
    localStorage.setItem(
      STORAGE_KEYS.SCHOOL_ACTIVITIES,
      JSON.stringify(entries.slice(0, 150))
    );
  } catch {
    // ignore
  }
}

export function loadAppearanceSettings(scopeKey?: string): AppearanceSettings {
  const globalCredit = loadGlobalAuthorCredit();
  try {
    const raw = localStorage.getItem(scopedKey(STORAGE_KEYS.APPEARANCE, scopeKey));
    if (!raw) {
      return { ...DEFAULT_APPEARANCE_SETTINGS, showAuthorCredit: globalCredit };
    }
    const parsed = JSON.parse(raw) as Partial<AppearanceSettings>;
    return {
      ...DEFAULT_APPEARANCE_SETTINGS,
      ...parsed,
      showAuthorCredit: globalCredit,
    };
  } catch {
    return { ...DEFAULT_APPEARANCE_SETTINGS, showAuthorCredit: globalCredit };
  }
}

export function saveAppearanceSettings(
  settings: AppearanceSettings,
  scopeKey?: string
): void {
  try {
    localStorage.setItem(
      scopedKey(STORAGE_KEYS.APPEARANCE, scopeKey),
      JSON.stringify(settings)
    );
  } catch {
    // ignore
  }
}

export function loadProfileSchedules(scopeKey?: string): ProfileSchedulesMap {
  const defaults = createDefaultProfileSchedules();
  try {
    const rawV2 = localStorage.getItem(
      scopedKey(STORAGE_KEYS.PROFILE_SCHEDULES, scopeKey)
    );
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<ProfileSchedulesMap>;
      if (parsed && parsed.reguler && parsed.ujian && parsed.ramadhan) {
        return {
          reguler: parsed.reguler,
          ujian: parsed.ujian,
          ramadhan: parsed.ramadhan,
        };
      }
    }
    if (!scopeKey || scopeKey === 'master') {
      const rawV1 = localStorage.getItem(STORAGE_KEYS.SCHEDULES);
      if (rawV1) {
        const legacy = JSON.parse(rawV1) as WeeklySchedule;
        if (legacy && Array.isArray(legacy.senin)) {
          return {
            ...defaults,
            reguler: legacy,
          };
        }
      }
    }
  } catch {
    // fallback
  }
  return defaults;
}

export function saveProfileSchedules(
  profiles: ProfileSchedulesMap,
  scopeKey?: string
): void {
  try {
    localStorage.setItem(
      scopedKey(STORAGE_KEYS.PROFILE_SCHEDULES, scopeKey),
      JSON.stringify(profiles)
    );
  } catch {
    // ignore
  }
}

export function loadActiveProfile(scopeKey?: string): ScheduleProfileId {
  try {
    const raw = localStorage.getItem(
      scopedKey(STORAGE_KEYS.ACTIVE_PROFILE, scopeKey)
    );
    if (
      raw === 'reguler' ||
      raw === 'ujian' ||
      raw === 'ramadhan' ||
      raw === 'libur'
    ) {
      return raw;
    }
  } catch {
    // ignore
  }
  return 'reguler';
}

export function saveActiveProfile(
  profile: ScheduleProfileId,
  scopeKey?: string
): void {
  try {
    localStorage.setItem(
      scopedKey(STORAGE_KEYS.ACTIVE_PROFILE, scopeKey),
      profile
    );
  } catch {
    // ignore
  }
}

export function loadSchedules(): WeeklySchedule {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SCHEDULES);
    if (!raw) return createDefaultWeeklySchedule();
    const parsed = JSON.parse(raw) as WeeklySchedule;
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.senin)) {
      return parsed;
    }
  } catch {
    // fallback
  }
  return createDefaultWeeklySchedule();
}

export function saveSchedules(schedules: WeeklySchedule): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SCHEDULES, JSON.stringify(schedules));
  } catch {
    // ignore
  }
}

export function loadAudioSettings(scopeKey?: string): AudioSettings {
  try {
    const raw = localStorage.getItem(scopedKey(STORAGE_KEYS.SETTINGS, scopeKey));
    if (!raw) return DEFAULT_AUDIO_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AudioSettings>;
    return {
      ...DEFAULT_AUDIO_SETTINGS,
      ...parsed,
      alertTones: normalizeAlertSoundPreferences(parsed.alertTones),
    };
  } catch {
    return DEFAULT_AUDIO_SETTINGS;
  }
}

export function saveAudioSettings(
  settings: AudioSettings,
  scopeKey?: string
): void {
  try {
    localStorage.setItem(
      scopedKey(STORAGE_KEYS.SETTINGS, scopeKey),
      JSON.stringify(settings)
    );
  } catch {
    // ignore
  }
}

export function loadSchoolIdentity(
  scopeKey?: string,
  fallbackName?: string
): SchoolIdentity {
  try {
    const raw = localStorage.getItem(scopedKey(STORAGE_KEYS.IDENTITY, scopeKey));
    if (!raw) {
      return fallbackName
        ? { ...DEFAULT_SCHOOL_IDENTITY, name: fallbackName }
        : DEFAULT_SCHOOL_IDENTITY;
    }
    const parsed = JSON.parse(raw) as Partial<SchoolIdentity>;
    return {
      ...DEFAULT_SCHOOL_IDENTITY,
      ...parsed,
    };
  } catch {
    return fallbackName
      ? { ...DEFAULT_SCHOOL_IDENTITY, name: fallbackName }
      : DEFAULT_SCHOOL_IDENTITY;
  }
}

export function saveSchoolIdentity(
  identity: SchoolIdentity,
  scopeKey?: string
): void {
  try {
    localStorage.setItem(
      scopedKey(STORAGE_KEYS.IDENTITY, scopeKey),
      JSON.stringify(identity)
    );
  } catch {
    // ignore
  }
}

export function loadMasterEnabled(scopeKey?: string): boolean {
  try {
    const raw = localStorage.getItem(
      scopedKey(STORAGE_KEYS.MASTER_ENABLED, scopeKey)
    );
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

export function saveMasterEnabled(
  enabled: boolean,
  scopeKey?: string
): void {
  try {
    localStorage.setItem(
      scopedKey(STORAGE_KEYS.MASTER_ENABLED, scopeKey),
      String(enabled)
    );
  } catch {
    // ignore
  }
}

export function loadCustomPresets(scopeKey?: string): CustomAnnouncementPreset[] {
  try {
    const raw = localStorage.getItem(
      scopedKey(STORAGE_KEYS.CUSTOM_PRESETS, scopeKey)
    );
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomPresets(
  presets: CustomAnnouncementPreset[],
  scopeKey?: string
): void {
  try {
    localStorage.setItem(
      scopedKey(STORAGE_KEYS.CUSTOM_PRESETS, scopeKey),
      JSON.stringify(presets)
    );
  } catch {
    // ignore
  }
}

export function loadBroadcastLog(scopeKey?: string): BroadcastLogEntry[] {
  try {
    const raw = localStorage.getItem(
      scopedKey(STORAGE_KEYS.BROADCAST_LOG, scopeKey)
    );
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveBroadcastLog(
  entries: BroadcastLogEntry[],
  scopeKey?: string
): void {
  try {
    localStorage.setItem(
      scopedKey(STORAGE_KEYS.BROADCAST_LOG, scopeKey),
      JSON.stringify(entries.slice(0, 60))
    );
  } catch {
    // ignore
  }
}

function getViteEnvString(key: string): string {
  try {
    const meta = import.meta as unknown as {
      env?: Record<string, string | undefined>;
    };
    const val = meta?.env?.[key];
    return typeof val === 'string' ? val.trim() : '';
  } catch {
    return '';
  }
}

const DEFAULT_SYNC_CONFIG: SyncConfig = {
  appsScriptUrl: getViteEnvString('VITE_DEFAULT_APPS_SCRIPT_URL'),
  spreadsheetUrl: getViteEnvString('VITE_DEFAULT_SPREADSHEET_URL'),
  autoSyncEnabled: true,
};

export function loadSyncConfig(): SyncConfig {
  const envScriptUrl = getViteEnvString('VITE_DEFAULT_APPS_SCRIPT_URL');
  const envSheetUrl = getViteEnvString('VITE_DEFAULT_SPREADSHEET_URL');
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SYNC_CONFIG);
    if (!raw) {
      return {
        appsScriptUrl: envScriptUrl,
        spreadsheetUrl: envSheetUrl,
        autoSyncEnabled: true,
      };
    }
    const parsed = JSON.parse(raw) as Partial<SyncConfig>;
    return {
      appsScriptUrl:
        typeof parsed.appsScriptUrl === 'string' && parsed.appsScriptUrl.trim()
          ? parsed.appsScriptUrl
          : envScriptUrl,
      spreadsheetUrl:
        typeof parsed.spreadsheetUrl === 'string' && parsed.spreadsheetUrl.trim()
          ? parsed.spreadsheetUrl
          : envSheetUrl,
      autoSyncEnabled:
        typeof parsed.autoSyncEnabled === 'boolean'
          ? parsed.autoSyncEnabled
          : true,
    };
  } catch {
    return DEFAULT_SYNC_CONFIG;
  }
}

export function saveSyncConfig(config: SyncConfig): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SYNC_CONFIG, JSON.stringify(config));
  } catch {
    // ignore
  }
}

export function loadPendingAppsScriptPayload(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEYS.PENDING_APPS_SCRIPT);
  } catch {
    return null;
  }
}

export function savePendingAppsScriptPayload(jsonPayload: string | null): void {
  try {
    if (jsonPayload === null) {
      localStorage.removeItem(STORAGE_KEYS.PENDING_APPS_SCRIPT);
    } else {
      localStorage.setItem(STORAGE_KEYS.PENDING_APPS_SCRIPT, jsonPayload);
    }
  } catch {
    // ignore
  }
}

export function loadSupportMessages(): SupportChatMessage[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SUPPORT_MESSAGES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? mergeSupportMessages([], parsed as SupportChatMessage[])
      : [];
  } catch {
    return [];
  }
}

export function saveSupportMessages(messages: SupportChatMessage[]): void {
  try {
    const normalized = mergeSupportMessages([], messages);
    localStorage.setItem(
      STORAGE_KEYS.SUPPORT_MESSAGES,
      JSON.stringify(normalized)
    );
  } catch {
    // ignore
  }
}

export function loadDeletedSupportMessageIds(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DELETED_SUPPORT_IDS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      .slice(-500);
  } catch {
    return [];
  }
}

export function saveDeletedSupportMessageIds(ids: string[]): void {
  try {
    const unique = Array.from(
      new Set(
        ids
          .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
          .map((id) => id.trim())
      )
    ).slice(-500);
    localStorage.setItem(
      STORAGE_KEYS.DELETED_SUPPORT_IDS,
      JSON.stringify(unique)
    );
  } catch {
    // ignore
  }
}

