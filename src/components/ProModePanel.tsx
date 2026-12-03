import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Download,
  Eye,
  FileText,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type { ProPaymentMethodId, SchoolAccount } from '../types/bell';
import {
  PRO_FEATURE_CATALOG,
  PRO_PAYMENT_METHODS,
  getRemainingProDays,
  resolveAccountProStatus,
  validatePaymentProofFile,
  type AllowedProofMime,
} from '../utils/proTierLogic';

interface ProModePanelProps {
  isMasterAdmin: boolean;
  currentSchoolAccount: SchoolAccount | null;
  schoolAccounts: SchoolAccount[];
  isSyncing: boolean;
  onRefreshRegistry: () => void;
  onSubmitPaymentProof: (payload: {
    methodId: ProPaymentMethodId;
    methodTitle: string;
    note: string;
    proofDataUrl: string;
    proofName: string;
    proofMime: AllowedProofMime;
    proofSizeBytes: number;
  }) => Promise<void> | void;
  onActivatePro: (schoolId: string) => Promise<void> | void;
  onDeactivatePro: (schoolId: string) => Promise<void> | void;
}

type MasterProFilter = 'all' | 'pending' | 'active' | 'expired_or_none';

function formatDateTimeId(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatBytesKb(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function ProModePanel({
  isMasterAdmin,
  currentSchoolAccount,
  schoolAccounts,
  isSyncing,
  onRefreshRegistry,
  onSubmitPaymentProof,
  onActivatePro,
  onDeactivatePro,
}: ProModePanelProps) {
  // School Admin state
  const [selectedMethodId, setSelectedMethodId] =
    useState<ProPaymentMethodId>('bank_transfer');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [paymentNote, setPaymentNote] = useState('');
  const [draftProof, setDraftProof] = useState<{
    dataUrl: string;
    name: string;
    mime: AllowedProofMime;
    sizeBytes: number;
  } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [submitFeedback, setSubmitFeedback] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Master Admin state
  const [filter, setFilter] = useState<MasterProFilter>('all');
  const [search, setSearch] = useState('');
  const [previewAccount, setPreviewAccount] = useState<SchoolAccount | null>(null);
  const [processingSchoolId, setProcessingSchoolId] = useState<string | null>(null);
  const [masterFeedback, setMasterFeedback] = useState<string | null>(null);

  const nowMs = Date.now();

  const schoolProStatus = resolveAccountProStatus(currentSchoolAccount, nowMs);
  const schoolIsProActive = schoolProStatus === 'active';
  const remainingDays = getRemainingProDays(
    currentSchoolAccount?.proExpiresAt,
    nowMs
  );

  const selectedMethod = useMemo(
    () =>
      PRO_PAYMENT_METHODS.find((m) => m.id === selectedMethodId) ??
      PRO_PAYMENT_METHODS[0],
    [selectedMethodId]
  );

  const handleCopyAccount = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleProofFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    setSubmitFeedback(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const validation = validatePaymentProofFile({
      name: file.name,
      type: file.type,
      size: file.size,
    });

    if (!validation.ok) {
      setDraftProof(null);
      setUploadError(validation.error);
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        setUploadError('Gagal membaca file bukti pembayaran. Coba ulangi.');
        return;
      }
      setDraftProof({
        dataUrl: result,
        name: file.name,
        mime: validation.mime,
        sizeBytes: file.size,
      });
    };
    reader.onerror = () => {
      setUploadError('Terjadi kesalahan saat membaca file bukti pembayaran.');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitProofForm = async (e: FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    setSubmitFeedback(null);

    if (!draftProof) {
      setUploadError(
        'Silakan pilih file bukti pembayaran (JPEG, PNG, atau PDF maks. 300 KB) terlebih dahulu.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmitPaymentProof({
        methodId: selectedMethodId,
        methodTitle: selectedMethod.title,
        note: paymentNote.trim(),
        proofDataUrl: draftProof.dataUrl,
        proofName: draftProof.name,
        proofMime: draftProof.mime,
        proofSizeBytes: draftProof.sizeBytes,
      });
      setSubmitFeedback(
        'Bukti pembayaran Mode Pro berhasil dikirim ke Master Admin. Status akan aktif 1 bulan setelah dikonfirmasi.'
      );
      setDraftProof(null);
      setPaymentNote('');
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Gagal mengirim bukti pembayaran. Silakan coba lagi.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Master Admin computed metrics
  const masterCounts = useMemo(() => {
    let pending = 0;
    let active = 0;
    let expiredOrNone = 0;
    for (const acc of schoolAccounts) {
      const st = resolveAccountProStatus(acc, nowMs);
      if (st === 'pending') pending += 1;
      else if (st === 'active') active += 1;
      else expiredOrNone += 1;
    }
    return {
      total: schoolAccounts.length,
      pending,
      active,
      expiredOrNone,
    };
  }, [schoolAccounts, nowMs]);

  const filteredMasterSchools = useMemo(() => {
    const q = search.trim().toLowerCase();
    return schoolAccounts
      .filter((acc) => {
        const st = resolveAccountProStatus(acc, nowMs);
        if (filter === 'pending' && st !== 'pending') return false;
        if (filter === 'active' && st !== 'active') return false;
        if (filter === 'expired_or_none' && (st === 'pending' || st === 'active')) {
          return false;
        }
        if (!q) return true;
        return (
          acc.schoolName.toLowerCase().includes(q) ||
          acc.username.toLowerCase().includes(q) ||
          acc.npsn.includes(q) ||
          (acc.proPaymentMethod || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const score = (acc: SchoolAccount) => {
          const st = resolveAccountProStatus(acc, nowMs);
          if (st === 'pending') return 0;
          if (acc.proPaymentProofDataUrl) return 1;
          if (st === 'active') return 2;
          return 3;
        };
        return score(a) - score(b);
      });
  }, [schoolAccounts, filter, search, nowMs]);

  // ==========================
  // MASTER ADMIN VIEW
  // ==========================
  if (isMasterAdmin) {
    return (
      <div className="space-y-5" data-testid="master-pro-panel">
        <section
          aria-label="Ringkasan Status Mode Pro Sekolah"
          className="grid grid-cols-2 lg:grid-cols-4 gap-4"
        >
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Sekolah
            </div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {masterCounts.total}
            </div>
          </div>
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 p-4">
            <div className="text-xs font-medium text-amber-800 dark:text-amber-300">
              Bukti Menunggu Aktivasi
            </div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-amber-900 dark:text-amber-200">
              {masterCounts.pending}
            </div>
          </div>
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/30 p-4">
            <div className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
              Mode Pro Aktif
            </div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-emerald-900 dark:text-emerald-200">
              {masterCounts.active}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Reguler / Masa Aktif Habis
            </div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-slate-800 dark:text-slate-200">
              {masterCounts.expiredOrNone}
            </div>
          </div>
        </section>

        {masterFeedback && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{masterFeedback}</span>
          </div>
        )}

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Crown className="h-5 w-5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Verifikasi Pembayaran & Aktivasi Mode Pro
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Tinjau pratinjau bukti pembayaran JPEG/PNG/PDF dari sekolah lalu aktifkan Mode Pro (berlaku tepat 1 bulan sejak aktivasi).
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
              {isSyncing ? 'Menyinkronkan...' : 'Segarkan Bukti Pembayaran'}
            </button>
          </div>

          {/* Filter & Search */}
          <div className="px-5 py-3.5 bg-slate-50/80 dark:bg-slate-950/50 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Filter status Mode Pro"
              className="flex items-center gap-1.5 overflow-x-auto"
            >
              {(
                [
                  { id: 'all', label: `Semua (${masterCounts.total})` },
                  { id: 'pending', label: `Menunggu (${masterCounts.pending})` },
                  { id: 'active', label: `Pro Aktif (${masterCounts.active})` },
                  {
                    id: 'expired_or_none',
                    label: `Reguler / Habis (${masterCounts.expiredOrNone})`,
                  },
                ] as { id: MasterProFilter; label: string }[]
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
                placeholder="Cari sekolah, username, NPSN..."
                className="w-full sm:w-64 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-1.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {filteredMasterSchools.length === 0 ? (
            <div className="p-10 text-center">
              <Building2
                className="h-8 w-8 text-slate-300 dark:text-slate-700 mx-auto"
                aria-hidden="true"
              />
              <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                Tidak ada data sekolah untuk filter ini
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Sekolah yang mengunggah bukti pembayaran Mode Pro akan tampil di daftar ini.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredMasterSchools.map((acc) => {
                const st = resolveAccountProStatus(acc, nowMs);
                const remDays = getRemainingProDays(acc.proExpiresAt, nowMs);
                const hasProof = Boolean(acc.proPaymentProofDataUrl);

                return (
                  <div
                    key={acc.id}
                    data-testid={`master-pro-row-${acc.username}`}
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
                        {st === 'active' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                            Mode Pro Aktif ({remDays} hari lagi)
                          </span>
                        ) : st === 'pending' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            Menunggu Aktivasi Pro
                          </span>
                        ) : st === 'expired' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-400">
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            Masa Aktif Habis (Kembali Reguler)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-400">
                            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                            Mode Reguler
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                        <span>
                          Username:{' '}
                          <code className="font-mono font-semibold text-blue-700 dark:text-sky-400">
                            {acc.username}
                          </code>
                        </span>
                        <span>NPSN: {acc.npsn}</span>
                        {acc.proPaymentMethod && (
                          <span>Metode: {acc.proPaymentMethod}</span>
                        )}
                        {acc.proRequestedAt && (
                          <span>Dikirim: {formatDateTimeId(acc.proRequestedAt)}</span>
                        )}
                        {acc.proActivatedAt && (
                          <span>Aktif: {formatDateTimeId(acc.proActivatedAt)}</span>
                        )}
                        {acc.proExpiresAt && (
                          <span>Berakhir: {formatDateTimeId(acc.proExpiresAt)}</span>
                        )}
                      </div>

                      {acc.proPaymentNote && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 inline-block">
                          Catatan: {acc.proPaymentNote}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {hasProof ? (
                        <button
                          type="button"
                          data-testid={`preview-proof-btn-${acc.username}`}
                          onClick={() => setPreviewAccount(acc)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-sky-800 bg-blue-50 dark:bg-sky-950/40 px-3 py-1.5 text-xs font-semibold text-blue-800 dark:text-sky-300 hover:bg-blue-100 dark:hover:bg-sky-900/50 transition-colors cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          Pratinjau Bukti ({formatBytesKb(acc.proPaymentProofSizeBytes)})
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400 dark:text-slate-500 px-2">
                          Belum ada bukti
                        </span>
                      )}

                      <button
                        type="button"
                        data-testid={`activate-pro-btn-${acc.username}`}
                        disabled={processingSchoolId === acc.id}
                        onClick={async () => {
                          setProcessingSchoolId(acc.id);
                          try {
                            await onActivatePro(acc.id);
                            setMasterFeedback(
                              `Mode Pro untuk ${acc.schoolName} berhasil diaktifkan selama 1 bulan.`
                            );
                          } finally {
                            setProcessingSchoolId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                      >
                        <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                        {st === 'active'
                          ? 'Perpanjang 1 Bulan'
                          : 'Aktifkan Mode Pro'}
                      </button>

                      {st === 'active' && (
                        <button
                          type="button"
                          data-testid={`deactivate-pro-btn-${acc.username}`}
                          disabled={processingSchoolId === acc.id}
                          onClick={async () => {
                            setProcessingSchoolId(acc.id);
                            try {
                              await onDeactivatePro(acc.id);
                              setMasterFeedback(
                                `Mode Pro untuk ${acc.schoolName} dinonaktifkan kembali ke Reguler.`
                              );
                            } finally {
                              setProcessingSchoolId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Nonaktifkan
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Proof Preview Dialog (Never uses window.open) */}
        {previewAccount && previewAccount.proPaymentProofDataUrl && (
          <div
            data-testid="pro-proof-preview-modal"
            role="dialog"
            aria-modal="true"
            aria-label={`Pratinjau Bukti Pembayaran ${previewAccount.schoolName}`}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <div
              className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
              onClick={() => setPreviewAccount(null)}
            />
            <div className="relative z-10 w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                    Bukti Pembayaran — {previewAccount.schoolName}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {previewAccount.proPaymentProofName || 'bukti-pembayaran'} ·{' '}
                    {formatBytesKb(previewAccount.proPaymentProofSizeBytes)} ·{' '}
                    {previewAccount.proPaymentMethod || 'Transfer'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewAccount(null)}
                  aria-label="Tutup pratinjau bukti pembayaran"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex-1 overflow-auto p-5 bg-slate-100 dark:bg-slate-950 flex items-center justify-center">
                {previewAccount.proPaymentProofMime === 'application/pdf' ||
                previewAccount.proPaymentProofDataUrl.startsWith(
                  'data:application/pdf'
                ) ? (
                  <iframe
                    title={`Pratinjau PDF ${previewAccount.schoolName}`}
                    src={previewAccount.proPaymentProofDataUrl}
                    className="w-full h-[60vh] rounded-lg border border-slate-300 dark:border-slate-700 bg-white"
                  />
                ) : (
                  <img
                    src={previewAccount.proPaymentProofDataUrl}
                    alt={`Bukti pembayaran ${previewAccount.schoolName}`}
                    className="max-h-[62vh] w-auto object-contain rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm"
                  />
                )}
              </div>

              <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900">
                <a
                  href={previewAccount.proPaymentProofDataUrl}
                  download={
                    previewAccount.proPaymentProofName ||
                    `bukti-pro-${previewAccount.username}`
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Unduh File Bukti
                </a>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewAccount(null)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    Tutup
                  </button>
                  <button
                    type="button"
                    data-testid="modal-activate-pro-btn"
                    onClick={async () => {
                      const targetId = previewAccount.id;
                      const targetName = previewAccount.schoolName;
                      await onActivatePro(targetId);
                      setMasterFeedback(
                        `Mode Pro untuk ${targetName} berhasil diaktifkan selama 1 bulan.`
                      );
                      setPreviewAccount(null);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                    Aktifkan Mode Pro
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==========================
  // SCHOOL ADMIN VIEW
  // ==========================
  return (
    <div className="space-y-5" data-testid="school-pro-panel">
      {/* Tier Status Banner */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`h-12 w-12 rounded-xl border flex items-center justify-center shrink-0 ${
                schoolIsProActive
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800'
                  : schoolProStatus === 'pending'
                  ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800'
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
              }`}
            >
              {schoolIsProActive ? (
                <Crown
                  className="h-6 w-6 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
              ) : schoolProStatus === 'pending' ? (
                <Clock
                  className="h-6 w-6 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
              ) : (
                <Lock
                  className="h-6 w-6 text-slate-600 dark:text-slate-400"
                  aria-hidden="true"
                />
              )}
            </div>

            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Status Paket Sekolah Anda
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                {schoolIsProActive
                  ? 'Mode Pro Aktif'
                  : schoolProStatus === 'pending'
                  ? 'Menunggu Verifikasi Master Admin'
                  : schoolProStatus === 'expired'
                  ? 'Mode Pro Berakhir — Kembali ke Mode Reguler'
                  : 'Mode Reguler (Gratis)'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
                {schoolIsProActive ? (
                  <>
                    Seluruh 13 fitur Pro terbuka hingga{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {formatDateTimeId(currentSchoolAccount?.proExpiresAt)}
                    </strong>{' '}
                    ({remainingDays} hari tersisa). Setelah masa aktif 1 bulan selesai, akun otomatis kembali ke Mode Reguler.
                  </>
                ) : schoolProStatus === 'pending' ? (
                  <>
                    Bukti pembayaran Anda (
                    <span className="font-medium">
                      {currentSchoolAccount?.proPaymentProofName || 'terlampir'}
                    </span>
                    ) sudah diterima pada{' '}
                    {formatDateTimeId(currentSchoolAccount?.proRequestedAt)}. Master Admin akan mengaktifkan Mode Pro selama 1 bulan.
                  </>
                ) : schoolProStatus === 'expired' ? (
                  <>
                    Masa aktif Mode Pro Anda berakhir pada{' '}
                    {formatDateTimeId(currentSchoolAccount?.proExpiresAt)}. Unggah kembali bukti pembayaran untuk mengaktifkan Mode Pro selama 1 bulan berikutnya.
                  </>
                ) : (
                  'Mode Reguler mendukung jadwal harian dasar dan bel otomatis standar. Aktifkan Mode Pro untuk membuka seluruh 13 fitur lanjutan selama 1 bulan.'
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSyncing}
            onClick={onRefreshRegistry}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Cek Status Terbaru
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Payment Methods & Proof Upload */}
        <div className="xl:col-span-7 space-y-5">
          {/* Payment Methods */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Metode Pembayaran Mode Pro
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Pilih metode pembayaran yang tersedia untuk berlangganan Mode Pro selama 1 bulan.
                </p>
              </div>
              <span className="text-xs font-bold text-amber-700 dark:text-amber-300 tabular-nums whitespace-nowrap shrink-0">
                Rp 75.000 / Bulan
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {PRO_PAYMENT_METHODS.map((method) => {
                const active = selectedMethodId === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => setSelectedMethodId(method.id)}
                    className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-blue-600 dark:border-sky-400 bg-blue-50/70 dark:bg-sky-950/30'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {method.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      {method.provider}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedMethod.provider}
                  </div>
                  <div className="text-base font-mono font-bold text-slate-900 dark:text-white mt-0.5">
                    {selectedMethod.accountNumber}
                  </div>
                  <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    A.n. {selectedMethod.accountName} · {selectedMethod.priceLabel}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    handleCopyAccount(
                      selectedMethod.id,
                      selectedMethod.accountNumber
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                >
                  {copiedId === selectedMethod.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      Disalin
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Salin Nomor
                    </>
                  )}
                </button>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {selectedMethod.notes}
              </p>
            </div>
          </section>

          {/* Upload Bukti Pembayaran Mode Pro */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
            <form onSubmit={handleSubmitProofForm} className="space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Upload Bukti Pembayaran Mode Pro
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Format diterima: <strong>JPEG, PNG, atau PDF</strong> dengan ukuran maksimal{' '}
                  <strong>300 KB</strong>.
                </p>
              </div>

              <label className="block rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/50 p-5 text-center hover:border-blue-500 dark:hover:border-sky-400 transition-colors cursor-pointer">
                <input
                  type="file"
                  data-testid="pro-proof-file-input"
                  accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                  onChange={handleProofFileChange}
                  className="sr-only"
                />
                <Upload
                  className="h-6 w-6 text-blue-700 dark:text-sky-400 mx-auto"
                  aria-hidden="true"
                />
                <div className="mt-2 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {draftProof
                    ? `File dipilih: ${draftProof.name} (${formatBytesKb(
                        draftProof.sizeBytes
                      )})`
                    : 'Klik untuk memilih file bukti pembayaran (JPEG / PNG / PDF, maks. 300 KB)'}
                </div>
                <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  File akan dikirim ke Master Admin untuk pratinjau dan aktivasi Mode Pro
                </div>
              </label>

              {uploadError && (
                <div
                  data-testid="pro-proof-error"
                  role="alert"
                  className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{uploadError}</span>
                </div>
              )}

              {submitFeedback && (
                <div
                  data-testid="pro-proof-success"
                  className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{submitFeedback}</span>
                </div>
              )}

              {/* Draft Preview */}
              {draftProof && (
                <div
                  data-testid="pro-draft-preview"
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 p-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {draftProof.mime === 'application/pdf' ? (
                      <div className="h-12 w-12 rounded-lg bg-rose-100 dark:bg-rose-950/60 flex items-center justify-center shrink-0">
                        <FileText
                          className="h-6 w-6 text-rose-600 dark:text-rose-400"
                          aria-hidden="true"
                        />
                      </div>
                    ) : (
                      <img
                        src={draftProof.dataUrl}
                        alt="Pratinjau bukti pembayaran"
                        className="h-12 w-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {draftProof.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {draftProof.mime} · {formatBytesKb(draftProof.sizeBytes)}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDraftProof(null)}
                    aria-label="Hapus file bukti terpilih"
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )}

              <div>
                <label
                  htmlFor="pro-payment-note"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Catatan Pembayaran (Opsional)
                </label>
                <input
                  id="pro-payment-note"
                  type="text"
                  value={paymentNote}
                  onChange={(e) => setPaymentNote(e.target.value)}
                  maxLength={160}
                  placeholder="Contoh: Transfer a.n. Bendahara SMA N 1 jam 09:15"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                data-testid="submit-pro-proof-btn"
                disabled={isSubmitting || !draftProof}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer"
              >
                <Crown className="h-4 w-4" aria-hidden="true" />
                {isSubmitting
                  ? 'Mengirim Bukti...'
                  : 'Kirim Bukti Pembayaran Mode Pro'}
              </button>
            </form>
          </section>
        </div>

        {/* Right: 13 Features Comparison */}
        <section className="xl:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck
              className="h-5 w-5 text-blue-700 dark:text-sky-400"
              aria-hidden="true"
            />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Daftar 13 Fitur Eksklusif Mode Pro
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {schoolIsProActive
                  ? 'Seluruh fitur di bawah ini aktif pada akun sekolah Anda.'
                  : 'Di Mode Reguler fitur ini tampil dengan ikon gembok dan terbuka otomatis setelah Pro aktif.'}
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {PRO_FEATURE_CATALOG.map((item) => (
              <div key={item.number} className="py-2.5 flex items-start gap-2.5">
                <div className="mt-0.5 shrink-0">
                  {schoolIsProActive ? (
                    <CheckCircle2
                      className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <Lock
                      className="h-4 w-4 text-amber-600 dark:text-amber-400"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {item.number}. {item.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {item.detail}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
