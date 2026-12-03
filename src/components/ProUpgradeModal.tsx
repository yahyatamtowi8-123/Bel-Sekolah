import { Crown, Lock, X } from 'lucide-react';

interface ProUpgradeModalProps {
  featureName: string | null;
  onClose: () => void;
  onGoToProMenu: () => void;
}

export function ProUpgradeModal({
  featureName,
  onClose,
  onGoToProMenu,
}: ProUpgradeModalProps) {
  if (!featureName) return null;

  return (
    <div
      data-testid="pro-upgrade-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Fitur Khusus Mode Pro"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-amber-300/60 dark:border-amber-500/30 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-amber-100 dark:bg-amber-950/70 border border-amber-200 dark:border-amber-800 flex items-center justify-center shrink-0">
              <Crown
                className="h-5 w-5 text-amber-700 dark:text-amber-400"
                aria-hidden="true"
              />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Fitur Terkunci — Mode Pro
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tersedia setelah aktivasi Mode Pro oleh Master Admin
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog Mode Pro"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{featureName}</span>
          </div>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Akun sekolah Anda saat ini menggunakan <strong>Mode Reguler</strong>. Untuk membuka akses penuh fitur ini beserta seluruh 13 fitur Pro selama 1 bulan, kirimkan bukti pembayaran pada menu <strong>Mode Pro</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
          >
            Tetap di Mode Reguler
          </button>
          <button
            type="button"
            data-testid="pro-modal-goto-menu-btn"
            onClick={() => {
              onClose();
              onGoToProMenu();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <Crown className="h-3.5 w-3.5" aria-hidden="true" />
            Buka Menu Mode Pro
          </button>
        </div>
      </div>
    </div>
  );
}
