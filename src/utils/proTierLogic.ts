import type {
  AppFontId,
  AppThemeId,
  AppearanceSettings,
  AudioSettings,
  ProBillingSettings,
  ProPaymentMethodConfig,
  ProPaymentMethodId,
  ProSubscriptionStatus,
  ScheduleProfileId,
  SchoolAccount,
  SchoolIdentity,
  SpeechEnergyLevel,
  VoiceCharacterPresetId,
} from '../types/bell';
import { normalizeAlertSoundPreferences } from './alertToneLogic';

export const DEFAULT_BELL_LOGO_URL = '/default-bell-logo.svg';
export const DEFAULT_PRO_MONTHLY_PRICE = 75_000;
export const MAX_PRO_MONTHLY_PRICE = 100_000_000;

export const PRO_MAX_PROOF_BYTES = 300 * 1024; // 300 KB (307,200 bytes)

export const ALLOWED_PROOF_MIMES = [
  'image/jpeg',
  'image/png',
  'application/pdf',
] as const;

export type AllowedProofMime = (typeof ALLOWED_PROOF_MIMES)[number];

export interface ProPaymentMethodOption extends ProPaymentMethodConfig {}

export function formatRupiahPrice(amount: number): string {
  const safe = Number.isFinite(amount)
    ? Math.max(0, Math.min(MAX_PRO_MONTHLY_PRICE, Math.round(amount)))
    : DEFAULT_PRO_MONTHLY_PRICE;
  return `Rp ${safe.toLocaleString('id-ID')}`;
}

export function formatProPriceLabel(amount: number): string {
  return `${formatRupiahPrice(amount)} / Bulan`;
}

export const PRO_PAYMENT_METHODS: ProPaymentMethodConfig[] = [
  {
    id: 'bank_transfer',
    title: 'Transfer Bank (BRI / BCA)',
    provider: 'Bank BRI — Kode Bank 002',
    accountNumber: '0123-0104-5890-531',
    accountName: 'Tamtowi Yahya',
    notes:
      'Cantumkan Nama Sekolah / NPSN pada berita transfer agar verifikasi Master Admin lebih cepat.',
    enabled: true,
    qrisImageDataUrl: null,
  },
  {
    id: 'ewallet',
    title: 'E-Wallet (DANA / OVO / GoPay)',
    provider: 'DANA & OVO Sekolah Digital',
    accountNumber: '0852-9100-7744',
    accountName: 'Tamtowi Yahya',
    notes:
      'Simpan tangkapan layar bukti transaksi berhasil (maks. 300 KB) lalu unggah pada formulir di bawah.',
    enabled: true,
    qrisImageDataUrl: null,
  },
  {
    id: 'qris',
    title: 'QRIS / Virtual Account Instansi',
    provider: 'QRIS Nasional — Bel Sekolah Nusantara',
    accountNumber: 'ID1020394857612',
    accountName: 'Tamtowi Yahya',
    notes:
      'Mendukung pembayaran melalui seluruh aplikasi m-Banking dan dompet digital berlogo QRIS.',
    enabled: true,
    qrisImageDataUrl: null,
  },
];

export const DEFAULT_PRO_BILLING_SETTINGS: ProBillingSettings = {
  monthlyPrice: DEFAULT_PRO_MONTHLY_PRICE,
  priceLabel: formatProPriceLabel(DEFAULT_PRO_MONTHLY_PRICE),
  methods: PRO_PAYMENT_METHODS.map((m) => ({ ...m })),
};

export function normalizeProBillingSettings(
  raw: Partial<ProBillingSettings> | null | undefined
): ProBillingSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_PRO_BILLING_SETTINGS,
      methods: DEFAULT_PRO_BILLING_SETTINGS.methods.map((m) => ({ ...m })),
    };
  }

  const parsedPrice =
    typeof raw.monthlyPrice === 'number' && Number.isFinite(raw.monthlyPrice)
      ? Math.max(0, Math.min(MAX_PRO_MONTHLY_PRICE, Math.round(raw.monthlyPrice)))
      : DEFAULT_PRO_MONTHLY_PRICE;

  const customLabel =
    typeof raw.priceLabel === 'string' && raw.priceLabel.trim().length > 0
      ? raw.priceLabel.trim().slice(0, 80)
      : formatProPriceLabel(parsedPrice);

  const rawMethods = Array.isArray(raw.methods) ? raw.methods : [];
  const sanitizedMethods: ProPaymentMethodConfig[] = [];
  const seenIds = new Set<string>();

  for (const item of rawMethods.slice(0, 12)) {
    if (!item || typeof item !== 'object') continue;
    const rawId =
      typeof item.id === 'string' && item.id.trim().length > 0
        ? item.id.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48)
        : `method_${sanitizedMethods.length + 1}`;
    if (seenIds.has(rawId)) continue;
    seenIds.add(rawId);

    const title =
      typeof item.title === 'string' && item.title.trim()
        ? item.title.trim().slice(0, 80)
        : 'Metode Pembayaran';
    sanitizedMethods.push({
      id: rawId,
      title,
      provider:
        typeof item.provider === 'string'
          ? item.provider.trim().slice(0, 100)
          : '',
      accountNumber:
        typeof item.accountNumber === 'string'
          ? item.accountNumber.trim().slice(0, 100)
          : '',
      accountName:
        typeof item.accountName === 'string'
          ? item.accountName.trim().slice(0, 80)
          : '',
      notes:
        typeof item.notes === 'string' ? item.notes.trim().slice(0, 300) : '',
      enabled: typeof item.enabled === 'boolean' ? item.enabled : true,
      qrisImageDataUrl:
        typeof item.qrisImageDataUrl === 'string' &&
        item.qrisImageDataUrl.length > 0 &&
        item.qrisImageDataUrl.length <= 180_000
          ? item.qrisImageDataUrl
          : null,
    });
  }

  return {
    monthlyPrice: parsedPrice,
    priceLabel: customLabel,
    methods:
      sanitizedMethods.length > 0
        ? sanitizedMethods
        : DEFAULT_PRO_BILLING_SETTINGS.methods.map((m) => ({ ...m })),
  };
}

export function getEnabledPaymentMethods(
  settings: ProBillingSettings
): ProPaymentMethodConfig[] {
  const normalized = normalizeProBillingSettings(settings);
  return normalized.methods.filter((m) => m.enabled);
}

export const PRO_LOCKED_QUICK_TRIGGERS = new Set<string>([
  'manual-rapat',
  'manual-evakuasi',
]);

export const PRO_LOCKED_PROFILES = new Set<ScheduleProfileId>([
  'ujian',
  'ramadhan',
]);

export const PRO_LOCKED_VOICE_CHARACTERS = new Set<VoiceCharacterPresetId>([
  'energik_pagi',
  'tegas_berwibawa',
  'berita_profesional',
  'hangat_ramah',
  'upacara_khidmat',
  'kustom',
]);

export const PRO_LOCKED_SPEECH_ENERGIES = new Set<SpeechEnergyLevel>([
  'bertenaga',
  'ekspresif',
]);

export const PRO_LOCKED_THEMES = new Set<AppThemeId>([
  'midnight_slate',
  'obsidian_emerald',
]);

export const PRO_LOCKED_FONTS = new Set<AppFontId>([
  'jakarta_dm',
  'outfit_public',
  'manrope_dm',
  'bricolage_jakarta',
]);

export const PRO_FEATURE_CATALOG: Array<{
  number: number;
  title: string;
  detail: string;
}> = [
  {
    number: 1,
    title: 'Bel Manual Rapat Guru & Bel Evakuasi',
    detail: 'Tombol Quick Trigger Rapat Guru dan sinyal darurat Evakuasi.',
  },
  {
    number: 2,
    title: 'Profil Jadwal Mode Ujian & Ramadhan',
    detail: 'Profil khusus Ujian/Sumatif dan jadwal adaptif bulan Ramadhan.',
  },
  {
    number: 3,
    title: 'Studio Siaran Langsung (Live Paging)',
    detail: 'Panggilan mikrofon langsung, preset cepat, dan siaran teks bebas.',
  },
  {
    number: 4,
    title: 'Karakter Suara & Pengaturan Manual Kustom',
    detail: '5 karakter penyiar (Energik, Tegas, Berita, Ramah, Khidmat) + slider kustom.',
  },
  {
    number: 5,
    title: 'Tekanan & Dinamika Intonasi Kalimat',
    detail: 'Mode dinamika Bertenaga dan Ekspresif & Energik.',
  },
  {
    number: 6,
    title: 'Unggah MP3 Nada Bel Pembuka',
    detail: 'Unggah file audio MP3/WAV kustom sebagai nada bel pembuka.',
  },
  {
    number: 7,
    title: 'Editor & Komposer Nada Bel Sesuai Keinginan',
    detail: 'Rangkai notasi nada dan melodi bel kustom secara interaktif.',
  },
  {
    number: 8,
    title: 'Mode Bahasa Pengumuman Dwibahasa (ID + EN)',
    detail: 'Siaran otomatis dua bahasa Indonesia disusul Bahasa Inggris.',
  },
  {
    number: 9,
    title: 'Pilihan Voice Perangkat Bahasa Indonesia',
    detail: 'Pilih langsung suara pembicara id-ID selain suara default perangkat.',
  },
  {
    number: 10,
    title: 'Kustomisasi Pengingat Pra-Bel (Advance Ping)',
    detail: 'Pilih 6 variasi nada pra-bel, unggah MP3, atau aktifkan pengumuman suara pra-bel.',
  },
  {
    number: 11,
    title: 'Tema Gelap Sabak Malam Modern & Obsidian Zamrud',
    detail: 'Dua tema mode gelap kontras tinggi untuk ruang operator.',
  },
  {
    number: 12,
    title: '4 Pilihan Font Modern Eksklusif',
    detail: 'Plus Jakarta & DM Sans, Outfit & Public Sans, Manrope Presisi, Bricolage Dinamis.',
  },
  {
    number: 13,
    title: 'Edit Identitas & Logo Sekolah Mandiri',
    detail: 'Ubah nama sekolah, subjudul, dan unggah logo resmi sekolah Anda.',
  },
];

export const PRO_TRIAL_DAYS = 7;

/**
 * Adds exactly 7 days (1 week) to a trial claim ISO timestamp.
 */
export function computeProTrialExpiryIso(claimedAtIso: string): string {
  const startMs = Date.parse(claimedAtIso);
  if (Number.isNaN(startMs)) {
    throw new Error('Invalid trial claim timestamp');
  }
  return new Date(startMs + PRO_TRIAL_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

export function isAccountEligibleForProTrial(
  account:
    | Pick<
        SchoolAccount,
        | 'status'
        | 'proStatus'
        | 'proTrialStatus'
        | 'proActivatedAt'
        | 'proExpiresAt'
      >
    | null
    | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!account) return false;
  if (account.status !== 'approved') return false;
  if (account.proTrialStatus !== 'eligible') return false;
  if (account.proActivatedAt || account.proExpiresAt) return false;
  return resolveAccountProStatus(account, nowMs) === 'none';
}

export function markAccountApprovedWithTrial(
  account: SchoolAccount,
  approvedAtIso: string
): SchoolAccount {
  const canGrantTrial =
    !account.proTrialStatus &&
    (!account.proStatus || account.proStatus === 'none') &&
    !account.proActivatedAt &&
    !account.proExpiresAt;

  return {
    ...account,
    status: 'approved',
    updatedAt: approvedAtIso,
    approvedAt: approvedAtIso,
    proTrialStatus: canGrantTrial ? 'eligible' : account.proTrialStatus,
  };
}

export function applyProTrialClaim(
  account: SchoolAccount,
  claimedAtIso: string
): SchoolAccount {
  const expiresAtIso = computeProTrialExpiryIso(claimedAtIso);
  return {
    ...account,
    proStatus: 'active',
    proActivatedAt: claimedAtIso,
    proExpiresAt: expiresAtIso,
    proTrialStatus: 'claimed',
    proTrialClaimedAt: claimedAtIso,
    proIsTrial: true,
    updatedAt: claimedAtIso,
  };
}

/**
 * Adds exactly 1 calendar month to an ISO timestamp, clamping overflow days
 * (e.g. Jan 31 -> Feb 28 / Feb 29 on leap years).
 */
export function computeProExpiryIso(activatedAtIso: string): string {
  const start = new Date(activatedAtIso);
  if (Number.isNaN(start.getTime())) {
    throw new Error('Invalid activation timestamp');
  }
  const year = start.getUTCFullYear();
  const month = start.getUTCMonth();
  const day = start.getUTCDate();

  const targetMonthIndex = month + 1;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const targetMonth = targetMonthIndex % 12;

  // Last day of the target month in UTC
  const daysInTargetMonth = new Date(
    Date.UTC(targetYear, targetMonth + 1, 0)
  ).getUTCDate();
  const clampedDay = Math.min(day, daysInTargetMonth);

  const expiry = new Date(
    Date.UTC(
      targetYear,
      targetMonth,
      clampedDay,
      start.getUTCHours(),
      start.getUTCMinutes(),
      start.getUTCSeconds(),
      start.getUTCMilliseconds()
    )
  );
  return expiry.toISOString();
}

export function resolveAccountProStatus(
  account: Pick<
    SchoolAccount,
    'proStatus' | 'proActivatedAt' | 'proExpiresAt' | 'proRequestedAt' | 'proPaymentProofDataUrl'
  > | null | undefined,
  nowMs: number = Date.now()
): ProSubscriptionStatus {
  if (!account) return 'none';

  const expiresMs = account.proExpiresAt
    ? Date.parse(account.proExpiresAt)
    : Number.NaN;

  if (account.proStatus === 'active') {
    if (!Number.isNaN(expiresMs)) {
      return nowMs < expiresMs ? 'active' : 'expired';
    }
    return 'none';
  }

  if (account.proStatus === 'pending') {
    return 'pending';
  }

  if (account.proStatus === 'expired') {
    return 'expired';
  }

  // Fallback check if expiry timestamp existed without status
  if (!Number.isNaN(expiresMs) && nowMs >= expiresMs) {
    return 'expired';
  }

  return 'none';
}

export function isAccountProActive(
  account: Pick<
    SchoolAccount,
    'proStatus' | 'proActivatedAt' | 'proExpiresAt' | 'proRequestedAt' | 'proPaymentProofDataUrl'
  > | null | undefined,
  nowMs: number = Date.now()
): boolean {
  return resolveAccountProStatus(account, nowMs) === 'active';
}

export function getRemainingProDays(
  proExpiresAt: string | undefined,
  nowMs: number = Date.now()
): number {
  if (!proExpiresAt) return 0;
  const expMs = Date.parse(proExpiresAt);
  if (Number.isNaN(expMs) || expMs <= nowMs) return 0;
  return Math.ceil((expMs - nowMs) / (1000 * 60 * 60 * 24));
}

export function validatePaymentProofFile(file: {
  name: string;
  type: string;
  size: number;
}):
  | { ok: true; mime: AllowedProofMime }
  | { ok: false; error: string } {
  if (file.size <= 0) {
    return {
      ok: false,
      error: 'File bukti pembayaran kosong. Pilih file gambar atau PDF yang valid.',
    };
  }

  if (file.size > PRO_MAX_PROOF_BYTES) {
    const kb = Math.ceil(file.size / 1024);
    return {
      ok: false,
      error: `Ukuran file terlalu besar (${kb} KB). Maksimal ukuran file adalah 300 KB.`,
    };
  }

  const rawMime = (file.type || '').toLowerCase().trim();
  const ext = (file.name.split('.').pop() || '').toLowerCase();

  let detectedMime: AllowedProofMime | null = null;
  if (rawMime === 'image/jpeg' || rawMime === 'image/jpg') {
    detectedMime = 'image/jpeg';
  } else if (rawMime === 'image/png') {
    detectedMime = 'image/png';
  } else if (rawMime === 'application/pdf') {
    detectedMime = 'application/pdf';
  } else if (!rawMime) {
    if (ext === 'jpg' || ext === 'jpeg') detectedMime = 'image/jpeg';
    else if (ext === 'png') detectedMime = 'image/png';
    else if (ext === 'pdf') detectedMime = 'application/pdf';
  }

  if (!detectedMime) {
    return {
      ok: false,
      error: 'Format file tidak didukung. Gunakan file JPEG, PNG, atau PDF (maks. 300 KB).',
    };
  }

  return { ok: true, mime: detectedMime };
}

// Individual lock helpers for all 13 Pro-gated features
export function isQuickTriggerLocked(id: string, isProActive: boolean): boolean {
  return !isProActive && PRO_LOCKED_QUICK_TRIGGERS.has(id);
}

export function isScheduleProfileLocked(
  profileId: ScheduleProfileId,
  isProActive: boolean
): boolean {
  return !isProActive && PRO_LOCKED_PROFILES.has(profileId);
}

export function isLiveStudioLocked(isProActive: boolean): boolean {
  return !isProActive;
}

export function isVoiceCharacterLocked(
  presetId: VoiceCharacterPresetId,
  isProActive: boolean
): boolean {
  return !isProActive && PRO_LOCKED_VOICE_CHARACTERS.has(presetId);
}

export function isSpeechEnergyLocked(
  energy: SpeechEnergyLevel,
  isProActive: boolean
): boolean {
  return !isProActive && PRO_LOCKED_SPEECH_ENERGIES.has(energy);
}

export function isOpeningMp3Locked(isProActive: boolean): boolean {
  return !isProActive;
}

export function isCustomChimeEditorLocked(isProActive: boolean): boolean {
  return !isProActive;
}

export function isBilingualLanguageLocked(
  mode: AudioSettings['languageMode'],
  isProActive: boolean
): boolean {
  return !isProActive && mode === 'bilingual';
}

export function isIdVoiceSelectionLocked(isProActive: boolean): boolean {
  return !isProActive;
}

export function isAdvancePingCustomLocked(isProActive: boolean): boolean {
  return !isProActive;
}

export function isThemeLocked(themeId: AppThemeId, isProActive: boolean): boolean {
  return !isProActive && PRO_LOCKED_THEMES.has(themeId);
}

export function isFontLocked(fontId: AppFontId, isProActive: boolean): boolean {
  return !isProActive && PRO_LOCKED_FONTS.has(fontId);
}

export function isSchoolIdentityLocked(
  isMasterAdmin: boolean,
  isProActive: boolean
): boolean {
  return !isMasterAdmin && !isProActive;
}

/**
 * Resolves runtime-effective ScheduleProfileId for Reguler vs Pro accounts
 * without discarding stored user preference.
 */
export function resolveEffectiveProfile(
  profileId: ScheduleProfileId,
  isProActive: boolean
): ScheduleProfileId {
  if (isScheduleProfileLocked(profileId, isProActive)) {
    return 'reguler';
  }
  return profileId;
}

/**
 * Resolves runtime-effective AppearanceSettings for Reguler vs Pro accounts.
 * Enforces unlocked light themes and default Klasik Akademik (Serif) font.
 */
export function resolveEffectiveAppearance(
  settings: AppearanceSettings,
  isProActive: boolean
): AppearanceSettings {
  if (isProActive) return settings;
  return {
    ...settings,
    themeId: isThemeLocked(settings.themeId, false)
      ? 'nusantara_blue'
      : settings.themeId,
    fontId: isFontLocked(settings.fontId, false)
      ? 'playfair_lora'
      : settings.fontId,
  };
}

/**
 * Resolves runtime-effective AudioSettings for Reguler vs Pro accounts.
 * Forces Natural Netral character, Standar Datar energy, non-custom chimes,
 * non-bilingual language mode, default id-ID device voice, and default pre-bell ping.
 */
export function resolveEffectiveAudioSettings(
  settings: AudioSettings,
  isProActive: boolean
): AudioSettings {
  const normalizedAlertTones = normalizeAlertSoundPreferences(settings.alertTones);
  if (isProActive) {
    return {
      ...settings,
      alertTones: normalizedAlertTones,
    };
  }

  const nextOpeningChime =
    settings.openingChime === 'custom' || settings.openingChime === 'custom_notes'
      ? 'westminster'
      : settings.openingChime;

  const nextClosingChime =
    settings.closingChime === 'custom' || settings.closingChime === 'custom_notes'
      ? 'chime_desc'
      : settings.closingChime;

  return {
    ...settings,
    openingChime: nextOpeningChime,
    closingChime: nextClosingChime,
    voiceCharacter: 'natural_netral',
    speechRate: 0.96,
    speechPitch: 1.0,
    speechEnergy: 'normal',
    languageMode:
      settings.languageMode === 'bilingual' ? 'id_only' : settings.languageMode,
    preferredVoiceIdUri: '',
    preBellChime: 'pre_bell_ping',
    preBellSpeakEnabled: false,
    alertTones: normalizedAlertTones,
  };
}

/**
 * Enforces automatic fallback to the registered school name, default subtitle,
 * and default Bell/Lonceng emblem logo whenever Mode Reguler or expired Pro is active.
 */
export function resolveEffectiveIdentity(
  identity: SchoolIdentity,
  isMasterAdmin: boolean,
  isProActive: boolean,
  registeredSchoolName?: string
): SchoolIdentity {
  if (isMasterAdmin || isProActive) {
    return {
      ...identity,
      logoDataUrl: identity.logoDataUrl || DEFAULT_BELL_LOGO_URL,
    };
  }
  return {
    name: registeredSchoolName?.trim() || identity.name,
    subtitle: 'Sistem Audio Sekolah Otomatis',
    logoDataUrl: DEFAULT_BELL_LOGO_URL,
  };
}
