import { useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Download,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AppearanceSettings,
  AudioSettings,
  AuthSession,
  BackupPayload,
  CustomAnnouncementPreset,
  ProfileSchedulesMap,
  ScheduleProfileId,
  SchoolAccount,
  SchoolIdentity,
  SyncConfig,
  SyncStatusInfo,
  WeeklySchedule,
} from '../types/bell';
import { parseBackupPayload } from '../utils/scheduleLogic';
import { DatabaseSyncPanel } from './DatabaseSyncPanel';
import { PWAInstallButton } from './PWAInstallButton';

export type BackupSubView = 'cloud_sync' | 'identitas' | 'json_backup' | 'reset';

interface BackupAndIdentityPanelProps {
  activeSubMenu: BackupSubView;
  session: AuthSession;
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
  onUpdateIdentity: (next: SchoolIdentity) => void;
  onImportBackup: (payload: BackupPayload) => void;
  onResetDefaults: () => void;
  onUpdateSyncConfig: (next: SyncConfig) => void;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onPullFromAppsScript: () => void;
}

export function BackupAndIdentityPanel({
  activeSubMenu,
  session,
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
  onUpdateIdentity,
  onImportBackup,
  onResetDefaults,
  onUpdateSyncConfig,
  onSignInGoogle,
  onSignOutGoogle,
  onPullFromAppsScript,
}: BackupAndIdentityPanelProps) {
  const isMasterAdmin = session.role === 'master_admin';
  const effectiveSubMenu: BackupSubView =
    !isMasterAdmin && activeSubMenu === 'cloud_sync'
      ? 'identitas'
      : activeSubMenu;

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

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
          onUpdateSyncConfig={onUpdateSyncConfig}
          onSignInGoogle={onSignInGoogle}
          onSignOutGoogle={onSignOutGoogle}
          onPullFromAppsScript={onPullFromAppsScript}
        />
      )}

      {effectiveSubMenu === 'identitas' && (
        <section
          aria-label="Identitas Sekolah"
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-2.5">
              <Building2 className="h-5 w-5 text-blue-700 dark:text-sky-400" aria-hidden="true" />
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {isMasterAdmin
                    ? 'Identitas & Logo Utama Aplikasi'
                    : 'Identitas & Logo Sekolah'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isMasterAdmin
                    ? 'Logo yang Anda unggah di sini otomatis menggantikan ikon bel di halaman Login dan Layar Pembuka pada semua perangkat.'
                    : 'Ubah nama sekolah, subjudul, dan unggah logo sekolah yang tampil di dashboard.'}
                </p>
              </div>
            </div>
            <PWAInstallButton />
          </div>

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
                value={identity.name}
                onChange={(e) =>
                  onUpdateIdentity({
                    ...identity,
                    name: e.target.value,
                  })
                }
                placeholder="Contoh: SMA Negeri 1 Nusantara"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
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
                value={identity.subtitle}
                onChange={(e) =>
                  onUpdateIdentity({
                    ...identity,
                    subtitle: e.target.value,
                  })
                }
                placeholder="Contoh: Sistem Audio Sekolah Otomatis"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="h-14 w-14 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center overflow-hidden shrink-0">
              {identity.logoDataUrl ? (
                <img
                  src={identity.logoDataUrl}
                  alt={`Logo ${identity.name}`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain p-1"
                />
              ) : (
                <Building2 className="h-7 w-7 text-blue-700 dark:text-sky-400" aria-hidden="true" />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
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

              {identity.logoDataUrl && (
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
