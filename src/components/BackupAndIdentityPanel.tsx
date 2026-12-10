import { useEffect, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Crown,
  Download,
  Lock,
  Music,
  Phone,
  Play,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AlertToneChannel,
  AlertToneItemConfig,
  AppearanceSettings,
  AudioSettings,
  AuthSession,
  BackupPayload,
  ChimePresetId,
  CustomAnnouncementPreset,
  ProfileSchedulesMap,
  ScheduleProfileId,
  SchoolAccount,
  SchoolIdentity,
  SyncConfig,
  SyncStatusInfo,
  WeeklySchedule,
} from '../types/bell';
import { audioEngine } from '../utils/audioEngine';
import { compressAudioFileToDataUrl } from '../utils/audioMedia';
import { CHIME_PRESET_LABELS } from '../utils/categoryMeta';
import {
  DEFAULT_BELL_LOGO_URL,
  isSchoolIdentityLocked,
} from '../utils/proTierLogic';
import {
  buildDeveloperWhatsAppUrl,
  normalizeWhatsappNumberToE164,
} from '../utils/authLogic';
import { parseBackupPayload } from '../utils/scheduleLogic';
import type { FirestoreLiveQuotaReport } from '../utils/firestoreQuotaGuard';
import type { GlobalOpeningSoundConfig } from '../utils/storage';
import {
  DatabaseSyncPanel,
  type CloudSqlStatusState,
} from './DatabaseSyncPanel';
import { GoogleSheetsSyncCard } from './GoogleSheetsSyncCard';
import { PWAInstallButton } from './PWAInstallButton';
import { AlertTonesSettingsCard } from './AlertTonesSettingsCard';

export type BackupSubView =
  | 'cloud_sync'
  | 'google_sheets'
  | 'identitas'
  | 'json_backup'
  | 'reset';

interface BackupAndIdentityPanelProps {
  activeSubMenu: BackupSubView;
  session: AuthSession;
  isProActive: boolean;
  identity: SchoolIdentity;
  audioSettings: AudioSettings;
  activeProfile: ScheduleProfileId;
  schedules: WeeklySchedule;
  profileSchedules: ProfileSchedulesMap;
  customPresets: CustomAnnouncementPreset[];
  appearanceSettings: AppearanceSettings;
  schoolAccounts: SchoolAccount[];
  syncConfig: SyncConfig;
  syncStatus: SyncStatusInfo;
  isOnline: boolean;
  quotaReport: FirestoreLiveQuotaReport;
  probingQuota?: boolean;
  cloudSqlStatus?: CloudSqlStatusState;
  lastSqlSyncAt?: string | null;
  cloudSqlError?: string | null;
  onUpdateIdentity: (next: SchoolIdentity) => void;
  onUpdateAudioSettings?: (next: AudioSettings) => void;
  onPreviewAlertTone?: (
    channel: AlertToneChannel,
    item: AlertToneItemConfig
  ) => void;
  openingSound?: GlobalOpeningSoundConfig;
  onUpdateOpeningSound?: (next: GlobalOpeningSoundConfig) => void;
  developerWhatsappNumber?: string;
  onUpdateDeveloperWhatsapp?: (phone: string) => Promise<void> | void;
  onImportBackup: (payload: BackupPayload) => void;
  onApplyImportedSchedules: (
    imported: Partial<ProfileSchedulesMap>,
    sourceLabel: string
  ) => void;
  onResetDefaults: () => void;
  onUpdateSyncConfig: (next: SyncConfig) => void;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onPullFromAppsScript: () => void;
  onRefreshCloudSql?: () => void;
  onRetryFirestoreQuota?: () => void;
  onProbeFirestoreQuota?: () => void;
  onLockedFeature: (featureName: string) => void;
}

const OPENING_CHIME_OPTIONS: ChimePresetId[] = [
  'westminster',
  'big_ben_full',
  'carillon_royal',
  'japanese_school',
  'chime_asc',
  'chime_double',
  'chime_soft_triad',
  'marimba_warm',
  'crystal_arpeggio',
  'gong_nusantara',
  'fanfare_ceremony',
  'digital_beeps',
  'custom',
];

export function BackupAndIdentityPanel({
  activeSubMenu,
  session,
  isProActive,
  identity,
  audioSettings,
  activeProfile,
  schedules,
  profileSchedules,
  customPresets,
  appearanceSettings,
  schoolAccounts,
  syncConfig,
  syncStatus,
  isOnline,
  quotaReport,
  probingQuota = false,
  cloudSqlStatus = 'checking',
  lastSqlSyncAt = null,
  cloudSqlError = null,
  onUpdateIdentity,
  onUpdateAudioSettings,
  onPreviewAlertTone,
  openingSound,
  onUpdateOpeningSound,
  developerWhatsappNumber = '',
  onUpdateDeveloperWhatsapp,
  onImportBackup,
  onApplyImportedSchedules,
  onResetDefaults,
  onUpdateSyncConfig,
  onSignInGoogle,
  onSignOutGoogle,
  onPullFromAppsScript,
  onRefreshCloudSql,
  onRetryFirestoreQuota,
  onProbeFirestoreQuota,
  onLockedFeature,
}: BackupAndIdentityPanelProps) {
  const isMasterAdmin = session.role === 'master_admin';
  const identityLocked = isSchoolIdentityLocked(isMasterAdmin, isProActive);
  const effectiveSubMenu: BackupSubView =
    !isMasterAdmin && activeSubMenu === 'cloud_sync'
      ? 'google_sheets'
      : activeSubMenu;

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [processingAudio, setProcessingAudio] = useState(false);
  const [draftWhatsapp, setDraftWhatsapp] = useState(developerWhatsappNumber);
  const [savingWhatsapp, setSavingWhatsapp] = useState(false);

  useEffect(() => {
    setDraftWhatsapp(developerWhatsappNumber);
  }, [developerWhatsappNumber]);

  const compressImageToDataUrl = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      reader.onload = () => {
        const raw = typeof reader.result === 'string' ? reader.result : '';
        if (!raw) {
          reject(new Error('File gambar kosong.'));
          return;
        }
        // Small SVG/images under 90KB can be stored directly
        if (raw.length <= 90_000 && !raw.startsWith('data:image/bmp')) {
          resolve(raw);
          return;
        }
        const img = new Image();
        img.onload = () => {
          const maxDim = 256;
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(1, Math.round((img.width || maxDim) * scale));
          const h = Math.max(1, Math.round((img.height || maxDim) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(raw);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          let out = canvas.toDataURL('image/png');
          if (out.length > 140_000) {
            out = canvas.toDataURL('image/webp', 0.84);
          }
          if (out.length > 140_000) {
            out = canvas.toDataURL('image/jpeg', 0.8);
          }
          resolve(out);
        };
        img.onerror = () => resolve(raw);
        img.src = raw;
      };
      reader.readAsDataURL(file);
    });
  };

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    setFeedback(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 3 * 1024 * 1024) {
      setFeedback({
        type: 'error',
        message: 'Ukuran logo maksimal 3 MB.',
      });
      return;
    }

    try {
      const compressed = await compressImageToDataUrl(file);
      onUpdateIdentity({
        ...identity,
        logoDataUrl: compressed,
      });
      setFeedback({
        type: 'success',
        message: isMasterAdmin
          ? 'Logo aplikasi berhasil diperbarui dan otomatis diterapkan pada halaman Login & pembuka.'
          : 'Logo sekolah berhasil diperbarui.',
      });
    } catch {
      setFeedback({
        type: 'error',
        message: 'Gagal memproses file logo yang dipilih.',
      });
    }
  };

  const handleOpeningSoundUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    setFeedback(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUpdateOpeningSound) return;

    setProcessingAudio(true);
    try {
      const processed = await compressAudioFileToDataUrl(file);
      onUpdateOpeningSound({
        preset: 'custom',
        dataUrl: processed.dataUrl,
        name: processed.name,
      });
      setFeedback({
        type: 'success',
        message: processed.wasCompressed
          ? `Sound opening "${processed.name}" berhasil dioptimalkan & disimpan ke semua perangkat.`
          : `Sound opening "${processed.name}" berhasil diunggah dan disinkronkan.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal memproses file audio opening.',
      });
    } finally {
      setProcessingAudio(false);
    }
  };

  const handlePreviewGlobalOpening = async () => {
    const activePreset = openingSound?.preset ?? 'westminster';
    const customUrl = openingSound?.dataUrl ?? null;
    await audioEngine.unlock();
    await audioEngine.playChimePreview(
      activePreset,
      customUrl,
      audioSettings.bellVolume
    );
  };

  const handleExportJson = () => {
    const payload: BackupPayload = isMasterAdmin
      ? {
          version: 3,
          exportedAt: new Date().toISOString(),
          backupScope: 'master_admin',
          schoolIdentity: identity,
          audioSettings,
          activeProfile,
          schedules,
          profileSchedules,
          customPresets,
          appearanceSettings,
          schoolAccounts,
        }
      : {
          version: 3,
          exportedAt: new Date().toISOString(),
          backupScope: 'school_admin',
          schoolId: session.schoolId,
          schoolUsername: session.username,
          schoolIdentity: identity,
          audioSettings,
          activeProfile,
          schedules,
          profileSchedules,
          customPresets,
          appearanceSettings,
        };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateSlug = new Date().toISOString().slice(0, 10);
    const fileSlug = isMasterAdmin
      ? 'master-admin'
      : session.username.replace(/[^a-z0-9_-]/gi, '');
    link.href = url;
    link.download = `bel-sekolah-${fileSlug}-${dateSlug}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    setFeedback({
      type: 'success',
      message: isMasterAdmin
        ? 'Cadangan JSON Master Admin (termasuk registri sekolah & konfigurasi global) berhasil diunduh.'
        : `Cadangan JSON khusus sekolah "${identity.name}" berhasil diunduh.`,
    });
  };

  const handleImportJson = (e: ChangeEvent<HTMLInputElement>) => {
    setFeedback(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const result = parseBackupPayload(content);
      if (!result.ok) {
        setFeedback({ type: 'error', message: result.error });
        return;
      }
      if (
        !isMasterAdmin &&
        result.payload.backupScope === 'master_admin'
      ) {
        setFeedback({
          type: 'error',
          message:
            'File ini adalah cadangan Master Admin dan tidak dapat diimpor ke akun sekolah.',
        });
        return;
      }
      onImportBackup(result.payload);
      setFeedback({
        type: 'success',
        message: 'Data jadwal dan pengaturan berhasil dipulihkan dari file JSON.',
      });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm flex items-center gap-2.5 ${
            feedback.type === 'success'
              ? 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
              : 'border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {isMasterAdmin && effectiveSubMenu === 'cloud_sync' && (
        <DatabaseSyncPanel
          syncConfig={syncConfig}
          syncStatus={syncStatus}
          isOnline={isOnline}
          quotaReport={quotaReport}
          probingQuota={probingQuota}
          cloudSqlStatus={cloudSqlStatus}
          lastSqlSyncAt={lastSqlSyncAt}
          cloudSqlError={cloudSqlError}
          schoolName={identity.name}
          profileSchedules={profileSchedules}
          onUpdateSyncConfig={onUpdateSyncConfig}
          onSignInGoogle={onSignInGoogle}
          onSignOutGoogle={onSignOutGoogle}
          onPullFromAppsScript={onPullFromAppsScript}
          onApplyImportedSchedules={onApplyImportedSchedules}
          onRefreshCloudSql={onRefreshCloudSql}
          onRetryFirestoreQuota={onRetryFirestoreQuota}
          onProbeFirestoreQuota={onProbeFirestoreQuota}
        />
      )}

      {effectiveSubMenu === 'google_sheets' && (
        <GoogleSheetsSyncCard
          schoolName={identity.name}
          profileSchedules={profileSchedules}
          initialSpreadsheetUrl={syncConfig.spreadsheetUrl}
          onSpreadsheetSelected={(url) =>
            onUpdateSyncConfig({
              ...syncConfig,
              spreadsheetUrl: url,
            })
          }
          onApplyImportedSchedules={onApplyImportedSchedules}
        />
      )}

      {effectiveSubMenu === 'identitas' && (
        <section
          aria-label="Identitas Sekolah"
          data-testid="school-identity-section"
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-2.5">
              {identityLocked ? (
                <Lock className="h-5 w-5 text-amber-600 dark:text-amber-400" aria-label="Terkunci Mode Pro" />
              ) : (
                <Building2 className="h-5 w-5 text-blue-700 dark:text-sky-400" aria-hidden="true" />
              )}
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {isMasterAdmin
                    ? 'Identitas & Logo Utama Aplikasi'
                    : 'Identitas & Logo Sekolah'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isMasterAdmin
                    ? 'Logo yang Anda unggah di sini otomatis menggantikan ikon bel di halaman Login dan Layar Pembuka pada semua perangkat.'
                    : identityLocked
                    ? 'Pengubahan nama sekolah dan unggah logo sekolah tersedia pada akun Mode Pro.'
                    : 'Ubah nama sekolah, subjudul, dan unggah logo sekolah yang tampil di dashboard.'}
                </p>
              </div>
            </div>
            <PWAInstallButton />
          </div>

          {identityLocked && (
            <div
              data-testid="identity-pro-locked-banner"
              className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
                <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Identitas & Logo Sekolah terkunci di Mode Reguler. Aktifkan Mode Pro untuk mengubah nama, subjudul, dan mengunggah logo sekolah.
                </span>
              </div>
              <button
                type="button"
                onClick={() => onLockedFeature('Identitas & Logo Sekolah')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                Aktifkan Mode Pro
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label
                htmlFor="school-name-input"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                {isMasterAdmin ? 'Nama Utama Aplikasi / Instansi' : 'Nama Sekolah'}
              </label>
              <input
                id="school-name-input"
                type="text"
                readOnly={identityLocked}
                value={identity.name}
                onClick={() => {
                  if (identityLocked) {
                    onLockedFeature('Identitas & Logo Sekolah');
                  }
                }}
                onChange={(e) => {
                  if (identityLocked) return;
                  onUpdateIdentity({
                    ...identity,
                    name: e.target.value,
                  });
                }}
                placeholder="Contoh: SMA Negeri 1 Nusantara"
                className={`w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none ${
                  identityLocked ? 'opacity-65 cursor-not-allowed' : ''
                }`}
              />
            </div>

            <div>
              <label
                htmlFor="school-subtitle-input"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Keterangan / Kota Sekolah
              </label>
              <input
                id="school-subtitle-input"
                type="text"
                readOnly={identityLocked}
                value={identity.subtitle}
                onClick={() => {
                  if (identityLocked) {
                    onLockedFeature('Identitas & Logo Sekolah');
                  }
                }}
                onChange={(e) => {
                  if (identityLocked) return;
                  onUpdateIdentity({
                    ...identity,
                    subtitle: e.target.value,
                  });
                }}
                placeholder="Contoh: Sistem Audio Sekolah Otomatis"
                className={`w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none ${
                  identityLocked ? 'opacity-65 cursor-not-allowed' : ''
                }`}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="h-14 w-14 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center overflow-hidden shrink-0">
              <img
                src={identity.logoDataUrl || DEFAULT_BELL_LOGO_URL}
                alt={`Logo ${identity.name}`}
                data-testid="identity-school-logo"
                referrerPolicy="no-referrer"
                className="h-full w-full object-contain p-1"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {identityLocked ? (
                <button
                  type="button"
                  data-testid="locked-upload-logo-btn"
                  onClick={() => onLockedFeature('Identitas & Logo Sekolah')}
                  className="inline-flex items-center gap-2 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300 cursor-pointer"
                >
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  Unggah Logo Sekolah (Mode Pro)
                </button>
              ) : (
                <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  {isMasterAdmin ? 'Unggah Logo Aplikasi' : 'Unggah Logo Sekolah'}
                  <input
                    data-testid="upload-logo-input"
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="sr-only"
                  />
                </label>
              )}

              {identity.logoDataUrl &&
                identity.logoDataUrl !== DEFAULT_BELL_LOGO_URL &&
                !identityLocked && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateIdentity({
                      ...identity,
                      logoDataUrl: null,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-100 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Hapus Logo
                </button>
              )}
            </div>
          </div>

          {isMasterAdmin && onUpdateOpeningSound && (
            <div
              data-testid="master-opening-sound-section"
              className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Music className="h-5 w-5 text-blue-700 dark:text-sky-400" aria-hidden="true" />
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Sound Opening Aplikasi (Layar Pembuka)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Ubah suara opening saat aplikasi pertama dibuka atau unggah file MP3/WAV langsung dari perangkat Anda. Tersinkron ke semua perangkat.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="preview-opening-sound-btn"
                  onClick={() => void handlePreviewGlobalOpening()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-sky-800 bg-blue-50 dark:bg-sky-950/50 px-3.5 py-2 text-xs font-semibold text-blue-800 dark:text-sky-300 hover:bg-blue-100 dark:hover:bg-sky-900/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  Putar Pratinjau
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                <div>
                  <label
                    htmlFor="master-opening-sound-select"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Pilihan Nada / Sumber Sound Opening
                  </label>
                  <select
                    id="master-opening-sound-select"
                    data-testid="opening-sound-preset-select"
                    value={openingSound?.preset ?? 'westminster'}
                    onChange={(e) => {
                      const nextPreset = e.target.value as ChimePresetId;
                      onUpdateOpeningSound({
                        preset: nextPreset,
                        dataUrl:
                          nextPreset === 'custom'
                            ? openingSound?.dataUrl ?? null
                            : null,
                        name:
                          nextPreset === 'custom'
                            ? openingSound?.name ?? null
                            : null,
                      });
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                  >
                    {OPENING_CHIME_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {CHIME_PRESET_LABELS[opt]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="inline-flex items-center gap-2 rounded-lg bg-blue-700 dark:bg-sky-500 px-3.5 py-2 text-xs font-semibold text-white dark:text-slate-950 hover:bg-blue-800 dark:hover:bg-sky-400 transition-colors whitespace-nowrap cursor-pointer">
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    {processingAudio
                      ? 'Mengoptimalkan Audio...'
                      : 'Unggah Sound Opening (MP3/WAV)'}
                    <input
                      data-testid="upload-opening-sound-input"
                      type="file"
                      accept="audio/*"
                      disabled={processingAudio}
                      onChange={(e) => void handleOpeningSoundUpload(e)}
                      className="sr-only"
                    />
                  </label>

                  {(openingSound?.dataUrl || openingSound?.preset !== 'westminster') && (
                    <button
                      type="button"
                      data-testid="reset-opening-sound-btn"
                      onClick={() => {
                        onUpdateOpeningSound({
                          preset: 'westminster',
                          dataUrl: null,
                          name: null,
                        });
                        setFeedback({
                          type: 'success',
                          message:
                            'Sound opening dikembalikan ke bawaan awal (Westminster Chimes).',
                        });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Reset ke Default
                    </button>
                  )}
                </div>
              </div>

              {openingSound?.preset === 'custom' && openingSound.dataUrl ? (
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-2 text-xs text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2">
                  <span className="truncate font-medium">
                    Audio Kustom Aktif: {openingSound.name || 'File Audio Unggahan'}
                  </span>
                  <span className="font-mono text-[11px] shrink-0">
                    Tersinkron Cloud
                  </span>
                </div>
              ) : openingSound?.preset === 'custom' && !openingSound.dataUrl ? (
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  Silakan pilih file audio dari perangkat Anda untuk mengaktifkan sound opening kustom.
                </p>
              ) : null}
            </div>
          )}

          {isMasterAdmin && onUpdateAudioSettings && (
            <AlertTonesSettingsCard
              value={audioSettings.alertTones}
              isMasterAdmin={true}
              variant="embedded"
              onChange={(nextAlertTones) =>
                onUpdateAudioSettings({
                  ...audioSettings,
                  alertTones: nextAlertTones,
                })
              }
              onPreviewTone={(channel, item) => {
                if (onPreviewAlertTone) {
                  onPreviewAlertTone(channel, item);
                } else {
                  void audioEngine.playAlertTone(channel, item, {
                    isPreview: true,
                  });
                }
              }}
            />
          )}

          {isMasterAdmin && onUpdateDeveloperWhatsapp && (
            <div
              data-testid="master-developer-whatsapp-section"
              className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3.5"
            >
              <div className="flex items-start gap-2.5">
                <Phone className="h-5 w-5 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Nomor WhatsApp Bantuan Darurat Developer
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Ditampilkan pada tautan &ldquo;Butuh bantuan, Klik di sini!&rdquo; di bawah tombol daftar pada halaman Login untuk sekolah yang membutuhkan bantuan darurat.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="flex-1">
                  <label
                    htmlFor="master-developer-whatsapp-input"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Nomor WhatsApp (Contoh: 081234567890 atau +6281234567890)
                  </label>
                  <input
                    id="master-developer-whatsapp-input"
                    data-testid="master-developer-whatsapp-input"
                    type="tel"
                    maxLength={32}
                    value={draftWhatsapp}
                    onChange={(e) => setDraftWhatsapp(e.target.value)}
                    placeholder="081234567890"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  data-testid="save-developer-whatsapp-btn"
                  disabled={savingWhatsapp}
                  onClick={async () => {
                    setFeedback(null);
                    const trimmed = draftWhatsapp.trim();
                    if (trimmed && !normalizeWhatsappNumberToE164(trimmed)) {
                      setFeedback({
                        type: 'error',
                        message:
                          'Nomor WhatsApp tidak valid. Masukkan minimal 9 digit angka (contoh: 081234567890).',
                      });
                      return;
                    }
                    setSavingWhatsapp(true);
                    try {
                      await onUpdateDeveloperWhatsapp(trimmed);
                      setFeedback({
                        type: 'success',
                        message: trimmed
                          ? 'Nomor WhatsApp bantuan Developer berhasil disimpan dan aktif di halaman Login.'
                          : 'Nomor WhatsApp bantuan Developer dikosongkan.',
                      });
                    } finally {
                      setSavingWhatsapp(false);
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  {savingWhatsapp ? 'Menyimpan...' : 'Simpan Nomor WhatsApp'}
                </button>
              </div>

              {buildDeveloperWhatsAppUrl(draftWhatsapp) && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Pratinjau tautan:{' '}
                  <code className="font-mono text-emerald-700 dark:text-emerald-400">
                    https://wa.me/{normalizeWhatsappNumberToE164(draftWhatsapp)}
                  </code>
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {effectiveSubMenu === 'json_backup' && (
        <section
          aria-label="Cadangan dan Pemulihan Data JSON"
          data-testid="json-backup-section"
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-5"
        >
          <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {isMasterAdmin
                ? 'Cadangan JSON Master Admin (Terpisah)'
                : `Cadangan JSON Sekolah (${identity.name})`}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isMasterAdmin
                ? 'Mengekspor seluruh jadwal Master Admin, pengaturan audio, tema tampilan, dan daftar akun sekolah terdaftar dalam satu arsip JSON terpisah.'
                : `Hanya berisi data milik sekolah "${identity.name}" (identitas, profil jadwal Reguler/Ujian/Ramadhan, preset, dan pengaturan audio sekolah Anda).`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 dark:bg-sky-500 dark:text-slate-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 dark:hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Export Cadangan JSON
            </button>

            <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              <Upload className="h-4 w-4" aria-hidden="true" />
              Import File JSON
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleImportJson}
                className="sr-only"
              />
            </label>
          </div>
        </section>
      )}

      {effectiveSubMenu === 'reset' && (
        <section
          aria-label="Bilah Reset Data"
          data-testid="reset-section"
          className="rounded-xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/50 p-5 space-y-4"
        >
          <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Reset Jadwal & Pengaturan ke Bawaan Awal
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              {isMasterAdmin
                ? 'Mengembalikan profil jadwal, identitas default, dan pengaturan audio ruang kerja Master Admin ke standar awal (daftar akun sekolah tetap aman).'
                : `Mengembalikan jadwal pelajaran, preset pengumuman, dan pengaturan audio milik "${identity.name}" ke pengaturan awal.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {!confirmReset ? (
              <button
                type="button"
                data-testid="trigger-reset-btn"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-sm font-semibold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Reset ke Jadwal Bawaan
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-semibold text-red-700 dark:text-red-300">
                  Yakin reset seluruh jadwal & pengaturan saat ini?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onResetDefaults();
                    setConfirmReset(false);
                    setFeedback({
                      type: 'success',
                      message: 'Jadwal dan pengaturan dikembalikan ke bawaan awal.',
                    });
                  }}
                  className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                >
                  Ya, Reset Sekarang
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Batal
                </button>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
