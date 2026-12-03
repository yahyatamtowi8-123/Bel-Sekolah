import { Volume2, CheckCircle2 } from 'lucide-react';

interface AudioUnlockBannerProps {
  unlocked: boolean;
  onUnlock: () => void;
}

export function AudioUnlockBanner({ unlocked, onUnlock }: AudioUnlockBannerProps) {
  if (unlocked) {
    return null;
  }

  return (
    <section
      aria-label="Aktivasi Sistem Audio"
      className="rounded-xl border border-amber-200 bg-amber-50 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3.5">
        <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-800 border border-amber-200">
          <Volume2 className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Izin Audio Browser Belum Diaktifkan
          </h2>
          <p className="mt-1 text-sm text-slate-700 max-w-2xl leading-relaxed">
            Browser memblokir pemutaran otomatis AudioContext dan Text-to-Speech sebelum ada interaksi pengguna. Klik tombol di samping agar bel otomatis berbunyi tepat waktu sesuai jadwal.
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onUnlock}
        className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
        Aktifkan Sistem Audio Bel
      </button>
    </section>
  );
}
