import crypto from 'node:crypto';
import type {
  AppearanceSettings,
  AudioSettings,
  BroadcastLogEntry,
  ChimePresetId,
  CustomAnnouncementPreset,
  GlobalAppSettings,
  ProBillingSettings,
  ProSubscriptionStatus,
  ProTrialStatus,
  ProfileSchedulesMap,
  ScheduleProfileId,
  SchoolAccount,
  SchoolActivityAction,
  SchoolActivityEntry,
  SchoolIdentity,
  SupportChatCategory,
  SupportChatMessage,
  SyncConfig,
} from '../../../src/types/bell';

export interface HybridWorkspaceRecord {
  schoolId: string;
  ownerUid?: string;
  schoolIdentity: SchoolIdentity;
  activeProfile: ScheduleProfileId;
  masterEnabled: boolean;
  audioSettings?: Partial<AudioSettings>;
  profileSchedules?: Partial<ProfileSchedulesMap>;
  customPresets?: CustomAnnouncementPreset[];
  broadcastLog?: BroadcastLogEntry[];
  appearanceSettings?: Partial<AppearanceSettings>;
  syncConfig?: Partial<SyncConfig>;
  updatedAt: string;
}

export function clampStr(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.slice(0, maxLen);
}

export function sanitizeDbId(raw: unknown, maxLen = 128): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, maxLen);
  return cleaned;
}

export function normalizeSchoolDupName(name: string): string {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeUsernameForDb(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '')
    .slice(0, 40);
}

/**
 * Safely parses optional ?since=<timestamp> query parameters (ISO 8601 or epoch ms).
 * Returns null when omitted or invalid so parameterized queries fall back to full sync.
 */
export function parseSinceParam(rawSince: unknown): Date | null {
  if (typeof rawSince !== 'string') return null;
  const trimmed = rawSince.trim();
  if (!trimmed) return null;

  if (/^\d{10,16}$/.test(trimmed)) {
    const num = Number(trimmed);
    const ms = trimmed.length <= 10 ? num * 1000 : num;
    const d = new Date(ms);
    return Number.isFinite(d.getTime()) ? d : null;
  }

  const parsed = Date.parse(trimmed);
  if (!Number.isFinite(parsed)) return null;
  return new Date(parsed);
}

export function toIsoOrUndefined(value: unknown): string | undefined {
  if (!value) return undefined;
  if (value instanceof Date) {
    return Number.isFinite(value.getTime()) ? value.toISOString() : undefined;
  }
  if (typeof value === 'string') {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;
  }
  return undefined;
}

export async function verifyPbkdf2PasswordNode(
  password: string,
  storedHash: string
): Promise<boolean> {
  if (!password || !storedHash) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_v1') {
    return false;
  }
  const iterations = Number(parts[1]);
  if (!Number.isFinite(iterations) || iterations < 1000 || iterations > 500000) {
    return false;
  }
  const saltHex = parts[2];
  const expectedHex = parts[3];
  if (!/^[a-f0-9]+$/i.test(saltHex) || !/^[a-f0-9]+$/i.test(expectedHex)) {
    return false;
  }

  const saltBuf = Buffer.from(saltHex, 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');

  const derivedBuf = await new Promise<Buffer>((resolve, reject) => {
    crypto.pbkdf2(
      password,
      saltBuf,
      iterations,
      expectedBuf.length,
      'sha256',
      (err, key) => {
        if (err) reject(err);
        else resolve(key);
      }
    );
  });

  if (derivedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

export function mapSchoolAccountRow(
  row: Record<string, unknown>,
  options?: { includeSensitiveHashes?: boolean }
): SchoolAccount {
  const includeHashes = Boolean(options?.includeSensitiveHashes);
  const nowIso = new Date().toISOString();
  return {
    id: String(row.id ?? ''),
    username: String(row.username ?? ''),
    schoolName: String(row.school_name ?? ''),
    npsn: String(row.npsn ?? '00000000'),
    email: String(row.email ?? ''),
    phone: String(row.phone ?? ''),
    passwordHash: includeHashes ? String(row.password_hash ?? '') : '',
    ...(includeHashes && typeof row.recovery_proof_hash === 'string'
      ? { recoveryProofHash: row.recovery_proof_hash }
      : {}),
    status:
      row.status === 'approved' || row.status === 'rejected'
        ? row.status
        : 'pending',
    role: 'school_admin',
    ownerUid: typeof row.owner_uid === 'string' ? row.owner_uid : undefined,
    approvedAt: toIsoOrUndefined(row.approved_at),
    proStatus:
      row.pro_status === 'pending' ||
      row.pro_status === 'active' ||
      row.pro_status === 'expired'
        ? (row.pro_status as ProSubscriptionStatus)
        : 'none',
    proActivatedAt: toIsoOrUndefined(row.pro_activated_at),
    proExpiresAt: toIsoOrUndefined(row.pro_expires_at),
    proRequestedAt: toIsoOrUndefined(row.pro_requested_at),
    proPaymentMethod:
      typeof row.pro_payment_method === 'string' && row.pro_payment_method
        ? row.pro_payment_method
        : undefined,
    proPaymentNote:
      typeof row.pro_payment_note === 'string' && row.pro_payment_note
        ? row.pro_payment_note
        : undefined,
    proPaymentProofDataUrl:
      typeof row.pro_payment_proof_data_url === 'string' &&
      row.pro_payment_proof_data_url
        ? row.pro_payment_proof_data_url
        : undefined,
    proPaymentProofName:
      typeof row.pro_payment_proof_name === 'string' &&
      row.pro_payment_proof_name
        ? row.pro_payment_proof_name
        : undefined,
    proPaymentProofMime:
      typeof row.pro_payment_proof_mime === 'string' &&
      row.pro_payment_proof_mime
        ? row.pro_payment_proof_mime
        : undefined,
    proPaymentProofSizeBytes:
      typeof row.pro_payment_proof_size_bytes === 'number'
        ? row.pro_payment_proof_size_bytes
        : undefined,
    proTrialStatus:
      row.pro_trial_status === 'eligible' ||
      row.pro_trial_status === 'claimed' ||
      row.pro_trial_status === 'consumed'
        ? (row.pro_trial_status as ProTrialStatus)
        : undefined,
    proTrialClaimedAt: toIsoOrUndefined(row.pro_trial_claimed_at),
    proIsTrial:
      typeof row.pro_is_trial === 'boolean' ? row.pro_is_trial : undefined,
    createdAt: toIsoOrUndefined(row.created_at) ?? nowIso,
    updatedAt: toIsoOrUndefined(row.updated_at) ?? nowIso,
  };
}

export function mapGlobalSettingsRow(
  row: Record<string, unknown>
): GlobalAppSettings & { updatedAt: string } {
  const billingRaw =
    row.pro_billing_settings &&
    typeof row.pro_billing_settings === 'object' &&
    'methods' in (row.pro_billing_settings as Record<string, unknown>)
      ? (row.pro_billing_settings as ProBillingSettings)
      : undefined;

  return {
    showAuthorCredit:
      typeof row.show_author_credit === 'boolean' ? row.show_author_credit : true,
    masterLogoDataUrl:
      typeof row.master_logo_data_url === 'string'
        ? row.master_logo_data_url
        : null,
    openingSoundPreset:
      typeof row.opening_sound_preset === 'string'
        ? (row.opening_sound_preset as ChimePresetId)
        : 'westminster',
    openingSoundDataUrl:
      typeof row.opening_sound_data_url === 'string'
        ? row.opening_sound_data_url
        : null,
    openingSoundName:
      typeof row.opening_sound_name === 'string' ? row.opening_sound_name : null,
    appsScriptUrl:
      typeof row.apps_script_url === 'string' ? row.apps_script_url : '',
    spreadsheetUrl:
      typeof row.spreadsheet_url === 'string' ? row.spreadsheet_url : '',
    ...(billingRaw ? { proBillingSettings: billingRaw } : {}),
    developerWhatsappNumber:
      typeof row.developer_whatsapp_number === 'string'
        ? row.developer_whatsapp_number
        : '',
    updatedAt: toIsoOrUndefined(row.updated_at) ?? new Date().toISOString(),
  };
}

export function mapWorkspaceRow(row: Record<string, unknown>): HybridWorkspaceRecord {
  const activeProf =
    row.active_profile === 'ujian' ||
    row.active_profile === 'ramadhan' ||
    row.active_profile === 'libur'
      ? row.active_profile
      : 'reguler';

  return {
    schoolId: String(row.school_id ?? ''),
    ownerUid: typeof row.owner_uid === 'string' ? row.owner_uid : undefined,
    schoolIdentity: {
      name: typeof row.school_name === 'string' ? row.school_name : 'Sekolah',
      subtitle:
        typeof row.school_subtitle === 'string'
          ? row.school_subtitle
          : 'Sistem Audio Sekolah Otomatis',
      logoDataUrl:
        typeof row.logo_data_url === 'string' ? row.logo_data_url : null,
    },
    activeProfile: activeProf,
    masterEnabled:
      typeof row.master_enabled === 'boolean' ? row.master_enabled : true,
    audioSettings:
      row.audio_settings && typeof row.audio_settings === 'object'
        ? (row.audio_settings as Partial<AudioSettings>)
        : undefined,
    profileSchedules:
      row.profile_schedules && typeof row.profile_schedules === 'object'
        ? (row.profile_schedules as Partial<ProfileSchedulesMap>)
        : undefined,
    customPresets: Array.isArray(row.custom_presets)
      ? (row.custom_presets as CustomAnnouncementPreset[])
      : undefined,
    broadcastLog: Array.isArray(row.broadcast_log)
      ? (row.broadcast_log as BroadcastLogEntry[])
      : undefined,
    appearanceSettings:
      row.appearance_settings && typeof row.appearance_settings === 'object'
        ? (row.appearance_settings as Partial<AppearanceSettings>)
        : undefined,
    syncConfig:
      row.sync_config && typeof row.sync_config === 'object'
        ? (row.sync_config as Partial<SyncConfig>)
        : undefined,
    updatedAt: toIsoOrUndefined(row.updated_at) ?? new Date().toISOString(),
  };
}

export function mapActivityRow(row: Record<string, unknown>): SchoolActivityEntry {
  const nowIso = new Date().toISOString();
  return {
    id: String(row.id ?? ''),
    schoolId: String(row.school_id ?? ''),
    schoolName: String(row.school_name ?? 'Sekolah'),
    username: String(row.username ?? 'admin'),
    actionType: (row.action_type as SchoolActivityAction) ?? 'broadcast',
    description: String(row.description ?? ''),
    timeLabel: String(row.time_label ?? '00:00:00'),
    timestamp: toIsoOrUndefined(row.event_timestamp) ?? nowIso,
  };
}

export function mapSupportMessageRow(
  row: Record<string, unknown>
): SupportChatMessage {
  return {
    id: String(row.id ?? ''),
    schoolId: String(row.school_id ?? ''),
    schoolName: String(row.school_name ?? 'Sekolah'),
    schoolUsername: String(row.school_username ?? 'admin'),
    senderRole:
      row.sender_role === 'master_admin' ? 'master_admin' : 'school_admin',
    senderName: String(row.sender_name ?? 'Pengguna'),
    category: (row.category as SupportChatCategory) ?? 'umum',
    text: String(row.text ?? ''),
    readByMaster: Boolean(row.read_by_master),
    readBySchool: Boolean(row.read_by_school),
    createdAt: toIsoOrUndefined(row.created_at) ?? new Date().toISOString(),
  };
}
