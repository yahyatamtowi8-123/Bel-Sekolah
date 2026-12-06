import { CheckCircle2, Clock, Crown, Sparkles, X } from 'lucide-react';
import { PRO_TRIAL_DAYS } from '../utils/proTierLogic';

interface ProTrialOfferModalProps {
  open: boolean;
  schoolName: string;
  claiming?: boolean;
  onClaimTrial: () => Promise<void> | void;
  onDismiss: () => void;
}

export function ProTrialOfferModal({
  open,
  schoolName,
  claiming = false,
  onClaimTrial,
  onDismiss,
}: ProTrialOfferModalProps) {
  if (!open) return null;

  return (
    <div
      data-testid="pro-trial-offer-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pro-trial-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs"
        onClick={onDismiss}
      />

      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="bg-gradient-to-r from-amber-500/15 via-blue-500/10 to-emerald-500/15 dark:from-amber-500/20 dark:via-sky-500/10 dark:to-emerald-500/15 px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700 flex items-center justify-center shrink-0">
              <Crown className="h-5 w-5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                Selamat Datang Akun Baru
              </div>
              <h2
                id="pro-trial-modal-title"
                className="text-base sm:text-lg font-bold text-slate-900 dark:text-white"
              >
                Klaim Demo Gratis Mode Pro {PRO_TRIAL_DAYS} Hari
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Tutup penawaran demo Mode Pro"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            Pendaftaran akun sekolah{' '}
            <strong className="text-slate-900 dark:text-white">{schoolName}</strong>{' '}
            telah diverifikasi. Anda berhak menikmati seluruh{' '}
            <strong className="text-amber-700 dark:text-amber-300">
              13 fitur eksklusif Mode Pro gratis selama 1 minggu ({PRO_TRIAL_DAYS} hari)
            </strong>
            .
          </p>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-2.5 text-xs text-slate-700 dark:text-slate-300">
            <div className="flex items-start gap-2">
              <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Buka Studio Siaran Langsung, Mode Ujian/Ramadhan, Dwibahasa (ID+EN), Komposer Nada Bel, Unggah MP3 Pembuka, Tema Gelap, dan Edit Identitas & Logo Sekolah.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <Clock className="h-4 w-4 text-blue-600 dark:text-sky-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Masa uji coba berlaku tepat <strong>7 hari</strong> sejak Anda klik aktivasi, lalu akun otomatis kembali ke <strong>Mode Reguler</strong> tanpa biaya tersembunyi.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Konfirmasi terlebih dahulu jika ingin langsung menggunakan Demo Mode Pro sekarang.
              </span>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 dark:bg-slate-950/70 border-t border-slate-200 dark:border-slate-800 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
          <button
            type="button"
            data-testid="dismiss-pro-trial-btn"
            disabled={claiming}
            onClick={onDismiss}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Nanti Saja (Tetap Reguler)
          </button>

          <button
            type="button"
            data-testid="claim-pro-trial-btn"
            disabled={claiming}
            onClick={() => void onClaimTrial()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 px-5 py-2 text-xs sm:text-sm font-bold text-white transition-colors cursor-pointer disabled:opacity-60"
          >
            <Crown className="h-4 w-4" aria-hidden="true" />
            {claiming
              ? 'Mengaktifkan Demo Pro...'
              : 'Aktifkan Demo Pro 7 Hari Gratis'}
          </button>
        </div>
      </div>
    </div>
  );
}
