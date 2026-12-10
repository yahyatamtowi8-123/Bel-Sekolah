export type DayKey = 'senin' | 'selasa' | 'rabu' | 'kamis' | 'jumat' | 'sabtu';

export type ScheduleProfileId = 'reguler' | 'ujian' | 'ramadhan' | 'libur';

export type SessionCategory =
  | 'masuk'
  | 'pergantian'
  | 'istirahat'
  | 'upacara'
  | 'pulang';

export type SessionBellTone = 'standar' | 'pergantian' | 'istirahat' | 'pulang';

export type ChimePresetId =
  | 'westminster'
  | 'big_ben_full'
  | 'carillon_royal'
  | 'japanese_school'
  | 'chime_asc'
  | 'chime_desc'
  | 'chime_double'
  | 'chime_soft_triad'
  | 'marimba_warm'
  | 'crystal_arpeggio'
  | 'gong_nusantara'
  | 'fanfare_ceremony'
  | 'digital_beeps'
  | 'emergency_pulse'
  | 'pre_bell_ping'
  | 'pre_bell_chime_3'
  | 'pre_bell_harp'
  | 'pre_bell_xylophone'
  | 'pre_bell_pulse_soft'
  | 'pre_bell_gong_soft'
  | 'custom'
  | 'custom_notes';

export type CustomNoteWaveform = 'sine' | 'triangle' | 'square' | 'sawtooth';

export interface CustomBellNote {
  id: string;
  noteName: string;
  freq: number;
  startOffsetSec: number;
  durationSec: number;
  waveform: CustomNoteWaveform;
  gainScale: number;
}

export type LanguageMode = 'bilingual' | 'id_only' | 'en_only';

export type VoiceGenderPreference = 'auto' | 'female' | 'male';

export type VoiceCharacterPresetId =
  | 'natural_netral'
  | 'energik_pagi'
  | 'tegas_berwibawa'
  | 'hangat_ramah'
  | 'berita_profesional'
  | 'upacara_khidmat'
  | 'kustom';

export type SpeechEnergyLevel = 'normal' | 'bertenaga' | 'ekspresif';

export type PlaybackStage =
  | 'idle'
  | 'opening_chime'
  | 'pause_after_opening'
  | 'speech_id'
  | 'pause_between_languages'
  | 'speech_en'
  | 'pause_before_closing'
  | 'closing_chime';

export type UserRole = 'master_admin' | 'school_admin';

export type SchoolApprovalStatus = 'pending' | 'approved' | 'rejected';

export type ProSubscriptionStatus = 'none' | 'pending' | 'active' | 'expired';

export type ProTrialStatus = 'eligible' | 'claimed' | 'consumed';

export type ProPaymentMethodId = 'bank_transfer' | 'ewallet' | 'qris' | string;

export interface ProPaymentMethodConfig {
  id: ProPaymentMethodId;
  title: string;
  provider: string;
  accountNumber: string;
  accountName: string;
  notes: string;
  enabled: boolean;
  qrisImageDataUrl?: string | null;
}

export interface ProBillingSettings {
  monthlyPrice: number;
  priceLabel: string;
  methods: ProPaymentMethodConfig[];
}

export type BellChimeScope = 'opening_and_closing' | 'opening_only';

export interface SchoolAccount {
  id: string;
  username: string;
  schoolName: string;
  npsn: string;
  email: string;
  phone: string;
  passwordHash: string;
  status: SchoolApprovalStatus;
  role: 'school_admin';
  ownerUid?: string;
  createdAt: string;
  updatedAt: string;
  approvedAt?: string;
  proStatus?: ProSubscriptionStatus;
  proActivatedAt?: string;
  proExpiresAt?: string;
  proRequestedAt?: string;
  proPaymentMethod?: string;
  proPaymentNote?: string;
  proPaymentProofDataUrl?: string | null;
  proPaymentProofName?: string | null;
  proPaymentProofMime?: string | null;
  proPaymentProofSizeBytes?: number;
  proTrialStatus?: ProTrialStatus;
  proTrialClaimedAt?: string;
  proIsTrial?: boolean;
  recoveryProofHash?: string;
}

export interface AuthSession {
  role: UserRole;
  userId: string;
  username: string;
  email: string;
  schoolId?: string;
  schoolName: string;
  loggedInAt: string;
}

export type AppThemeId =
  | 'nusantara_blue'
  | 'emerald_campus'
  | 'amber_heritage'
  | 'midnight_slate'
  | 'obsidian_emerald';

export type AppFontId =
  | 'jakarta_dm'
  | 'outfit_public'
  | 'manrope_dm'
  | 'bricolage_jakarta'
  | 'playfair_lora';

export type BackgroundAccentId =
  | 'mesh_aurora'
  | 'acoustic_waves'
  | 'geometric_grid'
  | 'clean_minimal';

export interface AppearanceSettings {
  themeId: AppThemeId;
  fontId: AppFontId;
  bgAccent: BackgroundAccentId;
  showAuthorCredit: boolean;
}

export interface ScheduleItem {
  id: string;
  time: string; // HH:MM (24h)
  name: string;
  category: SessionCategory;
  bellTone: SessionBellTone;
  textId: string;
  textEn: string;
  enabled: boolean;
}

export type WeeklySchedule = Record<DayKey, ScheduleItem[]>;

export type ProfileSchedulesMap = Record<
  Exclude<ScheduleProfileId, 'libur'>,
  WeeklySchedule
>;

export interface CustomAnnouncementPreset {
  id: string;
  title: string;
  textId: string;
  textEn: string;
  createdAt: string;
}

export type SchoolActivityAction =
  | 'login'
  | 'logout'
  | 'broadcast'
  | 'manual_bell'
  | 'live_paging'
  | 'schedule_edit'
  | 'audio_settings'
  | 'identity_update'
  | 'backup_json'
  | 'reset'
  | 'pro_payment'
  | 'pro_activation';

export interface SchoolActivityEntry {
  id: string;
  timestamp: string;
  timeLabel: string;
  schoolId: string;
  schoolName: string;
  username: string;
  actionType: SchoolActivityAction;
  description: string;
}

export interface SchoolAuthLookupRecord {
  id: string;
  schoolId: string;
  username: string;
  schoolName: string;
  passwordHash: string;
  status: SchoolApprovalStatus;
  role: 'school_admin';
  updatedAt: string;
  proStatus?: ProSubscriptionStatus;
  proActivatedAt?: string;
  proExpiresAt?: string;
  proTrialStatus?: ProTrialStatus;
  proTrialClaimedAt?: string;
  proIsTrial?: boolean;
  recoveryProofHash?: string;
}

export interface GlobalAppSettings {
  showAuthorCredit: boolean;
  masterLogoDataUrl: string | null;
  appsScriptUrl: string;
  spreadsheetUrl: string;
  openingSoundPreset?: ChimePresetId;
  openingSoundDataUrl?: string | null;
  openingSoundName?: string | null;
  proBillingSettings?: ProBillingSettings;
  developerWhatsappNumber?: string;
}

export type SupportChatCategory =
  | 'umum'
  | 'kendala'
  | 'akun'
  | 'pro'
  | 'masukan';

export interface SupportChatMessage {
  id: string;
  schoolId: string;
  schoolName: string;
  schoolUsername: string;
  senderRole: UserRole;
  senderName: string;
  category: SupportChatCategory;
  text: string;
  createdAt: string;
  readByMaster: boolean;
  readBySchool: boolean;
}

export interface SupportChatThreadSummary {
  schoolId: string;
  schoolName: string;
  schoolUsername: string;
  schoolStatus?: SchoolApprovalStatus;
  proStatus?: ProSubscriptionStatus;
  npsn?: string;
  email?: string;
  phone?: string;
  messages: SupportChatMessage[];
  lastMessage: SupportChatMessage | null;
  unreadForMaster: number;
  unreadForSchool: number;
  lastActivityAt: string;
}

export interface BroadcastLogEntry {
  id: string;
  timestamp: string; // ISO string
  timeLabel: string; // HH:MM:SS
  title: string;
  source: 'schedule' | 'preview' | 'manual' | 'paging' | 'pre_bell';
  languageMode: LanguageMode;
  status: 'Selesai' | 'Dihentikan';
  schoolId?: string;
  schoolName?: string;
  username?: string;
}

export interface AudioSettings {
  openingChime: ChimePresetId;
  closingChime: ChimePresetId;
  customOpeningAudioDataUrl: string | null;
  customOpeningAudioName: string | null;
  customClosingAudioDataUrl: string | null;
  customClosingAudioName: string | null;
  customOpeningNotes?: CustomBellNote[];
  customClosingNotes?: CustomBellNote[];
  customPreBellNotes?: CustomBellNote[];
  bellVolume: number; // 0 to 1
  bellSoundMuted?: boolean;
  voiceAnnouncementMuted?: boolean;
  bellChimeScope?: BellChimeScope;
  speechVolume: number; // 0 to 1
  speechRate: number; // 0.6 to 1.4
  speechPitch: number; // 0.7 to 1.35
  voiceGender: VoiceGenderPreference;
  voiceCharacter: VoiceCharacterPresetId;
  speechEnergy: SpeechEnergyLevel;
  preferredVoiceIdUri: string;
  preferredVoiceEnUri: string;
  languageMode: LanguageMode;
  gapAfterOpeningMs: number; // default 600
  gapBetweenLanguagesMs: number; // default 800
  gapBeforeClosingMs: number; // default 600
  preBellEnabled: boolean;
  preBellMinutesBefore: number;
  preBellChime?: ChimePresetId;
  preBellVolume?: number; // 0 to 1
  customPreBellAudioDataUrl?: string | null;
  customPreBellAudioName?: string | null;
  preBellSpeakEnabled?: boolean;
  preBellCustomTextId?: string;
  preBellCustomTextEn?: string;
  backgroundKeepaliveEnabled: boolean;
  alertTones?: AlertSoundPreferences;
}

export type AlertToneChannel = 'notification' | 'incoming_message';

export type AlertTonePresetId =
  | 'notif_chime'
  | 'notif_bell'
  | 'notif_sparkle'
  | 'msg_pop'
  | 'msg_marimba'
  | 'msg_ping'
  | 'custom';

export interface AlertToneItemConfig {
  enabled: boolean;
  preset: AlertTonePresetId;
  volume: number; // 0.05 to 1
  customDataUrl: string | null;
  customName: string | null;
}

export interface AlertSoundPreferences {
  notification: AlertToneItemConfig;
  incomingMessage: AlertToneItemConfig;
}

export interface SchoolIdentity {
  name: string;
  subtitle: string;
  logoDataUrl: string | null;
}

export interface QuickTriggerPreset {
  id: string;
  label: string;
  description: string;
  category: SessionCategory | 'darurat' | 'rapat';
  chimeOverride?: ChimePresetId;
  closingChimeOverride?: ChimePresetId;
  textId: string;
  textEn: string;
}

export interface PlaybackRequest {
  title: string;
  source: 'schedule' | 'preview' | 'manual' | 'paging' | 'pre_bell';
  textId: string;
  textEn: string;
  bellTone?: SessionBellTone;
  openingChimeOverride?: ChimePresetId;
  closingChimeOverride?: ChimePresetId;
  customOpeningDataUrlOverride?: string | null;
  customOpeningNotesOverride?: CustomBellNote[];
  bellVolumeOverride?: number;
  skipClosingChime?: boolean;
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  backupScope?: 'master_admin' | 'school_admin';
  schoolId?: string;
  schoolUsername?: string;
  schoolIdentity: SchoolIdentity;
  audioSettings: AudioSettings;
  activeProfile?: ScheduleProfileId;
  schedules: WeeklySchedule;
  profileSchedules?: ProfileSchedulesMap;
  customPresets?: CustomAnnouncementPreset[];
  appearanceSettings?: AppearanceSettings;
  schoolAccounts?: SchoolAccount[];
}

export interface SessionStatusSummary {
  dayKey: DayKey | null;
  activeSession: ScheduleItem | null;
  nextSession: ScheduleItem | null;
  secondsToNext: number | null;
  isWeekendSunday: boolean;
}

export interface PlaybackStep {
  stage: Exclude<PlaybackStage, 'idle'>;
  durationMs?: number;
  text?: string;
  lang?: 'id-ID' | 'en-US';
  chimePreset?: ChimePresetId;
  customDataUrl?: string | null;
  customNotes?: CustomBellNote[];
  volumeOverride?: number;
}

export interface SyncConfig {
  appsScriptUrl: string;
  spreadsheetUrl: string;
  autoSyncEnabled: boolean;
}

export type CloudSyncState =
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'offline_queued'
  | 'needs_auth'
  | 'error';

export interface SyncStatusInfo {
  firestoreState: CloudSyncState;
  firestoreUserEmail: string | null;
  firestoreLastSyncedAt: string | null;
  firestoreError: string | null;
  appsScriptState: CloudSyncState;
  appsScriptLastSyncedAt: string | null;
  appsScriptError: string | null;
  pendingQueueCount: number;
}
