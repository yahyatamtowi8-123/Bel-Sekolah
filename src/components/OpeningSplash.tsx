import { useEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';
import type { AudioSettings, ChimePresetId, SchoolIdentity } from '../types/bell';
import { audioEngine } from '../utils/audioEngine';
import { DEFAULT_BELL_LOGO_URL } from '../utils/proTierLogic';

interface OpeningSplashProps {
  identity: SchoolIdentity;
  audioSettings: AudioSettings;
  masterLogoDataUrl?: string | null;
  globalOpeningSound?: {
    preset: ChimePresetId;
    dataUrl: string | null;
    name?: string | null;
  };
  showAuthorCredit?: boolean;
  onFinish: (audioActivated: boolean) => void;
}

export function OpeningSplash({
  identity,
  audioSettings,
  masterLogoDataUrl,
  globalOpeningSound,
  showAuthorCredit = true,
  onFinish,
}: OpeningSplashProps) {
  const [progress, setProgress] = useState(14);
  const [chimeStarted, setChimeStarted] = useState(false);
  const [closing, setClosing] = useState(false);
  const finishedRef = useRef(false);
  const chimePlayedRef = useRef(false);

  const customSchoolLogo =
    identity.logoDataUrl && identity.logoDataUrl !== DEFAULT_BELL_LOGO_URL
      ? identity.logoDataUrl
      : null;
  const displayLogo = customSchoolLogo || masterLogoDataUrl || DEFAULT_BELL_LOGO_URL;
  const resolvedPreset: ChimePresetId =
    globalOpeningSound?.preset === 'custom' && globalOpeningSound.dataUrl
      ? 'custom'
      : globalOpeningSound?.preset || audioSettings.openingChime;
  const resolvedCustomUrl: string | null =
    globalOpeningSound?.preset === 'custom' && globalOpeningSound.dataUrl
      ? globalOpeningSound.dataUrl
      : resolvedPreset === 'custom'
      ? audioSettings.customOpeningAudioDataUrl
      : null;

  const finishSplash = (audioActivated: boolean) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    try {
      window.sessionStorage.setItem('bel_sekolah_splash_shown_v1', '1');
    } catch {
      // ignore
    }
    setClosing(true);
    window.setTimeout(() => {
      onFinish(audioActivated);
    }, 280);
  };

  useEffect(() => {
    try {
      window.sessionStorage.setItem('bel_sekolah_splash_shown_v1', '1');
    } catch {
      // ignore
    }
    const tryPlayOpeningBell = async () => {
      if (chimePlayedRef.current) return;
      try {
        const ok = await audioEngine.unlock();
        if (ok && !chimePlayedRef.current) {
          chimePlayedRef.current = true;
          try {
            window.sessionStorage.setItem(
              'bel_sekolah_opening_chime_played_v1',
              '1'
            );
          } catch {
            // ignore
          }
          if (!audioSettings.bellSoundMuted) {
            setChimeStarted(true);
            void audioEngine.playChimePreview(
              resolvedPreset,
              resolvedCustomUrl,
              audioSettings.bellVolume,
              resolvedPreset === 'custom_notes'
                ? audioSettings.customOpeningNotes
                : undefined
            );
          }
        }
      } catch {
        // Browser may require gesture before WebAudio resumes
      }
    };

    // Always attempt immediately on mount so allowed environments play automatically
    void tryPlayOpeningBell();

    const handleFirstGesture = () => {
      void tryPlayOpeningBell();
    };
    window.addEventListener('pointerdown', handleFirstGesture, {
      capture: true,
      passive: true,
    });
    window.addEventListener('keydown', handleFirstGesture, {
      capture: true,
      passive: true,
    });
    window.addEventListener('touchstart', handleFirstGesture, {
      capture: true,
      passive: true,
    });

    const start = Date.now();
    const duration = 2100;
    const interval = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.min(100, Math.round(14 + (elapsed / duration) * 86));
      setProgress(pct);
      if (pct >= 100) {
        window.clearInterval(interval);
        finishSplash(chimePlayedRef.current);
      }
    }, 55);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pointerdown', handleFirstGesture, true);
      window.removeEventListener('keydown', handleFirstGesture, true);
      window.removeEventListener('touchstart', handleFirstGesture, true);
    };
    // Run once on initial splash mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePlayAndEnter = async () => {
    const ok = await audioEngine.unlock();
    if (ok && !chimePlayedRef.current) {
      chimePlayedRef.current = true;
      try {
        window.sessionStorage.setItem(
          'bel_sekolah_opening_chime_played_v1',
          '1'
        );
      } catch {
        // ignore
      }
      if (!audioSettings.bellSoundMuted) {
        setChimeStarted(true);
        void audioEngine.playChimePreview(
          resolvedPreset,
          resolvedCustomUrl,
          audioSettings.bellVolume,
          resolvedPreset === 'custom_notes'
            ? audioSettings.customOpeningNotes
            : undefined
        );
      }
    }
    finishSplash(ok);
  };

  return (
    <div
      data-testid="opening-splash"
      role="dialog"
      aria-modal="true"
      aria-label="Memuat Aplikasi Bel Sekolah Otomatis"
      onClick={() => void handlePlayAndEnter()}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#060A14] text-white px-6 transition-opacity duration-300 cursor-pointer ${
        closing ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 35%, rgba(37, 99, 235, 0.28), transparent 60%)',
      }}
    >
      <div className="max-w-md w-full text-center space-y-6">
        <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
          <span
            className="absolute inset-0 rounded-2xl border border-sky-400/40 animate-ping"
            style={{ animationDuration: '1.8s' }}
            aria-hidden="true"
          />
          <div className="relative h-20 w-20 rounded-2xl border border-sky-400/40 bg-slate-900/90 shadow-xl flex items-center justify-center overflow-hidden">
            <img
              src={displayLogo || DEFAULT_BELL_LOGO_URL}
              alt={`Logo ${identity.name}`}
              data-testid="splash-brand-logo"
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain p-2"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold tracking-widest uppercase text-sky-400">
            {identity.name}
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Bel Sekolah Otomatis Dwibahasa
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            Mengaktifkan audio browser otomatis, jadwal bel, serta sinkronisasi database...
          </p>
        </div>

        <div className="space-y-2">
          <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-sky-500 transition-all duration-100"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-400">
            <span>
              {chimeStarted
                ? 'Memutar Nada Bel Pembuka...'
                : 'Menyiapkan Sistem Audio Otomatis...'}
            </span>
            <span>{progress}%</span>
          </div>
        </div>

        <div
          className="flex flex-wrap items-center justify-center gap-3 pt-1"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => void handlePlayAndEnter()}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-xs sm:text-sm font-bold text-slate-950 hover:bg-sky-400 transition-colors cursor-pointer"
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
            Putar Bel & Masuk Sekarang
          </button>
          <button
            type="button"
            onClick={() => {
              void audioEngine.unlock().then((ok) => finishSplash(ok));
            }}
            className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-300 hover:bg-white/10 transition-colors cursor-pointer"
          >
            Lewati
          </button>
        </div>

        {showAuthorCredit && (
          <div className="pt-4 text-[10.5px] sm:text-[11px] font-medium text-slate-500 whitespace-nowrap tracking-tight">
            Application Created By: Tamtowi Yahya
          </div>
        )}
      </div>
    </div>
  );
}
