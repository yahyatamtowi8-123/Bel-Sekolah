import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  BellOff,
  CalendarDays,
  Clock,
  Coffee,
  DoorOpen,
  Languages,
  Lock,
  LogOut,
  Maximize2,
  Minimize2,
  Power,
  Radio,
  Square,
  Users,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { QUICK_TRIGGER_PRESETS } from '../data/defaultSchedules';
import type {
  BellChimeScope,
  LanguageMode,
  PlaybackRequest,
  PlaybackStage,
  ScheduleItem,
  ScheduleProfileId,
  SchoolIdentity,
  SessionStatusSummary,
  VoiceCharacterPresetId,
} from '../types/bell';
import {
  CATEGORY_META,
  SCHEDULE_PROFILE_META,
  VOICE_CHARACTER_META,
} from '../utils/categoryMeta';
import {
  DEFAULT_BELL_LOGO_URL,
  isQuickTriggerLocked,
} from '../utils/proTierLogic';
import {
  formatClock24,
  formatCountdown,
  formatDateId,
  parseTimeToSeconds,
} from '../utils/scheduleLogic';
import { AudioVisualizer } from './AudioVisualizer';

interface BelDisplayViewProps {
  now: Date;
  identity: SchoolIdentity;
  status: SessionStatusSummary;
  todayItems: ScheduleItem[];
  activeProfile: ScheduleProfileId;
  masterEnabled: boolean;
  bellSoundMuted?: boolean;
  voiceAnnouncementMuted?: boolean;
  bellChimeScope?: BellChimeScope;
  isProActive: boolean;
  backgroundKeepaliveActive: boolean;
  isOnline: boolean;
  isFullscreen: boolean;
  playbackStage: PlaybackStage;
  playbackTitle: string;
  languageMode: LanguageMode;
  voiceCharacter: VoiceCharacterPresetId;
  onToggleMaster: () => void;
  onToggleBellMuted?: () => void;
  onToggleFullscreen: () => void;
  onExitDisplay: () => void;
  onStopAudio: () => void;
  onTriggerQuick: (request: PlaybackRequest) => void;
  onLockedFeature: (featureName: string) => void;
}

function getPipelineSteps(
  stage: PlaybackStage,
  languageMode: LanguageMode,
  bellSoundMuted: boolean,
  voiceAnnouncementMuted: boolean,
  bellChimeScope: BellChimeScope
) {
  const order: PlaybackStage[] = [
    'opening_chime',
    'pause_after_opening',
    'speech_id',
    'pause_between_languages',
    'speech_en',
    'pause_before_closing',
    'closing_chime',
  ];
  const currentIdx = stage === 'idle' ? -1 : order.indexOf(stage);
  const includeId =
    !voiceAnnouncementMuted &&
    (languageMode === 'bilingual' || languageMode === 'id_only');
  const includeEn =
    !voiceAnnouncementMuted &&
    (languageMode === 'bilingual' || languageMode === 'en_only');
  const openingDisabled = bellSoundMuted;
  const closingDisabled =
    bellSoundMuted || bellChimeScope === 'opening_only';

  return [
    {
      id: 'opening',
      number: '1',
      label: openingDisabled ? 'Bel Pembuka (Nonaktif)' : 'Bel Pembuka',
      active: stage === 'opening_chime' || stage === 'pause_after_opening',
      completed: currentIdx > 1,
      disabled: openingDisabled,
    },
    {
      id: 'id',
      number: '2',
      label:
        voiceAnnouncementMuted &&
        (languageMode === 'bilingual' || languageMode === 'id_only')
          ? 'Suara ID (Nonaktif)'
          : 'Suara ID',
      active: stage === 'speech_id' || stage === 'pause_between_languages',
      completed: currentIdx > 3,
      disabled: !includeId,
    },
    {
      id: 'en',
      number: '3',
      label:
        voiceAnnouncementMuted &&
        (languageMode === 'bilingual' || languageMode === 'en_only')
          ? 'Suara EN (Nonaktif)'
          : 'Suara EN',
      active: stage === 'speech_en' || stage === 'pause_before_closing',
      completed: currentIdx > 5,
      disabled: !includeEn,
    },
    {
      id: 'closing',
      number: '4',
      label: closingDisabled ? 'Bel Penutup (Nonaktif)' : 'Bel Penutup',
      active: stage === 'closing_chime',
      completed: false,
      disabled: closingDisabled,
    },
  ];
}

function getQuickIcon(id: string) {
  switch (id) {
    case 'masuk':
    case 'quick-masuk':
      return DoorOpen;
    case 'istirahat':
    case 'quick-istirahat':
      return Coffee;
    case 'pulang':
    case 'quick-pulang':
      return LogOut;
    case 'rapat':
    case 'quick-rapat':
      return Users;
    case 'evakuasi':
    case 'quick-evakuasi':
      return AlertTriangle;
    default:
      return Bell;
  }
}

export function BelDisplayView({
  now,
  identity,
  status,
  todayItems,
  activeProfile,
  masterEnabled,
  bellSoundMuted = false,
  voiceAnnouncementMuted = false,
  bellChimeScope = 'opening_and_closing',
  isProActive,
  backgroundKeepaliveActive,
  isOnline,
  isFullscreen,
  playbackStage,
  playbackTitle,
  languageMode,
  voiceCharacter,
  onToggleMaster,
  onToggleBellMuted,
  onToggleFullscreen,
  onExitDisplay,
  onStopAudio,
  onTriggerQuick,
  onLockedFeature,
}: BelDisplayViewProps) {
  const isPlaying = playbackStage !== 'idle';
  const pipelineSteps = getPipelineSteps(
    playbackStage,
    languageMode,
    bellSoundMuted,
    voiceAnnouncementMuted,
    bellChimeScope
  );
  const profileMeta = SCHEDULE_PROFILE_META[activeProfile];
  const charMeta = VOICE_CHARACTER_META[voiceCharacter];

  // Progress bar from activeSession -> nextSession
  let progressPercent = 0;
  if (status.activeSession && status.nextSession && status.secondsToNext !== null) {
    const startSec = parseTimeToSeconds(status.activeSession.time);
    const endSec = parseTimeToSeconds(status.nextSession.time);
    const span = Math.max(1, endSec - startSec);
    const elapsed = span - status.secondsToNext;
    progressPercent = Math.max(0, Math.min(100, Math.round((elapsed / span) * 100)));
  }

  const nowSec =
    now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const upcomingItems = todayItems
    .filter((item) => item.enabled && parseTimeToSeconds(item.time) > nowSec)
    .slice(0, 4);

  return (
    <div
      data-testid="bel-display-view"
      className="min-h-dvh w-full bg-[#060A14] text-slate-100 flex flex-col justify-between relative overflow-x-hidden"
      style={{
        backgroundImage:
          'radial-gradient(ellipse 80% 50% at 50% -10%, rgba(37, 99, 235, 0.22), transparent 65%), radial-gradient(circle at 85% 90%, rgba(16, 185, 129, 0.10), transparent 50%)',
      }}
    >
      {/* Top Bar */}
      <header className="border-b border-white/10 bg-[#080D1A]/80 backdrop-blur-md px-4 sm:px-8 py-3 sm:py-3.5 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
        {/* Zone 1: School Identity */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl border border-white/15 bg-slate-900/90 flex items-center justify-center overflow-hidden shrink-0">
            <img
              src={identity.logoDataUrl || DEFAULT_BELL_LOGO_URL}
              alt={`Logo ${identity.name}`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain p-1"
            />
          </div>
          <div className="min-w-0">
            <div className="text-sm sm:text-base font-bold text-white tracking-tight truncate">
              {identity.name}
            </div>
            <div className="text-[11px] sm:text-xs text-slate-400 truncate">
              Layar Utama Bel · Profil {profileMeta.label}
            </div>
          </div>
        </div>

        {/* Zone 2: Live Operational States */}
        <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-[11px] sm:text-xs font-medium">
          {!isOnline && (
            <span className="inline-flex items-center gap-1.5 text-amber-300 whitespace-nowrap">
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              Mode Offline
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1.5 whitespace-nowrap ${
              backgroundKeepaliveActive ? 'text-emerald-300' : 'text-slate-400'
            }`}
          >
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            {backgroundKeepaliveActive
              ? 'Latar Belakang Aktif'
              : 'Latar Belakang Siaga'}
          </span>
          <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
            Karakter: {charMeta.label}
          </span>
        </div>

        {/* Zone 3: Primary Controls */}
        <div className="flex items-center gap-2 max-w-full min-w-0 flex-wrap">
          {onToggleBellMuted && (
            <button
              type="button"
              data-testid="display-mute-bell-btn"
              aria-pressed={bellSoundMuted}
              onClick={onToggleBellMuted}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                bellSoundMuted
                  ? 'bg-amber-600 text-white hover:bg-amber-500'
                  : 'border border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
            >
              {bellSoundMuted ? (
                <>
                  <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Bel Nonaktif</span>
                </>
              ) : (
                <>
                  <VolumeX className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  <span className="sm:hidden">Bisukan Bel</span>
                  <span className="hidden sm:inline">Nonaktifkan Suara Bel</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            role="switch"
            aria-checked={masterEnabled}
            onClick={onToggleMaster}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              masterEnabled
                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                : 'bg-slate-800 text-slate-300 border border-white/10 hover:bg-slate-700'
            }`}
          >
            <Power className="h-3.5 w-3.5" aria-hidden="true" />
            {masterEnabled ? 'Otomatis ON' : 'Otomatis OFF'}
          </button>

          <button
            type="button"
            data-testid="global-fullscreen-btn"
            aria-pressed={isFullscreen}
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? 'Keluar Layar Penuh' : 'Masuk Layar Penuh'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {isFullscreen ? 'Keluar Fullscreen' : 'Layar Penuh'}
            </span>
          </button>

          <button
            type="button"
            onClick={onExitDisplay}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/30 bg-sky-500/15 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold text-sky-200 hover:bg-sky-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sm:hidden">Kembali</span>
            <span className="hidden sm:inline">Kembali ke Manajemen</span>
          </button>
        </div>
      </header>

      {/* Main Stage Body */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-5 sm:px-8 py-6 flex flex-col justify-center gap-6">
        {/* Top 12-Col Hero Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Giant Digital Clock & Countdown Instrument */}
          <section
            aria-label="Jam Digital Layar Utama"
            className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 sm:p-8 flex flex-col justify-between gap-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-300">
                <CalendarDays className="h-4 w-4 text-sky-400" aria-hidden="true" />
                <span>{formatDateId(now)}</span>
              </div>

              <span
                className={`text-xs font-semibold ${
                  activeProfile === 'libur'
                    ? 'text-slate-400'
                    : masterEnabled
                    ? 'text-emerald-400'
                    : 'text-amber-400'
                }`}
              >
                {activeProfile === 'libur'
                  ? 'Mode Libur (Senyap)'
                  : masterEnabled
                  ? 'Sistem Bel Otomatis Siaga'
                  : 'Sistem Otomatis Dijeda'}
              </span>
            </div>

            <div className="py-2">
              <div
                data-testid="display-digital-clock"
                className="font-mono tabular-nums text-5xl sm:text-7xl xl:text-8xl font-bold tracking-tight text-white leading-none"
              >
                {formatClock24(now)}
              </div>
              <p className="mt-3 text-xs sm:text-sm text-slate-400">
                Waktu Standar 24 Jam · {profileMeta.label}
              </p>
            </div>

            {/* Countdown & Progress */}
            <div className="space-y-3 pt-4 border-t border-white/10">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-400">
                    Hitung Mundur Menuju Bel Berikutnya
                  </div>
                  <div
                    data-testid="display-countdown"
                    className="mt-1 font-mono tabular-nums text-3xl sm:text-4xl font-bold text-sky-400"
                  >
                    {formatCountdown(status.secondsToNext)}
                  </div>
                </div>

                {activeProfile === 'libur' ? (
                  <div className="text-right text-xs text-slate-400">
                    Seluruh bel terjadwal sedang dijeda
                  </div>
                ) : status.nextSession ? (
                  <div className="text-right">
                    <div className="text-xs text-slate-400">Sesi Berikutnya</div>
                    <div className="mt-1 text-base sm:text-lg font-bold text-white">
                      <span className="font-mono tabular-nums text-sky-300">
                        {status.nextSession.time}
                      </span>{' '}
                      · {status.nextSession.name}
                    </div>
                  </div>
                ) : (
                  <div className="text-right text-xs text-slate-400">
                    {status.isWeekendSunday
                      ? 'Hari Minggu — Libur Sekolah'
                      : 'Seluruh jadwal hari ini telah selesai'}
                  </div>
                )}
              </div>

              <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-sky-500 transition-all duration-500"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </section>

          {/* Right Stage: Active Session + Live Audio Visualizer + 4-Stage Pipeline */}
          <section
            aria-label="Status Sesi dan Antrean Audio"
            className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#0B1222]/90 p-6 sm:p-7 flex flex-col justify-between gap-5"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
                  <Clock className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                  <span>Sesi Berjalan</span>
                  {status.activeSession && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-sky-300">
                        {CATEGORY_META[status.activeSession.category].label}
                      </span>
                    </>
                  )}
                </div>

                {isPlaying && (
                  <button
                    type="button"
                    onClick={onStopAudio}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                    Hentikan Audio
                  </button>
                )}
              </div>

              {activeProfile === 'libur' ? (
                <div>
                  <h2 className="text-xl font-bold text-white">
                    Mode Libur (Senyap) Aktif
                  </h2>
                  <p className="mt-1.5 text-xs sm:text-sm text-slate-400 leading-relaxed">
                    Bel otomatis dijeda sementara. Tombol manual & darurat di bawah tetap siap digunakan kapan saja.
                  </p>
                </div>
              ) : status.activeSession ? (
                <div>
                  <h2 className="text-2xl font-bold text-white leading-tight">
                    {status.activeSession.name}
                  </h2>
                  <p className="mt-2 text-xs sm:text-sm text-slate-300 leading-relaxed line-clamp-3">
                    {status.activeSession.textId}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-400 italic line-clamp-2">
                    {status.activeSession.textEn}
                  </p>
                </div>
              ) : (
                <div>
                  <h2 className="text-xl font-bold text-white">
                    {status.isWeekendSunday
                      ? 'Hari Minggu — Libur'
                      : 'Menunggu Sesi Pertama'}
                  </h2>
                  <p className="mt-1.5 text-xs sm:text-sm text-slate-400">
                    {status.nextSession
                      ? `Bel pertama dijadwalkan pada ${status.nextSession.time}.`
                      : 'Tidak ada jadwal tersisa hari ini.'}
                  </p>
                </div>
              )}
            </div>

            {/* Spectrum & 4-Stage Pipeline */}
            <div className="space-y-4 pt-4 border-t border-white/10">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-300 truncate">
                    {isPlaying
                      ? `Memutar: ${playbackTitle}`
                      : 'Spektrum & Antrean Audio'}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                    <Languages className="h-3 w-3" aria-hidden="true" />
                    <span>
                      {languageMode === 'bilingual'
                        ? 'Dwibahasa (ID → EN)'
                        : languageMode === 'id_only'
                        ? 'Indonesia Saja'
                        : 'Inggris Saja'}
                    </span>
                  </div>
                </div>

                <AudioVisualizer
                  stage={playbackStage}
                  variant="dark"
                  className="h-8 w-36 sm:w-44 shrink-0"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {pipelineSteps.map((step) => (
                  <div
                    key={step.id}
                    data-active={step.active ? 'true' : 'false'}
                    className={`rounded-lg border px-3 py-2.5 flex items-center gap-2 transition-colors ${
                      step.disabled
                        ? 'border-white/5 bg-white/[0.02] text-slate-600'
                        : step.active
                        ? 'border-sky-400 bg-sky-500 text-slate-950 font-bold'
                        : step.completed
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-white/10 bg-white/[0.04] text-slate-300'
                    }`}
                  >
                    <span className="font-mono tabular-nums text-xs font-bold shrink-0">
                      {step.number}.
                    </span>
                    <span className="text-xs font-semibold truncate">
                      {step.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* Bottom Dock: Quick Triggers & Today's Upcoming Agenda */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <section
            aria-label="Bel Manual Cepat Layar Utama"
            className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#0B1222]/85 p-5"
          >
            <div className="flex items-center justify-between gap-3 mb-3.5">
              <h2 className="text-sm font-bold text-white">
                Bel Manual & Darurat Instan
              </h2>
              <span className="text-xs text-slate-400">
                1-Klik Siaran Lengkap
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {QUICK_TRIGGER_PRESETS.map((preset) => {
                const Icon = getQuickIcon(preset.id);
                const isEmergency = preset.category === 'darurat';
                const locked = isQuickTriggerLocked(preset.id, isProActive);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      if (locked) {
                        onLockedFeature(`Bel Manual: ${preset.label}`);
                        return;
                      }
                      onTriggerQuick({
                        title: preset.label,
                        source: 'manual',
                        textId: preset.textId,
                        textEn: preset.textEn,
                      });
                    }}
                    className={`rounded-xl border p-3 text-left transition-colors cursor-pointer flex flex-col justify-between gap-2 last:col-span-2 sm:last:col-span-1 ${
                      locked
                        ? 'border-white/10 bg-white/[0.02] text-slate-400 opacity-80 hover:border-amber-400/50'
                        : isEmergency
                        ? 'border-red-500/40 bg-red-500/15 text-red-100 hover:bg-red-500/25'
                        : 'border-white/10 bg-white/[0.04] text-slate-100 hover:bg-white/[0.09] hover:border-sky-400/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <Icon
                        className={`h-4 w-4 ${
                          locked
                            ? 'text-slate-400'
                            : isEmergency
                            ? 'text-red-400'
                            : 'text-sky-400'
                        }`}
                        aria-hidden="true"
                      />
                      {locked && (
                        <Lock
                          className="h-3.5 w-3.5 text-amber-400"
                          aria-label="Fitur Mode Pro Terkunci"
                        />
                      )}
                    </div>
                    <span className="text-xs font-bold leading-snug">
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section
            aria-label="Agenda Bel Berikutnya Hari Ini"
            className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#0B1222]/85 p-5"
          >
            <div className="flex items-center justify-between gap-3 mb-3">
              <h2 className="text-sm font-bold text-white">
                Jadwal Terdekat Hari Ini
              </h2>
              <span className="text-xs text-slate-400">
                {upcomingItems.length} sesi tersisa
              </span>
            </div>

            {upcomingItems.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">
                Tidak ada jadwal bel berikutnya untuk hari ini.
              </p>
            ) : (
              <div className="divide-y divide-white/10">
                {upcomingItems.map((item) => (
                  <div
                    key={item.id}
                    className="py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono tabular-nums font-bold text-sky-300 shrink-0">
                        {item.time}
                      </span>
                      <span className="font-medium text-slate-200 truncate">
                        {item.name}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                      {CATEGORY_META[item.category].label}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
