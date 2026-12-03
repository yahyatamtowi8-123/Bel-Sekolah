import {
  AlertTriangle,
  BellRing,
  Coffee,
  DoorOpen,
  LogOut,
  Users,
} from 'lucide-react';
import { QUICK_TRIGGER_PRESETS } from '../data/defaultSchedules';
import type {
  AudioSettings,
  PlaybackRequest,
  QuickTriggerPreset,
} from '../types/bell';
import {
  CHIME_PRESET_LABELS,
  VOICE_CHARACTER_META,
} from '../utils/categoryMeta';

interface QuickTriggersPanelProps {
  isPlaying: boolean;
  audioSettings: AudioSettings;
  onTrigger: (request: PlaybackRequest) => void;
}

function getPresetIcon(category: QuickTriggerPreset['category']) {
  switch (category) {
    case 'masuk':
      return <DoorOpen className="h-4 w-4 text-emerald-700" aria-hidden="true" />;
    case 'istirahat':
      return <Coffee className="h-4 w-4 text-amber-700" aria-hidden="true" />;
    case 'pulang':
      return <LogOut className="h-4 w-4 text-blue-700" aria-hidden="true" />;
    case 'rapat':
      return <Users className="h-4 w-4 text-indigo-700" aria-hidden="true" />;
    case 'darurat':
      return <AlertTriangle className="h-4 w-4 text-red-700" aria-hidden="true" />;
    default:
      return <BellRing className="h-4 w-4 text-slate-700" aria-hidden="true" />;
  }
}

export function QuickTriggersPanel({
  isPlaying,
  audioSettings,
  onTrigger,
}: QuickTriggersPanelProps) {
  const activeChimeName =
    CHIME_PRESET_LABELS[audioSettings.openingChime]?.split(' (')[0] ??
    audioSettings.openingChime;
  const activeCharName =
    VOICE_CHARACTER_META[audioSettings.voiceCharacter ?? 'energik_pagi']?.label ??
    'Kustom';

  return (
    <section
      aria-label="Bel Manual dan Darurat"
      className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Bel Manual & Darurat (Quick Trigger)
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Mengikuti pengaturan audio aktif:{' '}
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {activeChimeName}
            </span>{' '}
            · Karakter{' '}
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {activeCharName}
            </span>
            .
          </p>
        </div>
        {isPlaying && (
          <span className="text-xs font-medium text-blue-700 dark:text-sky-400">
            Menekan tombol lain akan mengganti audio yang sedang berjalan
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        {QUICK_TRIGGER_PRESETS.map((preset) => {
          const isEmergency = preset.category === 'darurat';
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() =>
                onTrigger({
                  title: preset.label,
                  source: 'manual',
                  textId: preset.textId,
                  textEn: preset.textEn,
                })
              }
              className={`group text-left rounded-lg border p-3.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${
                isEmergency
                  ? 'border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/40 hover:bg-red-100/80 dark:hover:bg-red-950/70 focus-visible:outline-red-600'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-700 focus-visible:outline-blue-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-sm font-semibold whitespace-nowrap truncate ${
                    isEmergency
                      ? 'text-red-900 dark:text-red-200'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {preset.label}
                </span>
                {getPresetIcon(preset.category)}
              </div>
              <p
                className={`mt-1 text-xs leading-snug line-clamp-2 ${
                  isEmergency
                    ? 'text-red-800 dark:text-red-300'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {preset.description}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
