import { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  Code2,
  Copy,
  Database,
  ExternalLink,
  FileSpreadsheet,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import type {
  CloudSyncState,
  ProfileSchedulesMap,
  SyncConfig,
  SyncStatusInfo,
} from '../types/bell';
import {
  generateSchoolBellAppsScriptCode,
  isValidAppsScriptUrl,
} from '../utils/appsScriptSync';
import {
  FIRESTORE_FREE_TIER_LIMITS,
  buildFirestoreConsoleUpgradeUrl,
  buildFirestoreConsoleUsageUrl,
  formatPacificResetCountdown,
  type FirestoreLiveQuotaReport,
  type FirestoreQuotaMetricStatus,
} from '../utils/firestoreQuotaGuard';
import { GoogleSheetsSyncCard } from './GoogleSheetsSyncCard';

export type CloudSqlStatusState = 'checking' | 'connected' | 'unconfigured' | 'error';

interface DatabaseSyncPanelProps {
  syncConfig: SyncConfig;
  syncStatus: SyncStatusInfo;
  isOnline: boolean;
  quotaReport: FirestoreLiveQuotaReport;
  probingQuota?: boolean;
  cloudSqlStatus?: CloudSqlStatusState;
  lastSqlSyncAt?: string | null;
  cloudSqlError?: string | null;
  schoolName?: string;
  profileSchedules?: ProfileSchedulesMap;
  onUpdateSyncConfig: (next: SyncConfig) => void;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onPullFromAppsScript: () => void;
  onApplyImportedSchedules?: (
    imported: Partial<ProfileSchedulesMap>,
    sourceLabel: string
  ) => void;
  onRetryFirestoreQuota?: () => void;
  onProbeFirestoreQuota?: () => void;
  onRefreshCloudSql?: () => void;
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

function renderQuotaMetricBadge(
  status: FirestoreQuotaMetricStatus,
  exhaustedText: string
) {
  if (status === 'exhausted') {
    return {
      text: exhaustedText,
      className:
        'bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-200 border-red-300 dark:border-red-800',
    };
  }
  if (status === 'available') {
    return {
      text: 'Tersedia (Server Normal)',
      className:
        'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    };
  }
  return {
    text: 'Belum Diverifikasi',
    className:
      'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  };
}

export function DatabaseSyncPanel({
  syncConfig,
  syncStatus,
  isOnline,
  quotaReport,
  probingQuota = false,
  cloudSqlStatus = 'checking',
  lastSqlSyncAt = null,
  cloudSqlError = null,
  schoolName = 'Pusat Kontrol Sistem',
  profileSchedules,
  onUpdateSyncConfig,
  onSignInGoogle,
  onSignOutGoogle,
  onPullFromAppsScript,
  onApplyImportedSchedules,
  onRetryFirestoreQuota,
  onProbeFirestoreQuota,
  onRefreshCloudSql,
}: DatabaseSyncPanelProps) {
  const [showScriptCode, setShowScriptCode] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const resetCountdown = formatPacificResetCountdown(nowMs);
  const consoleUsageUrl = buildFirestoreConsoleUsageUrl();
  const consoleUpgradeUrl = buildFirestoreConsoleUpgradeUrl();

  const firestoreBadge = getSyncBadge(syncStatus.firestoreState);
  const appsScriptBadge = getSyncBadge(syncStatus.appsScriptState);
  const scriptCode = generateSchoolBellAppsScriptCode();
  const urlValid =
    !syncConfig.appsScriptUrl.trim() ||
    isValidAppsScriptUrl(syncConfig.appsScriptUrl);

  const isExhausted =
    quotaReport.overallStatus === 'write_exhausted' ||
    quotaReport.overallStatus === 'read_exhausted';

  const overallBadge = (() => {
    switch (quotaReport.overallStatus) {
      case 'write_exhausted':
        return {
          text: 'KUOTA TULIS HABIS (40.000 / 40.000)',
          className:
            'bg-red-100 dark:bg-red-950/70 text-red-800 dark:text-red-200 border-red-300 dark:border-red-800',
        };
      case 'read_exhausted':
        return {
          text: 'KUOTA BACA HABIS (50.000 / 50.000)',
          className:
            'bg-red-100 dark:bg-red-950/70 text-red-800 dark:text-red-200 border-red-300 dark:border-red-800',
        };
      case 'offline':
        return {
          text: 'Perangkat Offline',
          className:
            'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
        };
      case 'available':
        return {
          text: 'Kuota Server Normal / Tersedia',
          className:
            'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
        };
      default:
        return {
          text: 'Siap Diperiksa Live',
          className:
            'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
        };
    }
  })();

  const readBadge = renderQuotaMetricBadge(
    quotaReport.readStatus,
    'HABIS (50.000/50.000)'
  );
  const writeBadge = renderQuotaMetricBadge(
    quotaReport.writeStatus,
    'HABIS (40.000/40.000)'
  );
  const realtimeBadge = renderQuotaMetricBadge(
    isExhausted ? 'exhausted' : quotaReport.realtimeStatus,
    'Dihentikan Sementara'
  );

  const formattedCheckedAt = quotaReport.checkedAtIso
    ? new Date(quotaReport.checkedAtIso).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : null;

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
              Arsitektur Hybrid: Cloud SQL PostgreSQL, Sinyal Firestore &amp; Google Sheets
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Seluruh CRUD utama disimpan di Cloud SQL PostgreSQL via Netlify Functions (<code className="font-mono">/.netlify/functions/*</code>), sedangkan Firestore hanya memancarkan sinyal ringan <code className="font-mono">sync_signals/global</code> agar sinkronisasi lintas perangkat tetap real-time dan sangat hemat kuota.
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

      {/* Cloud SQL PostgreSQL Status Card */}
      <section
        aria-label="Status Database Utama Cloud SQL PostgreSQL"
        data-testid="cloud-sql-status-section"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Database Utama: Cloud SQL PostgreSQL (Netlify Functions)
            </h3>
            <span
              data-testid="cloud-sql-status-badge"
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                cloudSqlStatus === 'connected'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  : cloudSqlStatus === 'error'
                  ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
                  : cloudSqlStatus === 'unconfigured'
                  ? 'bg-blue-50 dark:bg-sky-950/50 text-blue-700 dark:text-sky-300 border-blue-200 dark:border-sky-800'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              {cloudSqlStatus === 'connected'
                ? 'Terhubung & Sinkron'
                : cloudSqlStatus === 'error'
                ? 'Koneksi Bermasalah'
                : cloudSqlStatus === 'unconfigured'
                ? 'Mode Hybrid Firestore Aktif'
                : 'Memeriksa Endpoint...'}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {cloudSqlStatus === 'connected'
              ? `Sinkronisasi inkremental (?since=) aktif.${lastSqlSyncAt ? ` Tarik data terakhir: ${lastSqlSyncAt}.` : ''}`
              : cloudSqlStatus === 'unconfigured'
              ? 'Sinkronisasi lintas perangkat berjalan lancar melalui Firebase Firestore & Google Apps Script. Koneksi PostgreSQL Netlify akan aktif otomatis jika NETLIFY_DATABASE_URL, DATABASE_URL, PGHOST, SQL_HOST, atau DB_HOST tersedia.'
              : cloudSqlError || 'Menghubungi endpoint /.netlify/functions/sync-data...'}
          </p>
        </div>

        {onRefreshCloudSql && (
          <button
            type="button"
            data-testid="refresh-cloud-sql-btn"
            onClick={onRefreshCloudSql}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Tarik Pembaruan SQL
          </button>
        )}
      </section>

      {!isOnline && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs font-medium text-amber-900 dark:text-amber-200 flex items-center gap-2.5">
          <WifiOff className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
          <span>
            Perangkat sedang offline. Perubahan disimpan aman di browser & IndexedDB, dan akan otomatis terkirim ke Cloud SQL serta Spreadsheet begitu koneksi kembali aktif.
          </span>
        </div>
      )}

      {/* Realtime Firebase Daily Quota Monitor */}
      <section
        aria-label="Info Penggunaan Kuota Harian Firebase Realtime"
        data-testid="firebase-quota-info-section"
        className={`rounded-xl bg-white dark:bg-slate-900 border p-5 space-y-4 ${
          isExhausted
            ? 'border-red-300 dark:border-red-800'
            : 'border-slate-200 dark:border-slate-800'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`h-10 w-10 rounded-xl border flex items-center justify-center shrink-0 ${
                isExhausted
                  ? 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800'
                  : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800'
              }`}
            >
              {isExhausted ? (
                <ShieldAlert
                  className="h-5 w-5 text-red-700 dark:text-red-400"
                  aria-hidden="true"
                />
              ) : (
                <Activity
                  className="h-5 w-5 text-emerald-700 dark:text-emerald-400"
                  aria-hidden="true"
                />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Info Penggunaan Kuota Harian Firebase Realtime
                </h3>
                <span
                  data-testid="firestore-quota-status-badge"
                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${overallBadge.className}`}
                >
                  {overallBadge.text}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Proyek <code className="font-mono font-semibold">vital-oasis-xg33w</code> · Paket Firestore Enterprise Gratis (Spark). Status diverifikasi langsung ke server Firebase agar konsisten di semua perangkat.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onProbeFirestoreQuota && (
              <button
                type="button"
                data-testid="check-live-quota-btn"
                disabled={probingQuota}
                onClick={onProbeFirestoreQuota}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${probingQuota ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                {probingQuota ? 'Memeriksa Server...' : 'Cek Status Kuota Live'}
              </button>
            )}
            <a
              href={consoleUsageUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="firebase-console-usage-link"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 dark:bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white dark:text-slate-950 hover:bg-blue-800 dark:hover:bg-sky-400 transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Buka Grafik Kuota Akun Firebase
            </a>
          </div>
        </div>

        {isExhausted && (
          <div
            data-testid="quota-exhausted-alert"
            className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3.5 text-xs text-red-900 dark:text-red-200 space-y-2"
          >
            <div className="font-bold flex items-center gap-1.5">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Status Akun Firebase Saat Ini: KUOTA HARIAN TELAH HABIS
              </span>
            </div>
            <p className="leading-relaxed">{quotaReport.detailMessage}</p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <a
                href={consoleUpgradeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-red-300 dark:border-red-800 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-red-800 dark:text-red-200 hover:bg-red-100/60"
              >
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                Upgrade / Kelola Paket Database
              </a>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Unit Baca (Reads)
              </span>
              <span
                className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold ${readBadge.className}`}
              >
                {readBadge.text}
              </span>
            </div>
            <div className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
              {FIRESTORE_FREE_TIER_LIMITS.dailyReadUnits.toLocaleString('id-ID')}{' '}
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                unit / hari
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Batas gratis {FIRESTORE_FREE_TIER_LIMITS.readUnitSizeKiB} KiB per baca dokumen atau pemindaian indeks.
            </p>
          </div>

          <div
            className={`rounded-lg border p-3.5 space-y-2 ${
              quotaReport.writeStatus === 'exhausted'
                ? 'border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/40'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Unit Tulis &amp; Hapus (Writes)
              </span>
              <span
                data-testid="firestore-write-quota-badge"
                className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold ${writeBadge.className}`}
              >
                {writeBadge.text}
              </span>
            </div>
            <div className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
              {FIRESTORE_FREE_TIER_LIMITS.dailyWriteUnits.toLocaleString('id-ID')}{' '}
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                unit / hari
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Batas gratis {FIRESTORE_FREE_TIER_LIMITS.writeUnitSizeKiB} KiB per simpan/ubah/hapus dokumen terindeks.
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Update Realtime (Listener)
              </span>
              <span
                className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold ${realtimeBadge.className}`}
              >
                {realtimeBadge.text}
              </span>
            </div>
            <div className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
              {FIRESTORE_FREE_TIER_LIMITS.dailyRealtimeUpdateUnits.toLocaleString(
                'id-ID'
              )}{' '}
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                unit / hari
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Batas gratis {FIRESTORE_FREE_TIER_LIMITS.realtimeUnitSizeKiB} KiB per dorongan pembaruan snapshot.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-1.5 font-medium">
            <Clock className="h-3.5 w-3.5 text-blue-700 dark:text-sky-400 shrink-0" aria-hidden="true" />
            <span>
              Reset kuota otomatis dalam{' '}
              <strong
                data-testid="pacific-reset-countdown"
                className="font-mono text-slate-900 dark:text-slate-100"
              >
                {resetCountdown.formatted}
              </strong>{' '}
              (00:00 Pacific / ~{resetCountdown.wibResetClock})
            </span>
          </div>
          <div>
            {formattedCheckedAt
              ? `Terakhir diperiksa server: ${formattedCheckedAt} · Tanggal Kuota: ${quotaReport.pacificDateKey}`
              : `Tanggal Kuota Aktif: ${quotaReport.pacificDateKey}`}
          </div>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
          Keterangan: Firebase SDK Web tidak menyediakan angka historis penggunaan akun secara mentah di browser tanpa akses Google Cloud Monitoring; status di atas mengecek langsung respons server akun Anda (dan otomatis menandai <strong>KUOTA HABIS</strong> jika limit server tercapai), sedangkan rincian grafik unit harian dapat dilihat langsung melalui tombol <strong>Buka Grafik Kuota Akun Firebase</strong>.
        </p>
      </section>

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
                    1. Sinyal Real-Time Firestore (<code className="font-mono text-xs">sync_signals/global</code>)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Memancarkan sinyal timestamp ringan saat Cloud SQL diperbarui agar perangkat lain langsung menarik pembaruan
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
              <div
                data-testid="firestore-error-banner"
                className="rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-800 dark:text-red-200 space-y-2"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="break-words">{syncStatus.firestoreError}</span>
                </div>
                {(syncStatus.firestoreError.toLowerCase().includes('kuota') ||
                  syncStatus.firestoreError.toLowerCase().includes('quota')) && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 pl-6">
                    <a
                      href="https://console.firebase.google.com/project/vital-oasis-xg33w/firestore/databases/ai-studio-belsekolahotomat-ca639b04-0cee-4136-8248-a7f32229d81a/data?openUpgradeDialog=true"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-red-300 dark:border-red-800 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-red-800 dark:text-red-200 hover:bg-red-100/60 dark:hover:bg-red-900/40"
                    >
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      Buka Firebase Database
                    </a>
                    {onRetryFirestoreQuota && (
                      <button
                        type="button"
                        onClick={onRetryFirestoreQuota}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                        Coba Hubungkan Ulang
                      </button>
                    )}
                  </div>
                )}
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
      {profileSchedules && onApplyImportedSchedules && (
        <GoogleSheetsSyncCard
          schoolName={schoolName}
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
    </div>
  );
}
