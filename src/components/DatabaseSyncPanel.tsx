import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Cloud,
  Code2,
  Copy,
  Database,
  ExternalLink,
  FileSpreadsheet,
  LogIn,
  LogOut,
  RefreshCw,
  AlertCircle,
  WifiOff,
} from 'lucide-react';
import type {
  CloudSyncState,
  SyncConfig,
  SyncStatusInfo,
} from '../types/bell';
import {
  generateSchoolBellAppsScriptCode,
  isValidAppsScriptUrl,
} from '../utils/appsScriptSync';

interface DatabaseSyncPanelProps {
  syncConfig: SyncConfig;
  syncStatus: SyncStatusInfo;
  isOnline: boolean;
  onUpdateSyncConfig: (next: SyncConfig) => void;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onPullFromAppsScript: () => void;
}

function getSyncBadge(state: CloudSyncState) {
  switch (state) {
    case 'synced':
      return {
        text: 'Tersinkron Otomatis',
        className: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800',
      };
    case 'syncing':
      return {
        text: 'Menyinkronkan...',
        className: 'text-blue-700 dark:text-sky-300 bg-blue-50 dark:bg-sky-950/50 border-blue-200 dark:border-sky-800',
      };
    case 'offline_queued':
      return {
        text: 'Antrean Offline (Siap Kirim)',
        className: 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800',
      };
    case 'needs_auth':
      return {
        text: 'Menunggu Tautan Akun 1x',
        className: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700',
      };
    case 'error':
      return {
        text: 'Perlu Pemeriksaan',
        className: 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800',
      };
    default:
      return {
        text: 'Siap Terhubung',
        className: 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700',
      };
  }
}

export function DatabaseSyncPanel({
  syncConfig,
  syncStatus,
  isOnline,
  onUpdateSyncConfig,
  onSignInGoogle,
  onSignOutGoogle,
  onPullFromAppsScript,
}: DatabaseSyncPanelProps) {
  const [showScriptCode, setShowScriptCode] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);

  const firestoreBadge = getSyncBadge(syncStatus.firestoreState);
  const appsScriptBadge = getSyncBadge(syncStatus.appsScriptState);
  const scriptCode = generateSchoolBellAppsScriptCode();
  const urlValid =
    !syncConfig.appsScriptUrl.trim() ||
    isValidAppsScriptUrl(syncConfig.appsScriptUrl);

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(scriptCode);
      setCopiedScript(true);
      window.setTimeout(() => setCopiedScript(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-5">
      {/* Overview Header */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-blue-50 dark:bg-sky-950/60 border border-blue-200 dark:border-sky-800 flex items-center justify-center shrink-0">
            <Database className="h-5 w-5 text-blue-700 dark:text-sky-400" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Sinkronisasi Otomatis Database (Firestore, Spreadsheet & Apps Script)
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Setiap perubahan jadwal, identitas, pengaturan audio, dan riwayat langsung tersinkron otomatis ke cloud tanpa tombol manual dan tanpa login ulang (termasuk saat dibuka di Netlify).
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={syncConfig.autoSyncEnabled}
            onChange={(e) =>
              onUpdateSyncConfig({
                ...syncConfig,
                autoSyncEnabled: e.target.checked,
              })
            }
            className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-blue-700 focus:ring-blue-600"
          />
          <span>Auto-Sync Aktif</span>
        </label>
      </section>

      {!isOnline && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs font-medium text-amber-900 dark:text-amber-200 flex items-center gap-2.5">
          <WifiOff className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
          <span>
            Perangkat sedang offline. Perubahan disimpan aman di browser & IndexedDB, dan akan otomatis terkirim ke Firestore serta Spreadsheet begitu koneksi kembali aktif.
          </span>
        </div>
      )}

      {/* Dual Database Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Card 1: Firebase Firestore */}
        <section
          aria-label="Database Firebase Firestore"
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Cloud className="h-5 w-5 text-blue-700 dark:text-sky-400 shrink-0" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    1. Firebase Cloud Firestore
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Real-time cloud sync + cache offline IndexedDB permanen
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex items-center rounded-md border px-2 py-1 text-[11px] font-semibold whitespace-nowrap ${firestoreBadge.className}`}
              >
                {firestoreBadge.text}
              </span>
            </div>

            {syncStatus.firestoreUserEmail ? (
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/40 p-3 text-xs text-emerald-900 dark:text-emerald-200 space-y-1">
                <div className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>Terhubung Permanen: {syncStatus.firestoreUserEmail}</span>
                </div>
                <p className="text-emerald-800 dark:text-emerald-300">
                  Sesi tersimpan otomatis di browser (tidak perlu login ulang).{' '}
                  {syncStatus.firestoreLastSyncedAt &&
                    `Terakhir sinkron: ${syncStatus.firestoreLastSyncedAt}`}
                </p>
              </div>
            ) : (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                Tautkan akun Google Anda <span className="font-semibold">cukup 1 kali saja</span> untuk mengaktifkan sinkronisasi multi-perangkat Firebase Firestore. Sesi akan tersimpan permanen di browser & tidak meminta login ulang.
              </div>
            )}

            {syncStatus.firestoreError && (
              <div className="rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-800 dark:text-red-200 flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{syncStatus.firestoreError}</span>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
            {syncStatus.firestoreUserEmail ? (
              <button
                type="button"
                onClick={onSignOutGoogle}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Putuskan Akun
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 dark:bg-sky-500 dark:text-slate-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 dark:hover:bg-sky-400 transition-colors cursor-pointer"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                Hubungkan Google (1x Saja)
              </button>
            )}

            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Domain saat ini:{' '}
              <code className="font-mono text-slate-700 dark:text-slate-300">
                {typeof window !== 'undefined' ? window.location.hostname : 'localhost'}
              </code>
            </span>
          </div>
        </section>

        {/* Card 2: Google Spreadsheet + Google Apps Script */}
        <section
          aria-label="Database Google Spreadsheet dan Apps Script"
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet
                  className="h-5 w-5 text-emerald-700 dark:text-emerald-400 shrink-0"
                  aria-hidden="true"
                />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    2. Google Spreadsheet & Apps Script
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Auto-sync langsung ke sheet tanpa OAuth login ulang (100% jalan di Netlify)
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex items-center rounded-md border px-2 py-1 text-[11px] font-semibold whitespace-nowrap ${appsScriptBadge.className}`}
              >
                {appsScriptBadge.text}
              </span>
            </div>

            <div className="space-y-2.5">
              <div>
                <label
                  htmlFor="apps-script-url-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  URL Web App Google Apps Script (Eksekusi Otomatis)
                </label>
                <input
                  id="apps-script-url-input"
                  type="url"
                  value={syncConfig.appsScriptUrl}
                  onChange={(e) =>
                    onUpdateSyncConfig({
                      ...syncConfig,
                      appsScriptUrl: e.target.value,
                    })
                  }
                  placeholder="https://script.google.com/macros/s/AKfy.../exec"
                  className={`w-full rounded-lg border bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none ${
                    urlValid
                      ? 'border-slate-300 dark:border-slate-700 focus:border-blue-600'
                      : 'border-red-400 focus:border-red-600'
                  }`}
                />
                {!urlValid && (
                  <p className="text-[11px] text-red-600 dark:text-red-400 mt-1">
                    Masukkan URL Web App valid yang berawalan https://script.google.com/
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="spreadsheet-url-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Tautan Google Spreadsheet (Opsional untuk Buka Cepat)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="spreadsheet-url-input"
                    type="url"
                    value={syncConfig.spreadsheetUrl}
                    onChange={(e) =>
                      onUpdateSyncConfig({
                        ...syncConfig,
                        spreadsheetUrl: e.target.value,
                      })
                    }
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                  />
                  {syncConfig.spreadsheetUrl.startsWith('https://') && (
                    <a
                      href={syncConfig.spreadsheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      Buka Sheet
                    </a>
                  )}
                </div>
              </div>
            </div>

            {syncStatus.appsScriptError && (
              <div className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/40 p-2.5 text-xs text-amber-900 dark:text-amber-200">
                {syncStatus.appsScriptError}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowScriptCode((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
            >
              <Code2 className="h-3.5 w-3.5 text-blue-700 dark:text-sky-400" aria-hidden="true" />
              {showScriptCode
                ? 'Tutup Kode Apps Script'
                : 'Lihat & Salin Kode Apps Script'}
            </button>

            <div className="flex items-center gap-2">
              {syncStatus.appsScriptLastSyncedAt && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Terakhir: {syncStatus.appsScriptLastSyncedAt}
                </span>
              )}
              {isValidAppsScriptUrl(syncConfig.appsScriptUrl) && (
                <button
                  type="button"
                  onClick={onPullFromAppsScript}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  Muat dari Sheet
                </button>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Collapsible Apps Script Generator */}
      {showScriptCode && (
        <section
          aria-label="Templat Kode Google Apps Script"
          className="rounded-xl bg-slate-900 text-slate-100 border border-slate-800 p-5 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white">
                Kode Google Apps Script (Code.gs) Siap Pakai
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Buka Google Spreadsheet → Ekstensi → Apps Script → Tempel kode ini → Deploy → New Deployment → Web App (Execute as: Me, Who has access: Anyone) → Salin URL `/exec` ke kolom di atas.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleCopyScript()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedScript ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Tersalin!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Salin Kode Code.gs
                </>
              )}
            </button>
          </div>

          <pre className="rounded-lg bg-slate-950 border border-slate-800 p-3.5 text-[11px] font-mono text-sky-200 overflow-x-auto max-h-64">
            <code>{scriptCode}</code>
          </pre>
        </section>
      )}
    </div>
  );
}
