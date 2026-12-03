import {
  CheckCircle2,
  History,
  Monitor,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { BroadcastLogEntry } from '../types/bell';
import { PWAInstallButton } from './PWAInstallButton';

export type HistorySubView = 'log_siaran' | 'offline_wakelock';

interface BroadcastHistoryPanelProps {
  activeSubMenu: HistorySubView;
  isMasterAdmin: boolean;
  logs: BroadcastLogEntry[];
  onClearLogs: () => void;
  isOnline: boolean;
  swReady: boolean;
  wakeLockSupported: boolean;
  wakeLockActive: boolean;
  backgroundKeepaliveActive: boolean;
  onToggleWakeLock: () => void;
}

const SOURCE_LABELS: Record<BroadcastLogEntry['source'], string> = {
  schedule: 'Jadwal Otomatis',
  preview: 'Pratinjau Jadwal',
  manual: 'Bel Manual / Darurat',
  paging: 'Studio Pengumuman',
  pre_bell: 'Pengingat Pra-Bel',
};

export function BroadcastHistoryPanel({
  activeSubMenu,
  isMasterAdmin,
  logs,
  onClearLogs,
  isOnline,
  swReady,
  wakeLockSupported,
  wakeLockActive,
  backgroundKeepaliveActive,
  onToggleWakeLock,
}: BroadcastHistoryPanelProps) {
  const effectiveSubMenu: HistorySubView =
    !isMasterAdmin && activeSubMenu === 'offline_wakelock'
      ? 'log_siaran'
      : activeSubMenu;

  return (
    <div className="space-y-5">
      {isMasterAdmin && effectiveSubMenu === 'offline_wakelock' && (
        <section
          aria-label="Kesiapan Offline dan Layar Tetap Menyala"
          data-testid="offline-wakelock-section"
          className="grid grid-cols-1 md:grid-cols-2 gap-5"
        >
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Mode Offline & Aplikasi Terpasang (PWA)
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                  Seluruh aset aplikasi, suara bel sintetis, dan jadwal lokal disimpan di perangkat melalui Service Worker agar tetap berjalan penuh meski internet terputus.
                </p>
              </div>
              {isOnline ? (
                <Wifi className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              ) : (
                <WifiOff className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <CheckCircle2
                  className={`h-4 w-4 ${
                    swReady ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <span className={swReady ? 'text-emerald-800 dark:text-emerald-300' : 'text-slate-600 dark:text-slate-400'}>
                  {swReady
                    ? 'Cache Offline Siap (Netlify / Lokal)'
                    : 'Menyiapkan Cache Offline...'}
                </span>
              </div>
              <PWAInstallButton compact />
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Jalan di Latar Belakang & Screen Wake Lock
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                  Penjaga Web Worker & audio senyap menjaga bel tetap aktif di latar belakang sekalipun layar tidak dalam mode standby. Wake Lock bersifat opsional jika layar ingin tetap menyala.
                </p>
              </div>
              <Monitor
                className={`h-5 w-5 shrink-0 ${
                  wakeLockActive || backgroundKeepaliveActive
                    ? 'text-blue-700 dark:text-sky-400'
                    : 'text-slate-400'
                }`}
                aria-hidden="true"
              />
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-medium text-slate-600 dark:text-slate-400 space-y-0.5">
                <div
                  className={
                    backgroundKeepaliveActive
                      ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                      : 'text-slate-500 dark:text-slate-400'
                  }
                >
                  {backgroundKeepaliveActive
                    ? 'Latar Belakang Aktif (Worker + Audio Keepalive)'
                    : 'Aktifkan izin audio untuk penjaga latar belakang'}
                </div>
                <div>
                  {!wakeLockSupported
                    ? 'Wake Lock tidak didukung browser'
                    : wakeLockActive
                    ? 'Screen Wake Lock: Layar Tetap Menyala'
                    : 'Screen Wake Lock: Mati (Bel tetap jalan di latar belakang)'}
                </div>
              </div>
              <button
                type="button"
                disabled={!wakeLockSupported}
                onClick={onToggleWakeLock}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  wakeLockActive
                    ? 'bg-blue-700 text-white hover:bg-blue-800'
                    : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                {wakeLockActive ? 'Matikan Keep Awake' : 'Aktifkan Keep Awake'}
              </button>
            </div>
          </div>
        </section>
      )}

      {effectiveSubMenu === 'log_siaran' && (
        <section
          aria-label="Riwayat Siaran Bel Sekolah"
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
        >
          <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <History className="h-5 w-5 text-blue-700 dark:text-sky-400" aria-hidden="true" />
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Riwayat Siaran & Log Bel Harian
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Mencatat setiap bel otomatis, pengingat pra-bel, dan pengumuman manual yang diputar.
                </p>
              </div>
            </div>

            {logs.length > 0 && (
              <button
                type="button"
                onClick={onClearLogs}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-red-50 hover:text-red-700 hover:border-red-200 dark:hover:bg-red-950/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Bersihkan Riwayat
              </button>
            )}
          </div>

          {logs.length === 0 ? (
            <div className="p-10 text-center">
              <History
                className="h-8 w-8 text-slate-300 dark:text-slate-700 mx-auto"
                aria-hidden="true"
              />
              <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                Belum ada riwayat siaran tercatat
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Riwayat akan terisi otomatis saat bel jadwal berbunyi atau saat Anda menekan tombol tes/manual.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-xs font-semibold text-slate-600 dark:text-slate-400">
                    <th className="py-3 px-4">Waktu</th>
                    <th className="py-3 px-4">Judul / Sesi</th>
                    <th className="py-3 px-4">Sumber Pemicu</th>
                    <th className="py-3 px-4">Mode Bahasa</th>
                    <th className="py-3 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                  {logs.map((entry) => (
                    <tr
                      key={entry.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="py-3 px-4 font-mono tabular-nums text-xs font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {entry.timeLabel}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                        {entry.title}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {SOURCE_LABELS[entry.source]}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {entry.languageMode === 'bilingual'
                          ? 'Dwibahasa (ID → EN)'
                          : entry.languageMode === 'id_only'
                          ? 'Indonesia Saja'
                          : 'Inggris Saja'}
                      </td>
                      <td
                        className={`py-3 px-4 text-xs font-semibold text-right whitespace-nowrap ${
                          entry.status === 'Selesai'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {entry.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
