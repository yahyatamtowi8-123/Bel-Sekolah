import {
  Clock,
  Languages,
  Maximize2,
  Volume2,
  CalendarDays,
} from 'lucide-react';
import type {
  BellChimeScope,
  LanguageMode,
  PlaybackStage,
  ScheduleProfileId,
  SessionStatusSummary,
} from '../types/bell';
import {
  formatClock24,
  formatCountdown,
  formatDateId,
} from '../utils/scheduleLogic';
import { CATEGORY_META, SCHEDULE_PROFILE_META } from '../utils/categoryMeta';
import { AudioVisualizer } from './AudioVisualizer';

interface ClockAndStatusPanelProps {
  now: Date;
  status: SessionStatusSummary;
  activeProfile: ScheduleProfileId;
  masterEnabled: boolean;
  playbackStage: PlaybackStage;
  playbackTitle: string;
  languageMode: LanguageMode;
  bellSoundMuted?: boolean;
  voiceAnnouncementMuted?: boolean;
  bellChimeScope?: BellChimeScope;
  onEnterFullscreenDisplay?: () => void;
}

interface PipelineStepInfo {
  id: string;
  number: string;
  label: string;
  active: boolean;
  completed: boolean;
  disabled?: boolean;
}

function getPipelineSteps(
  stage: PlaybackStage,
  languageMode: LanguageMode,
  bellSoundMuted: boolean,
  voiceAnnouncementMuted: boolean,
  bellChimeScope: BellChimeScope
): PipelineStepInfo[] {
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

export function ClockAndStatusPanel({
  now,
  status,
  activeProfile,
  masterEnabled,
  playbackStage,
  playbackTitle,
  languageMode,
  bellSoundMuted = false,
  voiceAnnouncementMuted = false,
  bellChimeScope = 'opening_and_closing',
  onEnterFullscreenDisplay,
}: ClockAndStatusPanelProps) {
  const isPlaying = playbackStage !== 'idle';
  const pipelineSteps = getPipelineSteps(
    playbackStage,
    languageMode,
    bellSoundMuted,
    voiceAnnouncementMuted,
    bellChimeScope
  );
  const profileLabel = SCHEDULE_PROFILE_META[activeProfile].label;

  return (
    <section
      aria-label="Jam Real-Time dan Status Sesi Aktif"
      className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
    >
      {/* Hardware-inspired Dark Precision Clock Instrument */}
      <div className="lg:col-span-5 rounded-xl bg-slate-900 text-white border border-slate-800 p-6 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
            <CalendarDays className="h-4 w-4 text-slate-400" aria-hidden="true" />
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
              ? 'Mode Libur'
              : masterEnabled
              ? 'Otomatis Aktif'
              : 'Otomatis Nonaktif'}
          </span>
        </div>

        <div className="my-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div
              data-testid="digital-clock"
              className="font-mono tabular-nums text-4xl sm:text-6xl font-bold tracking-tight text-white"
            >
              {formatClock24(now)}
            </div>
            <p className="mt-2 text-xs text-slate-400">
              Waktu Standar 24 Jam · Profil {profileLabel}
            </p>
          </div>
          {onEnterFullscreenDisplay && (
            <button
              type="button"
              onClick={onEnterFullscreenDisplay}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500/20 border border-sky-400/35 px-3 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              Layar Penuh
            </button>
          )}
        </div>

        <div className="pt-4 border-t border-slate-800 flex items-center justify-between gap-4">
          <div>
            <div className="text-xs text-slate-400">Hitung Mundur Sesi Berikutnya</div>
            <div
              data-testid="next-countdown"
              className="mt-0.5 font-mono tabular-nums text-2xl font-semibold text-blue-400"
            >
              {formatCountdown(status.secondsToNext)}
            </div>
          </div>
          {activeProfile === 'libur' ? (
            <div className="text-right text-xs text-slate-400">
              Jadwal otomatis dijeda (Mode Libur)
            </div>
          ) : status.nextSession ? (
            <div className="text-right">
              <div className="text-xs text-slate-400">Jadwal Berikutnya</div>
              <div className="mt-0.5 text-sm font-semibold text-white">
                <span className="font-mono tabular-nums text-blue-300">
                  {status.nextSession.time}
                </span>{' '}
                · {status.nextSession.name}
              </div>
            </div>
          ) : (
            <div className="text-right text-xs text-slate-400">
              {status.isWeekendSunday
                ? 'Hari Minggu (Libur)'
                : 'Tidak ada sesi tersisa hari ini'}
            </div>
          )}
        </div>
      </div>

      {/* Active Session Banner & 4-Stage Audio Queue Pipeline */}
      <div className="lg:col-span-7 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between gap-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span>Status Sesi Berjalan</span>
              {status.activeSession && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`font-semibold ${
                      CATEGORY_META[status.activeSession.category].textClass
                    }`}
                  >
                    {CATEGORY_META[status.activeSession.category].label}
                  </span>
                </>
              )}
            </div>

            {activeProfile === 'libur' ? (
              <div className="mt-1.5">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  Mode Libur (Senyap) Aktif
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Seluruh bel terjadwal sedang dijeda tanpa menghapus jadwal Anda. Bel manual dan pengumuman langsung tetap dapat digunakan.
                </p>
              </div>
            ) : status.isWeekendSunday ? (
              <h2 className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white">
                Hari Minggu — Tidak Ada Jadwal Sekolah
              </h2>
            ) : status.activeSession ? (
              <div className="mt-1.5">
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white truncate">
                  {status.activeSession.name}
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                  Dimulai pukul{' '}
                  <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                    {status.activeSession.time}
                  </span>{' '}
                  · {status.activeSession.textId}
                </p>
              </div>
            ) : (
              <div className="mt-1.5">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  Menunggu Sesi Pertama Hari Ini
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {status.nextSession
                    ? `Sesi pertama (${status.nextSession.name}) akan berbunyi pada pukul ${status.nextSession.time}.`
                    : 'Belum ada jadwal aktif untuk hari ini.'}
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-col items-start sm:items-end gap-1 shrink-0">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {isPlaying ? 'Output Audio Aktif' : 'Monitor Spektrum'}
            </span>
            <AudioVisualizer stage={playbackStage} />
          </div>
        </div>

        {/* 4-Stage Sequential Audio Indicator */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <Volume2 className="h-4 w-4 text-blue-700 dark:text-sky-400" aria-hidden="true" />
              <span>
                {isPlaying
                  ? `Sedang Memutar: ${playbackTitle}`
                  : 'Alur Antrean Audio Berurutan'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <Languages className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {languageMode === 'bilingual'
                  ? 'Mode Dwibahasa (ID → EN)'
                  : languageMode === 'id_only'
                  ? 'Mode Indonesia Saja'
                  : 'Mode Inggris Saja'}
              </span>
            </div>
          </div>

          <div
            data-testid="audio-pipeline"
            data-stage={playbackStage}
            className="grid grid-cols-2 sm:grid-cols-4 gap-2"
          >
            {pipelineSteps.map((step) => {
              let stateStyle =
                'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-600 dark:text-slate-300';
              if (step.disabled) {
                stateStyle =
                  'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 text-slate-400 dark:text-slate-600 opacity-60';
              } else if (step.active) {
                stateStyle =
                  'border-blue-600 dark:border-sky-400 bg-blue-700 dark:bg-sky-500 text-white dark:text-slate-950 shadow-sm';
              } else if (step.completed) {
                stateStyle =
                  'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300';
              }

              return (
                <div
                  key={step.id}
                  data-active={step.active ? 'true' : 'false'}
                  className={`rounded-lg border px-2.5 py-2.5 transition-colors flex items-center gap-1.5 min-w-0 ${stateStyle}`}
                >
                  <span
                    className={`font-mono tabular-nums text-xs font-bold shrink-0 ${
                      step.active
                        ? 'text-blue-100 dark:text-slate-900'
                        : step.completed
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {step.number}.
                  </span>
                  <span className="text-xs font-semibold truncate">
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
