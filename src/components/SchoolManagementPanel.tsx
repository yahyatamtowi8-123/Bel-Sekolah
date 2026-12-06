import { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Mail,
  Phone,
  RefreshCw,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { SchoolAccount, SchoolApprovalStatus } from '../types/bell';
import { buildSchoolVerificationSearchUrl } from '../utils/authLogic';

interface SchoolManagementPanelProps {
  accounts: SchoolAccount[];
  isSyncing: boolean;
  onUpdateStatus: (schoolId: string, nextStatus: SchoolApprovalStatus) => void;
  onDeleteAccount: (schoolId: string) => void;
  onRefreshRegistry: () => void;
}

type StatusFilter = 'all' | SchoolApprovalStatus;

export function SchoolManagementPanel({
  accounts,
  isSyncing,
  onUpdateStatus,
  onDeleteAccount,
  onRefreshRegistry,
}: SchoolManagementPanelProps) {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const acc of accounts) {
      if (acc.status === 'pending') pending += 1;
      else if (acc.status === 'approved') approved += 1;
      else rejected += 1;
    }
    return { total: accounts.length, pending, approved, rejected };
  }, [accounts]);

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (filter !== 'all' && acc.status !== filter) return false;
      if (!q) return true;
      return (
        acc.schoolName.toLowerCase().includes(q) ||
        acc.username.toLowerCase().includes(q) ||
        acc.npsn.includes(q) ||
        acc.email.toLowerCase().includes(q)
      );
    });
  }, [accounts, filter, search]);

  return (
    <div className="space-y-5" data-testid="school-management-panel">
      {/* KPI Metrics Strip (Max 4 metrics, clean typographic emphasis) */}
      <section
        aria-label="Ringkasan Sekolah Terdaftar"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Terdaftar
          </div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {counts.total}
          </div>
        </div>
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/30 p-4">
          <div className="text-xs font-medium text-amber-800 dark:text-amber-300">
            Menunggu Konfirmasi
          </div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-amber-900 dark:text-amber-200">
            {counts.pending}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/30 p-4">
          <div className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
            Aktif / Disetujui
          </div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-emerald-900 dark:text-emerald-200">
            {counts.approved}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Ditolak / Nonaktif
          </div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-slate-800 dark:text-slate-200">
            {counts.rejected}
          </div>
        </div>
      </section>

      {/* Main Directory Section */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-5 w-5 text-blue-700 dark:text-sky-400" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Daftar & Konfirmasi Akun Admin Sekolah
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Konfirmasi pendaftaran sekolah baru agar admin sekolah dapat masuk dan mengelola bel masing-masing.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSyncing}
            onClick={onRefreshRegistry}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {isSyncing ? 'Menyinkronkan...' : 'Segarkan Daftar Cloud'}
          </button>
        </div>

        {/* Filter & Search Bar */}
        <div className="px-5 py-3.5 bg-slate-50/80 dark:bg-slate-950/50 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Filter status pendaftaran sekolah"
            className="flex items-center gap-1.5 overflow-x-auto"
          >
            {(
              [
                { id: 'all', label: `Semua (${counts.total})` },
                { id: 'pending', label: `Menunggu (${counts.pending})` },
                { id: 'approved', label: `Disetujui (${counts.approved})` },
                { id: 'rejected', label: `Nonaktif (${counts.rejected})` },
              ] as { id: StatusFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  filter === tab.id
                    ? 'bg-blue-700 dark:bg-sky-500 text-white dark:text-slate-950'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search
              className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama sekolah, username, NPSN..."
              className="w-full sm:w-64 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-1.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        {/* School List */}
        {filteredAccounts.length === 0 ? (
          <div className="p-10 text-center">
            <Building2
              className="h-8 w-8 text-slate-300 dark:text-slate-700 mx-auto"
              aria-hidden="true"
            />
            <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
              {accounts.length === 0
                ? 'Belum ada sekolah yang mendaftar'
                : 'Tidak ada data sekolah yang sesuai filter'}
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Sekolah baru yang mendaftar melalui formulir Daftar Akun Baru akan muncul di sini untuk dikonfirmasi.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredAccounts.map((acc) => {
              const isPending = acc.status === 'pending';
              const isApproved = acc.status === 'approved';

              return (
                <div
                  key={acc.id}
                  data-testid={`school-row-${acc.username}`}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                        {acc.schoolName}
                      </h3>
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold ${
                          isApproved
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : isPending
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {isApproved ? (
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : isPending ? (
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {isApproved
                          ? 'Disetujui'
                          : isPending
                          ? 'Menunggu Konfirmasi'
                          : 'Ditolak / Nonaktif'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                      <span>
                        Username:{' '}
                        <code className="font-mono font-semibold text-blue-700 dark:text-sky-400">
                          {acc.username}
                        </code>
                      </span>
                      <span>
                        NPSN:{' '}
                        <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                          {acc.npsn}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3 w-3" aria-hidden="true" />
                        {acc.email}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3 w-3" aria-hidden="true" />
                        {acc.phone}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href={buildSchoolVerificationSearchUrl(acc.schoolName, acc.npsn)}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid={`verify-school-google-btn-${acc.username}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-sky-800 bg-blue-50 dark:bg-sky-950/40 px-3 py-1.5 text-xs font-semibold text-blue-800 dark:text-sky-300 hover:bg-blue-100 dark:hover:bg-sky-900/50 transition-colors whitespace-nowrap shrink-0"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      Cek Nama Sekolah & NPSN
                    </a>

                    {acc.status !== 'approved' && (
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(acc.id, 'approved')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Konfirmasi / Setujui
                      </button>
                    )}

                    {acc.status !== 'rejected' && (
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(acc.id, 'rejected')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-amber-50 hover:text-amber-800 dark:hover:bg-amber-950/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Nonaktifkan
                      </button>
                    )}

                    {confirmDeleteId === acc.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteAccount(acc.id);
                            setConfirmDeleteId(null);
                          }}
                          className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                        >
                          Ya, Hapus
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(acc.id)}
                        aria-label={`Hapus akun ${acc.schoolName}`}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-1.5 text-slate-500 dark:text-slate-400 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
