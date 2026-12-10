import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  ChevronRight,
  Crown,
  RefreshCw,
  UserPlus,
  Volume2,
  X,
} from 'lucide-react';
import type { SchoolAccount } from '../types/bell';
import { buildMasterNotificationDigest } from '../utils/supportChatLogic';

interface MasterNotificationBarProps {
  schoolAccounts: SchoolAccount[];
  nowMs?: number;
  isSyncing?: boolean;
  onRefresh?: () => void;
  onNavigateToRegistrations: () => void;
  onNavigateToProVerifications: () => void;
  onNavigateToAlertSettings?: () => void;
}

function formatShortDate(iso?: string): string {
  if (!iso) return 'Baru saja';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Baru saja';
  return parsed.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function MasterNotificationBar({
  schoolAccounts,
  nowMs,
  isSyncing = false,
  onRefresh,
  onNavigateToRegistrations,
  onNavigateToProVerifications,
  onNavigateToAlertSettings,
}: MasterNotificationBarProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const digest = useMemo(
    () => buildMasterNotificationDigest(schoolAccounts, nowMs ?? Date.now()),
    [schoolAccounts, nowMs]
  );

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const hasPending = digest.totalPendingCount > 0;

  return (
    <div ref={containerRef} className="relative" data-testid="master-notification-bar">
      <button
        type="button"
        data-testid="master-notification-bell-btn"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Notifikasi Permintaan Konfirmasi (${digest.totalPendingCount})`}
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center gap-2 rounded-lg px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          hasPending
            ? 'border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60'
            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
        }`}
      >
        <Bell
          className={`h-4 w-4 shrink-0 ${
            hasPending
              ? 'text-amber-600 dark:text-amber-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
          aria-hidden="true"
        />
        <span className="hidden sm:inline">Notifikasi</span>
        <span
          data-testid="master-notification-count"
          className={`inline-flex items-center justify-center min-w-[20px] px-1.5 py-0.5 rounded-md font-mono tabular-nums text-[11px] font-bold ${
            hasPending
              ? 'bg-amber-600 text-white'
              : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
          }`}
        >
          {digest.totalPendingCount}
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Daftar Notifikasi Master Admin"
          data-testid="master-notification-panel"
          className="fixed right-3 top-[9.25rem] sm:top-full sm:mt-2 sm:absolute sm:right-0 w-[calc(100vw-1.5rem)] sm:w-96 max-h-[calc(100dvh-10.5rem)] sm:max-h-[75vh] flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl z-50 overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-950/60">
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                Notifikasi Persetujuan
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {digest.pendingRegistrations.length} Akun Baru ·{' '}
                {digest.pendingProVerifications.length} Mode Pro
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {onNavigateToAlertSettings && (
                <button
                  type="button"
                  data-testid="notif-bar-alert-settings-btn"
                  onClick={() => {
                    setOpen(false);
                    onNavigateToAlertSettings();
                  }}
                  title="Pengaturan Nada Notifikasi"
                  aria-label="Buka Pengaturan Nada Notifikasi"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Volume2 className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" aria-hidden="true" />
                  <span>Atur Nada</span>
                </button>
              )}
              {onRefresh && (
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={isSyncing}
                  aria-label="Muat Ulang Notifikasi"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup Panel Notifikasi"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
            {!hasPending ? (
              <div
                data-testid="master-notification-empty"
                className="px-4 py-8 text-center space-y-1.5"
              >
                <div className="mx-auto h-9 w-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 dark:text-slate-500">
                  <Bell className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Semua permintaan telah diproses
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Tidak ada pendaftaran akun baru maupun bukti pembayaran Mode Pro yang menunggu.
                </p>
              </div>
            ) : (
              <>
                {digest.pendingRegistrations.length > 0 && (
                  <div className="p-3 space-y-2">
                    <div className="px-1 flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      <span>Konfirmasi Akun Baru</span>
                      <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
                        {digest.pendingRegistrations.length}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {digest.pendingRegistrations.map((acc) => (
                        <button
                          key={acc.id}
                          type="button"
                          data-testid={`notif-reg-${acc.id}`}
                          onClick={() => {
                            setOpen(false);
                            onNavigateToRegistrations();
                          }}
                          className="w-full text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 hover:bg-blue-50 dark:hover:bg-sky-950/30 hover:border-blue-300 dark:hover:border-sky-800 px-3 py-2.5 transition-colors flex items-start justify-between gap-2.5 cursor-pointer"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div className="mt-0.5 h-7 w-7 rounded-lg bg-blue-100 dark:bg-sky-900/50 text-blue-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {acc.schoolName}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                @{acc.username} · NPSN {acc.npsn || '-'}
                              </div>
                              <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 font-mono tabular-nums">
                                Daftar {formatShortDate(acc.createdAt)}
                              </div>
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-blue-700 dark:text-sky-400 shrink-0 mt-1">
                            Tinjau
                            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {digest.pendingProVerifications.length > 0 && (
                  <div className="p-3 space-y-2">
                    <div className="px-1 flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      <span>Verifikasi Mode Pro</span>
                      <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
                        {digest.pendingProVerifications.length}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {digest.pendingProVerifications.map((acc) => (
                        <button
                          key={acc.id}
                          type="button"
                          data-testid={`notif-pro-${acc.id}`}
                          onClick={() => {
                            setOpen(false);
                            onNavigateToProVerifications();
                          }}
                          className="w-full text-left rounded-lg border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 hover:bg-amber-100/70 dark:hover:bg-amber-950/40 px-3 py-2.5 transition-colors flex items-start justify-between gap-2.5 cursor-pointer"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div className="mt-0.5 h-7 w-7 rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                              <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {acc.schoolName}
                              </div>
                              <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                                @{acc.username} · {acc.proPaymentNote || acc.proPaymentMethod || 'Bukti Pembayaran'}
                              </div>
                              <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 font-mono tabular-nums">
                                Dikirim {formatShortDate(acc.proRequestedAt || acc.updatedAt)}
                              </div>
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300 shrink-0 mt-1">
                            Verifikasi
                            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Quick Footer Actions */}
          <div className="px-3 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onNavigateToRegistrations();
              }}
              className="text-[11px] font-semibold text-blue-700 dark:text-sky-400 hover:underline cursor-pointer"
            >
              Daftar Sekolah
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onNavigateToProVerifications();
              }}
              className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
            >
              Verifikasi Mode Pro
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
