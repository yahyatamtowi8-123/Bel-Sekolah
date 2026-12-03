import {
  AlertTriangle,
  BellRing,
  Coffee,
  DoorOpen,
  Lock,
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
import { isQuickTriggerLocked } from '../utils/proTierLogic';

interface QuickTriggersPanelProps {
  isPlaying: boolean;
  audioSettings: AudioSettings;
  isProActive: boolean;
  onTrigger: (request: PlaybackRequest) => void;
  onLockedFeature: (featureName: string) => void;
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
  isProActive,
  onTrigger,
  onLockedFeature,
}: QuickTriggersPanelProps) {
  const activeChimeName =
    CHIME_PRESET_LABELS[audioSettings.openingChime]?.split(' (')[0] ??
    audioSettings.openingChime;
  const activeCharName =
    VOICE_CHARACTER_META[audioSettings.voiceCharacter ?? 'natural_netral']?.label ??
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
          const locked = isQuickTriggerLocked(preset.id, isProActive);
          return (
            <button
              key={preset.id}
              type="button"
              data-testid={`quick-trigger-${preset.id}`}
              onClick={() => {
                if (locked) {
                  onLockedFeature(`Bel Manual: ${preset.label}`);
                  return;
                }
                onTrigger({
                  title: preset.label,
                  source: 'manual',
                  textId: preset.textId,
                  textEn: preset.textEn,
                });
              }}
              className={`group text-left rounded-lg border p-3.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${
                locked
                  ? 'border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-950/70 opacity-85 hover:border-amber-400 dark:hover:border-amber-600'
                  : isEmergency
                  ? 'border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/40 hover:bg-red-100/80 dark:hover:bg-red-950/70 focus-visible:outline-red-600'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-700 focus-visible:outline-blue-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-sm font-semibold whitespace-nowrap truncate ${
                    locked
                      ? 'text-slate-700 dark:text-slate-300'
                      : isEmergency
                      ? 'text-red-900 dark:text-red-200'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {preset.label}
                </span>
                <span className="inline-flex items-center gap-1 shrink-0">
                  {locked && (
                    <Lock
                      className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400"
                      aria-label="Terkunci Mode Pro"
                    />
                  )}
                  {getPresetIcon(preset.category)}
                </span>
              </div>
              <p
                className={`mt-1 text-xs leading-snug line-clamp-2 ${
                  locked
                    ? 'text-slate-500 dark:text-slate-400'
                    : isEmergency
                    ? 'text-red-800 dark:text-red-300'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {locked ? 'Khusus Mode Pro · Klik untuk membuka' : preset.description}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
