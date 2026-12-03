import { Bell, LogOut, ShieldCheck } from 'lucide-react';

interface AuthLoadingOverlayProps {
  mode: 'login' | 'logout';
  schoolName?: string;
}

export function AuthLoadingOverlay({
  mode,
  schoolName,
}: AuthLoadingOverlayProps) {
  const isLogin = mode === 'login';

  return (
    <div
      data-testid="auth-loading-overlay"
      data-mode={mode}
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-[#060A14]/95 backdrop-blur-md text-white px-6"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 40%, rgba(37, 99, 235, 0.28), transparent 60%)',
      }}
    >
      <div className="max-w-sm w-full text-center space-y-6">
        <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
          <span
            className={`absolute inset-0 rounded-2xl border animate-ping ${
              isLogin ? 'border-sky-400/50' : 'border-amber-400/40'
            }`}
            style={{ animationDuration: '1.2s' }}
            aria-hidden="true"
          />
          <div className="relative h-20 w-20 rounded-2xl border border-white/15 bg-slate-900 shadow-2xl flex items-center justify-center">
            {isLogin ? (
              <Bell
                className="h-9 w-9 text-sky-400 animate-bounce"
                style={{ animationDuration: '0.9s' }}
                aria-hidden="true"
              />
            ) : (
              <LogOut
                className="h-9 w-9 text-amber-400 animate-pulse"
                aria-hidden="true"
              />
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-sky-400">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isLogin ? 'Autentikasi Berhasil' : 'Menutup Sesi'}</span>
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            {isLogin
              ? `Membuka Ruang Kerja ${schoolName || 'Sekolah'}...`
              : 'Menyimpan Data & Keluar...'}
          </h2>
          <p className="text-xs text-slate-400">
            {isLogin
              ? 'Mengaktifkan sistem audio bel otomatis, jadwal, dan sinkronisasi database.'
              : 'Mengamankan konfigurasi lokal dan membersihkan sesi aktif.'}
          </p>
        </div>

        <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 animate-pulse ${
              isLogin ? 'bg-sky-500 w-4/5' : 'bg-amber-400 w-3/4'
            }`}
          />
        </div>
      </div>
    </div>
  );
}
