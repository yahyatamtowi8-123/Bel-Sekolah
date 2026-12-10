import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import {
  Activity,
  BellOff,
  BellRing,
  Crown,
  Languages,
  Lock,
  Mic,
  MicOff,
  Music,
  Play,
  Radio,
  RefreshCw,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AlertToneChannel,
  AlertToneItemConfig,
  AudioSettings,
  BellChimeScope,
  ChimePresetId,
  CustomBellNote,
  LanguageMode,
  PlaybackRequest,
  SpeechEnergyLevel,
  VoiceCharacterPresetId,
  VoiceGenderPreference,
} from '../types/bell';
import { audioEngine } from '../utils/audioEngine';
import {
  CHIME_PRESET_LABELS,
  SPEECH_ENERGY_META,
  VOICE_CHARACTER_META,
} from '../utils/categoryMeta';
import {
  isAdvancePingCustomLocked,
  isBilingualLanguageLocked,
  isIdVoiceSelectionLocked,
  isOpeningMp3Locked,
  isSpeechEnergyLocked,
  isVoiceCharacterLocked,
} from '../utils/proTierLogic';
import {
  formatPreBellAnnouncement,
  isEnglishVoiceLang,
  isIndonesianVoiceLang,
  PRE_BELL_CHIME_PRESETS,
  resolvePreBellSoundConfig,
} from '../utils/scheduleLogic';
import { DEFAULT_AUDIO_SETTINGS } from '../data/defaultSchedules';
import { translateIdToEn } from '../utils/idToEnTranslator';
import { CustomChimeEditor } from './CustomChimeEditor';
import { AlertTonesSettingsCard } from './AlertTonesSettingsCard';

export type AudioSubView =
  | 'karakter'
  | 'nada_bel'
  | 'voice_jeda'
  | 'otomasi_audio';

interface AudioSettingsPanelProps {
  activeSubMenu: AudioSubView;
  settings: AudioSettings;
  isProActive: boolean;
  onUpdateSettings: (next: AudioSettings) => void;
  onLockedFeature: (featureName: string) => void;
  onPreviewChime: (
    preset: ChimePresetId,
    customDataUrl: string | null,
    customNotes?: CustomBellNote[],
    volumeOverride?: number
  ) => void;
  onPreviewAlertTone?: (
    channel: AlertToneChannel,
    item: AlertToneItemConfig
  ) => void;
  onTestFullSequence: (request: PlaybackRequest) => void;
}

const CHIME_OPTIONS: ChimePresetId[] = [
  'westminster',
  'big_ben_full',
  'carillon_royal',
  'japanese_school',
  'chime_asc',
  'chime_desc',
  'chime_double',
  'chime_soft_triad',
  'marimba_warm',
  'crystal_arpeggio',
  'gong_nusantara',
  'fanfare_ceremony',
  'digital_beeps',
  'custom_notes',
  'custom',
];

const QUICK_SHOWCASE_CHIMES: ChimePresetId[] = [
  'westminster',
  'big_ben_full',
  'carillon_royal',
  'japanese_school',
  'marimba_warm',
  'crystal_arpeggio',
  'gong_nusantara',
  'fanfare_ceremony',
  'digital_beeps',
];

const VOICE_CHARACTER_ORDER: VoiceCharacterPresetId[] = [
  'energik_pagi',
  'tegas_berwibawa',
  'berita_profesional',
  'hangat_ramah',
  'upacara_khidmat',
  'natural_netral',
  'kustom',
];

const ENERGY_LEVELS: SpeechEnergyLevel[] = ['normal', 'bertenaga', 'ekspresif'];

export function AudioSettingsPanel({
  activeSubMenu,
  settings,
  isProActive,
  onUpdateSettings,
  onLockedFeature,
  onPreviewChime,
  onPreviewAlertTone,
  onTestFullSequence,
}: AudioSettingsPanelProps) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const loadVoices = useCallback(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    const list = window.speechSynthesis.getVoices();
    setVoices(list);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    loadVoices();
    const timers = [250, 900, 2200].map((ms) =>
      window.setTimeout(loadVoices, ms)
    );
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    };
  }, [loadVoices]);

  const idVoices = voices.filter((v) => isIndonesianVoiceLang(v.lang));
  const nonIdVoices = voices.filter((v) => !isIndonesianVoiceLang(v.lang));
  const enVoices = voices.filter((v) => isEnglishVoiceLang(v.lang));
  const nonEnVoices = voices.filter((v) => !isEnglishVoiceLang(v.lang));
  const hasSyncedIdFallback =
    Boolean(settings.preferredVoiceIdUri) &&
    !voices.some((v) => v.voiceURI === settings.preferredVoiceIdUri);
  const hasSyncedEnFallback =
    Boolean(settings.preferredVoiceEnUri) &&
    !voices.some((v) => v.voiceURI === settings.preferredVoiceEnUri);
  const bellMuted = Boolean(settings.bellSoundMuted);
  const voiceMuted = Boolean(settings.voiceAnnouncementMuted);
  const bellChimeScope: BellChimeScope =
    settings.bellChimeScope === 'opening_only'
      ? 'opening_only'
      : 'opening_and_closing';

  const [autoTranslatePreBell, setAutoTranslatePreBell] = useState(true);

  const handleAudioUpload = (
    target: 'opening' | 'closing' | 'pre_bell',
    e: ChangeEvent<HTMLInputElement>
  ) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 1.5 * 1024 * 1024) {
      setUploadError(
        'Ukuran file audio maksimal 1.5 MB agar dapat disimpan aman di browser.'
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      if (!result) return;
      if (target === 'opening') {
        onUpdateSettings({
          ...settings,
          openingChime: 'custom',
          customOpeningAudioDataUrl: result,
          customOpeningAudioName: file.name,
        });
      } else if (target === 'closing') {
        onUpdateSettings({
          ...settings,
          closingChime: 'custom',
          customClosingAudioDataUrl: result,
          customClosingAudioName: file.name,
        });
      } else {
        onUpdateSettings({
          ...settings,
          preBellChime: 'custom',
          customPreBellAudioDataUrl: result,
          customPreBellAudioName: file.name,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const matchClosingToOpening = () => {
    onUpdateSettings({
      ...settings,
      closingChime: settings.openingChime,
      customClosingAudioDataUrl:
        settings.openingChime === 'custom'
          ? settings.customOpeningAudioDataUrl
          : settings.customClosingAudioDataUrl,
      customClosingAudioName:
        settings.openingChime === 'custom'
          ? settings.customOpeningAudioName
          : settings.customClosingAudioName,
    });
  };

  const handleSelectCharacter = (presetId: VoiceCharacterPresetId) => {
    if (isVoiceCharacterLocked(presetId, isProActive)) {
      onLockedFeature(`Karakter Suara: ${VOICE_CHARACTER_META[presetId].label}`);
      return;
    }
    const meta = VOICE_CHARACTER_META[presetId];
    if (presetId === 'kustom') {
      onUpdateSettings({
        ...settings,
        voiceCharacter: 'kustom',
      });
      return;
    }
    onUpdateSettings({
      ...settings,
      voiceCharacter: presetId,
      speechRate: meta.rate,
      speechPitch: meta.pitch,
      speechEnergy: meta.energy,
    });
  };

  const activeCharacter = settings.voiceCharacter ?? 'natural_netral';
  const activeEnergy = settings.speechEnergy ?? 'normal';

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Pengaturan Audio, Variasi Bel & Karakter Suara
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Pilih variasi nada bel, sound Pra-Bel kustom, komposer not, pilih voice langsung dari perangkat Anda, atau nonaktifkan suara bel.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            data-testid="toggle-mute-bell-btn"
            aria-pressed={bellMuted}
            onClick={() =>
              onUpdateSettings({
                ...settings,
                bellSoundMuted: !bellMuted,
              })
            }
            className={`inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              bellMuted
                ? 'bg-amber-600 text-white hover:bg-amber-700'
                : 'border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            {bellMuted ? (
              <>
                <BellOff className="h-4 w-4" aria-hidden="true" />
                Suara Bel Nonaktif
              </>
            ) : (
              <>
                <VolumeX className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                Nonaktifkan Suara Bel
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="toggle-mute-voice-btn"
            aria-pressed={voiceMuted}
            onClick={() =>
              onUpdateSettings({
                ...settings,
                voiceAnnouncementMuted: !voiceMuted,
              })
            }
            className={`inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              voiceMuted
                ? 'bg-amber-600 text-white hover:bg-amber-700'
                : 'border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            {voiceMuted ? (
              <>
                <MicOff className="h-4 w-4" aria-hidden="true" />
                Suara Karakter Nonaktif
              </>
            ) : (
              <>
                <Mic className="h-4 w-4 text-blue-700 dark:text-sky-400" aria-hidden="true" />
                Nonaktifkan Suara Karakter
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              const charMeta = VOICE_CHARACTER_META[activeCharacter];
              onTestFullSequence({
                title: `Tes Audio · ${charMeta.label}`,
                source: 'preview',
                textId: charMeta.sampleId,
                textEn: charMeta.sampleEn,
              });
            }}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 dark:bg-sky-500 dark:text-slate-950 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-blue-800 dark:hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            Tes Karakter & Bel Lengkap
          </button>
        </div>
      </div>

      {/* Output Audio Mode & Bell Chime Scope Control Bar */}
      <section
        aria-label="Mode Output Audio dan Cakupan Bunyi Bel"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
      >
        <div className="lg:col-span-7 space-y-2">
          <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
            Mode Output Audio Siaran (Pilih Yang Aktif)
          </div>
          <div
            data-testid="audio-output-mode-group"
            role="group"
            aria-label="Pilih output audio aktif"
            className="grid grid-cols-1 sm:grid-cols-3 gap-2"
          >
            <button
              type="button"
              data-testid="audio-mode-both"
              aria-pressed={!bellMuted && !voiceMuted}
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  bellSoundMuted: false,
                  voiceAnnouncementMuted: false,
                })
              }
              className={`rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                !bellMuted && !voiceMuted
                  ? 'border-blue-600 dark:border-sky-400 bg-blue-50 dark:bg-sky-950/50 text-blue-900 dark:text-sky-200'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <div className="text-xs font-bold">Bel & Suara Karakter</div>
              <div className="text-[11px] opacity-80">Bunyi lengkap keduanya</div>
            </button>

            <button
              type="button"
              data-testid="audio-mode-bell-only"
              aria-pressed={!bellMuted && voiceMuted}
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  bellSoundMuted: false,
                  voiceAnnouncementMuted: true,
                })
              }
              className={`rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                !bellMuted && voiceMuted
                  ? 'border-blue-600 dark:border-sky-400 bg-blue-50 dark:bg-sky-950/50 text-blue-900 dark:text-sky-200'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <div className="text-xs font-bold">Hanya Suara Bel</div>
              <div className="text-[11px] opacity-80">Tanpa suara pengumuman</div>
            </button>

            <button
              type="button"
              data-testid="audio-mode-voice-only"
              aria-pressed={bellMuted && !voiceMuted}
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  bellSoundMuted: true,
                  voiceAnnouncementMuted: false,
                })
              }
              className={`rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                bellMuted && !voiceMuted
                  ? 'border-blue-600 dark:border-sky-400 bg-blue-50 dark:bg-sky-950/50 text-blue-900 dark:text-sky-200'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <div className="text-xs font-bold">Hanya Suara Karakter</div>
              <div className="text-[11px] opacity-80">Tanpa nada bel</div>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-2 lg:border-l lg:border-slate-200 lg:dark:border-slate-800 lg:pl-4">
          <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
            Cakupan Bunyi Nada Bel
          </div>
          <div
            data-testid="bell-chime-scope-group"
            role="group"
            aria-label="Pilih cakupan nada bel pembuka dan penutup"
            className="grid grid-cols-1 sm:grid-cols-2 gap-2"
          >
            <button
              type="button"
              data-testid="bell-scope-both"
              disabled={bellMuted}
              aria-pressed={bellChimeScope === 'opening_and_closing'}
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  bellChimeScope: 'opening_and_closing',
                })
              }
              className={`rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                bellChimeScope === 'opening_and_closing'
                  ? 'border-blue-600 dark:border-sky-400 bg-blue-50 dark:bg-sky-950/50 text-blue-900 dark:text-sky-200'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <div className="text-xs font-bold">Pembuka & Penutup</div>
              <div className="text-[11px] opacity-80">Bel bunyi di awal & akhir</div>
            </button>

            <button
              type="button"
              data-testid="bell-scope-opening-only"
              disabled={bellMuted}
              aria-pressed={bellChimeScope === 'opening_only'}
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  bellChimeScope: 'opening_only',
                })
              }
              className={`rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                bellChimeScope === 'opening_only'
                  ? 'border-blue-600 dark:border-sky-400 bg-blue-50 dark:bg-sky-950/50 text-blue-900 dark:text-sky-200'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <div className="text-xs font-bold">Pembuka Saja</div>
              <div className="text-[11px] opacity-80">Tanpa bel penutup</div>
            </button>
          </div>
        </div>
      </section>

      {bellMuted && (
        <div
          role="status"
          data-testid="bell-muted-banner"
          className="rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-2 flex-1 min-w-0">
            <BellOff className="h-4 w-4 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
            <span>
              <strong>Suara Bel Sedang Dinonaktifkan:</strong> Nada bel pembuka, penutup, dan pra-bel tidak akan berbunyi.{' '}
              {voiceMuted
                ? 'Suara karakter juga sedang dimatikan.'
                : 'Pengumuman suara karakter (TTS) dan jadwal tetap berjalan normal.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({
                ...settings,
                bellSoundMuted: false,
              })
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
            Aktifkan Suara Bel
          </button>
        </div>
      )}

      {voiceMuted && (
        <div
          role="status"
          data-testid="voice-muted-banner"
          className="rounded-xl border border-sky-300 dark:border-sky-800/70 bg-sky-50 dark:bg-sky-950/40 px-4 py-3 text-xs sm:text-sm text-sky-900 dark:text-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-2 flex-1 min-w-0">
            <MicOff className="h-4 w-4 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
            <span>
              <strong>Suara Karakter / Pengumuman Dinonaktifkan:</strong> Aplikasi hanya membunyikan nada bel sesuai jadwal tanpa suara pengumuman TTS.
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({
                ...settings,
                voiceAnnouncementMuted: false,
              })
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            <Mic className="h-3.5 w-3.5" aria-hidden="true" />
            Aktifkan Suara Karakter
          </button>
        </div>
      )}

      {uploadError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-800 dark:text-red-200"
        >
          {uploadError}
        </div>
      )}

      {/* Voice Character Presets & Energetic Emphasis */}
      {activeSubMenu === 'karakter' && (
      <section
        aria-label="Variasi Karakter Suara dan Tekanan Energik"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-blue-700 dark:text-sky-400" aria-hidden="true" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Karakter Suara Pengumuman & Tekanan Intonasi
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pilih gaya pembawaan pengumuman dengan tekanan suara yang lebih bertenaga, ekspresif, atau formal sesuai selera sekolah.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              const meta = VOICE_CHARACTER_META[activeCharacter];
              onTestFullSequence({
                title: `Uji Karakter: ${meta.label}`,
                source: 'preview',
                textId: meta.sampleId,
                textEn: meta.sampleEn,
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-sky-800 bg-blue-50 dark:bg-sky-950/50 px-3 py-1.5 text-xs font-semibold text-blue-800 dark:text-sky-300 hover:bg-blue-100 dark:hover:bg-sky-900/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            Tes Karakter Suara Ini
          </button>
        </div>

        <div
          role="group"
          aria-label="Pilih Karakter Suara Pengumuman"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
        >
          {VOICE_CHARACTER_ORDER.map((presetId) => {
            const meta = VOICE_CHARACTER_META[presetId];
            const locked = isVoiceCharacterLocked(presetId, isProActive);
            const selected = !locked && activeCharacter === presetId;
            return (
              <button
                key={presetId}
                type="button"
                data-testid={`voice-char-${presetId}`}
                aria-pressed={selected}
                onClick={() => handleSelectCharacter(presetId)}
                className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                  presetId === 'kustom' ? 'sm:col-span-2 lg:col-span-3' : ''
                } ${
                  locked
                    ? 'border-slate-200 dark:border-slate-800 bg-slate-100/75 dark:bg-slate-950/70 opacity-85 hover:border-amber-400 dark:hover:border-amber-600'
                    : selected
                    ? 'border-blue-600 dark:border-sky-400 bg-blue-50/70 dark:bg-sky-950/40'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/50 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-sm font-bold ${
                        locked
                          ? 'text-slate-700 dark:text-slate-300'
                          : selected
                          ? 'text-blue-900 dark:text-sky-300'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {meta.label}
                    </span>
                    {locked ? (
                      <Lock
                        className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0"
                        aria-label="Terkunci Mode Pro"
                      />
                    ) : selected ? (
                      <span className="text-[11px] font-semibold text-blue-700 dark:text-sky-400 whitespace-nowrap">
                        Terpilih
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                    {locked ? 'Khusus Mode Pro · Klik untuk membuka' : meta.tagline}
                  </p>
                </div>

                {presetId !== 'kustom' && (
                  <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                    Rate {meta.rate.toFixed(2)}x · Pitch {meta.pitch.toFixed(2)} ·{' '}
                    {SPEECH_ENERGY_META[meta.energy].label.split(' ')[0]}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Vocal Stress & Energy Selector */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
            <Activity className="h-4 w-4 text-blue-700 dark:text-sky-400" aria-hidden="true" />
            <span>Tekanan & Dinamika Intonasi Kalimat</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {ENERGY_LEVELS.map((lvl) => {
              const info = SPEECH_ENERGY_META[lvl];
              const locked = isSpeechEnergyLocked(lvl, isProActive);
              const isSelected = !locked && activeEnergy === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  data-testid={`speech-energy-${lvl}`}
                  aria-pressed={isSelected}
                  onClick={() => {
                    if (locked) {
                      onLockedFeature(`Tekanan Intonasi: ${info.label}`);
                      return;
                    }
                    onUpdateSettings({
                      ...settings,
                      speechEnergy: lvl,
                    });
                  }}
                  className={`rounded-lg border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                    locked
                      ? 'border-slate-200 dark:border-slate-800 bg-slate-100/75 dark:bg-slate-950/70 text-slate-600 dark:text-slate-400 opacity-85 hover:border-amber-400 dark:hover:border-amber-600'
                      : isSelected
                      ? 'border-blue-600 dark:border-sky-400 bg-blue-700 dark:bg-sky-500 text-white dark:text-slate-950'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">{info.label}</span>
                    {locked && (
                      <Lock
                        className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0"
                        aria-label="Terkunci Mode Pro"
                      />
                    )}
                  </div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      isSelected ? 'text-blue-100 dark:text-slate-900/80' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {locked ? 'Khusus Mode Pro · Klik untuk membuka' : info.description}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
      )}

      {/* Chime Configuration */}
      {activeSubMenu === 'nada_bel' && (
      <section
        aria-label="Pengaturan Nada Bel Pembuka dan Penutup"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <Music className="h-5 w-5 text-blue-700 dark:text-sky-400" aria-hidden="true" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Variasi Nada Bel Pembuka & Penutup
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tersedia 14 variasi nada bel sekolah sintetis berkualitas jernih atau unggah file MP3/WAV kustom.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={matchClosingToOpening}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Samakan Bel Penutup dengan Pembuka
          </button>
        </div>

        {/* Quick Chime Audition Bar */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
            Coba Cepat Variasi Nada Bel:
          </div>
          <div className="flex flex-wrap gap-2">
            {QUICK_SHOWCASE_CHIMES.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onPreviewChime(preset, null)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-sky-950/60 hover:border-blue-300 dark:hover:border-sky-600 hover:text-blue-800 dark:hover:text-sky-300 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Play className="h-3 w-3 text-blue-700 dark:text-sky-400" aria-hidden="true" />
                <span>{CHIME_PRESET_LABELS[preset].split(' (')[0]}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Opening Chime */}
          <div className="space-y-3">
            <label
              htmlFor="opening-chime-select"
              className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
            >
              Tahap 1 — Nada Bel Pembuka
            </label>
            <div className="flex items-center gap-2">
              <select
                id="opening-chime-select"
                value={settings.openingChime}
                onChange={(e) => {
                  const nextChime = e.target.value as ChimePresetId;
                  if (
                    !isProActive &&
                    (nextChime === 'custom' || nextChime === 'custom_notes')
                  ) {
                    onLockedFeature('Nada Bel Pembuka Kustom (Mode Pro)');
                    return;
                  }
                  onUpdateSettings({
                    ...settings,
                    openingChime: nextChime,
                  });
                }}
                className="flex-1 min-w-0 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              >
                {CHIME_OPTIONS.map((opt) => {
                  const isProChime = opt === 'custom' || opt === 'custom_notes';
                  return (
                    <option
                      key={opt}
                      value={opt}
                      disabled={!isProActive && isProChime}
                    >
                      {CHIME_PRESET_LABELS[opt]}
                      {!isProActive && isProChime ? ' [Mode Pro]' : ''}
                    </option>
                  );
                })}
              </select>
              <button
                type="button"
                onClick={() =>
                  onPreviewChime(
                    settings.openingChime,
                    settings.customOpeningAudioDataUrl,
                    settings.openingChime === 'custom_notes'
                      ? settings.customOpeningNotes
                      : undefined
                  )
                }
                aria-label="Putar nada bel pembuka"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Putar
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {isOpeningMp3Locked(isProActive) ? (
                <button
                  type="button"
                  data-testid="locked-upload-opening-mp3-btn"
                  onClick={() => onLockedFeature('Unggah MP3 Pembuka')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 cursor-pointer"
                >
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  Unggah MP3 Pembuka (Mode Pro)
                </button>
              ) : (
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Unggah MP3 Pembuka
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={(e) => handleAudioUpload('opening', e)}
                    className="sr-only"
                  />
                </label>
              )}

              {settings.customOpeningAudioName && (
                <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <span className="truncate max-w-44 font-medium">
                    {settings.customOpeningAudioName}
                  </span>
                  <button
                    type="button"
                    aria-label="Hapus MP3 pembuka kustom"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        openingChime: 'westminster',
                        customOpeningAudioDataUrl: null,
                        customOpeningAudioName: null,
                      })
                    }
                    className="text-red-600 dark:text-red-400 hover:text-red-800 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
            {settings.openingChime === 'custom' && !settings.customOpeningAudioDataUrl && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-md px-2.5 py-1.5">
                File MP3 kustom tersimpan lokal di perangkat asal — perangkat ini otomatis memakai nada bel standar sampai file MP3 diunggah di sini.
              </p>
            )}
          </div>

          {/* Closing Chime */}
          <div
            className={`space-y-3 transition-opacity ${
              bellChimeScope === 'opening_only' ? 'opacity-60' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="closing-chime-select"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
              >
                Tahap 4 — Nada Bel Penutup
              </label>
              {bellChimeScope === 'opening_only' && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      bellChimeScope: 'opening_and_closing',
                    })
                  }
                  className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  Nonaktif (Mode Pembuka Saja · Aktifkan)
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <select
                id="closing-chime-select"
                disabled={bellChimeScope === 'opening_only'}
                value={settings.closingChime}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    closingChime: e.target.value as ChimePresetId,
                  })
                }
                className="flex-1 min-w-0 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none disabled:opacity-55 disabled:cursor-not-allowed"
              >
                {CHIME_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {CHIME_PRESET_LABELS[opt]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  onPreviewChime(
                    settings.closingChime,
                    settings.customClosingAudioDataUrl,
                    settings.closingChime === 'custom_notes'
                      ? settings.customClosingNotes
                      : undefined
                  )
                }
                aria-label="Putar nada bel penutup"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Putar
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <label
                className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 ${
                  bellChimeScope === 'opening_only'
                    ? 'pointer-events-none opacity-55'
                    : 'cursor-pointer'
                }`}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Unggah MP3 Penutup
                <input
                  type="file"
                  accept="audio/*"
                  disabled={bellChimeScope === 'opening_only'}
                  onChange={(e) => handleAudioUpload('closing', e)}
                  className="sr-only"
                />
              </label>

              {settings.customClosingAudioName && (
                <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <span className="truncate max-w-44 font-medium">
                    {settings.customClosingAudioName}
                  </span>
                  <button
                    type="button"
                    aria-label="Hapus MP3 penutup kustom"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        closingChime: 'chime_desc',
                        customClosingAudioDataUrl: null,
                        customClosingAudioName: null,
                      })
                    }
                    className="text-red-600 dark:text-red-400 hover:text-red-800 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
            {settings.closingChime === 'custom' && !settings.customClosingAudioDataUrl && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-md px-2.5 py-1.5">
                File MP3 kustom tersimpan lokal di perangkat asal — perangkat ini otomatis memakai nada bel standar sampai file MP3 diunggah di sini.
              </p>
            )}
          </div>
        </div>

        {/* Bell Volume */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-sm font-semibold text-slate-800 dark:text-slate-200">
            <label htmlFor="bell-volume-range" className="flex items-center gap-2">
              {bellMuted ? (
                <VolumeX className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              )}
              Volume Nada Bel {bellMuted ? '(Nonaktif)' : ''}
            </label>
            <span className="font-mono tabular-nums text-blue-700 dark:text-sky-400">
              {bellMuted ? '0% (Mati)' : `${Math.round(settings.bellVolume * 100)}%`}
            </span>
          </div>
          <input
            id="bell-volume-range"
            type="range"
            min={0}
            max={1}
            step={0.05}
            disabled={bellMuted}
            value={settings.bellVolume}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                bellVolume: Number(e.target.value),
              })
            }
            className="w-full accent-blue-700 dark:accent-sky-400 disabled:opacity-45"
          />
        </div>

        <CustomChimeEditor
          settings={settings}
          isProActive={isProActive}
          onUpdateSettings={onUpdateSettings}
          onLockedFeature={onLockedFeature}
          onPreviewChime={onPreviewChime}
        />
      </section>
      )}

      {/* Language Mode & TTS Voice Settings */}
      {activeSubMenu === 'voice_jeda' && (
      <>
      <section
        aria-label="Pengaturan Suara TTS dan Mode Bahasa"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <Languages className="h-5 w-5 text-blue-700 dark:text-sky-400" aria-hidden="true" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Penyetelan Voice Perangkat & Parameter Akustik
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pilih voice bawaan perangkat Anda ({voices.length} voice terdeteksi), atur preferensi pria/wanita, kecepatan, dan tinggi nada.
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="refresh-device-voices-btn"
            onClick={loadVoices}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Muat Ulang Voice Perangkat
          </button>
        </div>

        {idVoices.length === 0 && (
          <div
            data-testid="cloud-tts-fallback-notice"
            className="rounded-lg border border-blue-200 dark:border-sky-800 bg-blue-50/70 dark:bg-sky-950/40 px-3.5 py-2.5 text-xs text-blue-900 dark:text-sky-200"
          >
            <strong>Mode Suara Karakter Cloud Otomatis Aktif:</strong> Perangkat ini belum menyediakan voice Bahasa Indonesia bawaan. Aplikasi otomatis memutar suara pengumuman melalui mesin audio internal saat bel berbunyi.
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="language-mode-select"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
              >
                Mode Bahasa Pengumuman
              </label>
              {!isProActive && (
                <button
                  type="button"
                  onClick={() =>
                    onLockedFeature('Mode Bahasa Pengumuman: Dwibahasa (Indonesia - Inggris)')
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  Dwibahasa (Mode Pro)
                </button>
              )}
            </div>
            <select
              id="language-mode-select"
              data-testid="language-mode-select"
              value={settings.languageMode}
              onChange={(e) => {
                const nextMode = e.target.value as LanguageMode;
                if (isBilingualLanguageLocked(nextMode, isProActive)) {
                  onLockedFeature(
                    'Mode Bahasa Pengumuman: Dwibahasa (Indonesia - Inggris)'
                  );
                  return;
                }
                onUpdateSettings({
                  ...settings,
                  languageMode: nextMode,
                });
              }}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
            >
              <option value="bilingual" disabled={!isProActive}>
                Dwibahasa (Indonesia → Inggris){!isProActive ? ' [Mode Pro]' : ''}
              </option>
              <option value="id_only">Bahasa Indonesia Saja</option>
              <option value="en_only">Bahasa Inggris Saja</option>
            </select>
          </div>

          <div className="flex flex-col justify-between">
            <label
              htmlFor="voice-gender-select"
              className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
            >
              Preferensi Jenis Suara (Sesuai Dukungan Browser)
            </label>
            <select
              id="voice-gender-select"
              value={settings.voiceGender}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  voiceGender: e.target.value as VoiceGenderPreference,
                })
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
            >
              <option value="auto">Otomatis (Pilih Suara Terbaik)</option>
              <option value="female">Suara Wanita (Female)</option>
              <option value="male">Suara Pria (Male)</option>
            </select>
          </div>

          <div className="flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="voice-id-select"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
              >
                Voice Perangkat — Bahasa Indonesia (id-ID)
              </label>
              {isIdVoiceSelectionLocked(isProActive) && (
                <button
                  type="button"
                  data-testid="locked-voice-id-btn"
                  onClick={() =>
                    onLockedFeature('Voice Perangkat — Bahasa Indonesia (id-ID)')
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  Default Saja (Mode Pro)
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <select
                id="voice-id-select"
                data-testid="voice-id-select"
                disabled={isIdVoiceSelectionLocked(isProActive)}
                value={
                  isIdVoiceSelectionLocked(isProActive)
                    ? ''
                    : settings.preferredVoiceIdUri
                }
                onChange={(e) => {
                  if (isIdVoiceSelectionLocked(isProActive)) {
                    onLockedFeature('Voice Perangkat — Bahasa Indonesia (id-ID)');
                    return;
                  }
                  onUpdateSettings({
                    ...settings,
                    preferredVoiceIdUri: e.target.value,
                  });
                }}
                className="flex-1 min-w-0 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none disabled:opacity-65 disabled:cursor-not-allowed"
              >
                <option value="">
                  Otomatis / Default ({idVoices.length} voice id-ID · total {voices.length} perangkat)
                </option>
                {hasSyncedIdFallback && (
                  <option value={settings.preferredVoiceIdUri}>
                    Tersinkron: {settings.preferredVoiceIdUri} (Fallback lokal aktif)
                  </option>
                )}
                {idVoices.length > 0 && (
                  <optgroup label="Bahasa Indonesia (id-ID)">
                    {idVoices.map((v) => (
                      <option key={`id-${v.voiceURI}`} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </optgroup>
                )}
                {nonIdVoices.length > 0 && (
                  <optgroup label="Semua Voice Perangkat Lainnya">
                    {nonIdVoices.map((v) => (
                      <option key={`all-id-${v.voiceURI}`} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              <button
                type="button"
                data-testid="test-voice-id-btn"
                onClick={() =>
                  void audioEngine.speakVoicePreview(
                    settings.preferredVoiceIdUri,
                    'id-ID',
                    settings
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Tes Voice
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between">
            <label
              htmlFor="voice-en-select"
              className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
            >
              Voice Perangkat — Bahasa Inggris (en-US / en-GB)
            </label>
            <div className="flex items-center gap-2">
              <select
                id="voice-en-select"
                data-testid="voice-en-select"
                value={settings.preferredVoiceEnUri}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    preferredVoiceEnUri: e.target.value,
                  })
                }
                className="flex-1 min-w-0 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              >
                <option value="">
                  Otomatis ({enVoices.length} voice en · total {voices.length} perangkat)
                </option>
                {hasSyncedEnFallback && (
                  <option value={settings.preferredVoiceEnUri}>
                    Tersinkron: {settings.preferredVoiceEnUri} (Fallback lokal aktif)
                  </option>
                )}
                {enVoices.length > 0 && (
                  <optgroup label="English (en-US / en-GB)">
                    {enVoices.map((v) => (
                      <option key={`en-${v.voiceURI}`} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </optgroup>
                )}
                {nonEnVoices.length > 0 && (
                  <optgroup label="Semua Voice Perangkat Lainnya">
                    {nonEnVoices.map((v) => (
                      <option key={`all-en-${v.voiceURI}`} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              <button
                type="button"
                data-testid="test-voice-en-btn"
                onClick={() =>
                  void audioEngine.speakVoicePreview(
                    settings.preferredVoiceEnUri,
                    'en-US',
                    settings
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Tes Voice
              </button>
            </div>
          </div>
        </div>

        {/* Speech Sliders */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              <label htmlFor="speech-rate-range" className="inline-flex items-center gap-1">
                <span>Kecepatan Bicara (Rate)</span>
                {!isProActive && (
                  <Lock className="h-3 w-3 text-amber-600 dark:text-amber-400" aria-label="Kustom Terkunci Mode Pro" />
                )}
              </label>
              <span className="font-mono tabular-nums text-blue-700 dark:text-sky-400">
                {settings.speechRate.toFixed(2)}x
              </span>
            </div>
            <input
              id="speech-rate-range"
              type="range"
              disabled={!isProActive}
              min={0.6}
              max={1.4}
              step={0.02}
              value={settings.speechRate}
              onChange={(e) => {
                if (!isProActive) {
                  onLockedFeature('Pengaturan Manual Kustom (Rate)');
                  return;
                }
                onUpdateSettings({
                  ...settings,
                  voiceCharacter: 'kustom',
                  speechRate: Number(e.target.value),
                });
              }}
              className="w-full accent-blue-700 dark:accent-sky-400 disabled:opacity-45"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              <label htmlFor="speech-pitch-range" className="inline-flex items-center gap-1">
                <span>Tinggi Nada (Pitch)</span>
                {!isProActive && (
                  <Lock className="h-3 w-3 text-amber-600 dark:text-amber-400" aria-label="Kustom Terkunci Mode Pro" />
                )}
              </label>
              <span className="font-mono tabular-nums text-blue-700 dark:text-sky-400">
                {settings.speechPitch.toFixed(2)}
              </span>
            </div>
            <input
              id="speech-pitch-range"
              type="range"
              disabled={!isProActive}
              min={0.7}
              max={1.35}
              step={0.02}
              value={settings.speechPitch}
              onChange={(e) => {
                if (!isProActive) {
                  onLockedFeature('Pengaturan Manual Kustom (Pitch)');
                  return;
                }
                onUpdateSettings({
                  ...settings,
                  voiceCharacter: 'kustom',
                  speechPitch: Number(e.target.value),
                });
              }}
              className="w-full accent-blue-700 dark:accent-sky-400 disabled:opacity-45"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              <label htmlFor="speech-volume-range">Volume Suara Pengumuman</label>
              <span className="font-mono tabular-nums text-blue-700 dark:text-sky-400">
                {Math.round(settings.speechVolume * 100)}%
              </span>
            </div>
            <input
              id="speech-volume-range"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.speechVolume}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  speechVolume: Number(e.target.value),
                })
              }
              className="w-full accent-blue-700 dark:accent-sky-400"
            />
          </div>
        </div>
      </section>

      {/* Pause Durations */}
      <section
        aria-label="Durasi Jeda Antar Tahap"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
      >
        <div className="flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-3">
          <Sliders className="h-5 w-5 text-blue-700 dark:text-sky-400" aria-hidden="true" />
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Durasi Jeda Antar Tahap Antrean
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Atur jeda presisi antara nada bel dan suara pengumuman (standar: 0.6d · 0.8d · 0.6d).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              <label htmlFor="gap-opening-range">
                Jeda Setelah Bel Pembuka
              </label>
              <span className="font-mono tabular-nums text-blue-700 dark:text-sky-400">
                {(settings.gapAfterOpeningMs / 1000).toFixed(1)} detik
              </span>
            </div>
            <input
              id="gap-opening-range"
              type="range"
              min={200}
              max={2000}
              step={100}
              value={settings.gapAfterOpeningMs}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  gapAfterOpeningMs: Number(e.target.value),
                })
              }
              className="w-full accent-blue-700 dark:accent-sky-400"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              <label htmlFor="gap-lang-range">
                Jeda Suara ID → Suara EN
              </label>
              <span className="font-mono tabular-nums text-blue-700 dark:text-sky-400">
                {(settings.gapBetweenLanguagesMs / 1000).toFixed(1)} detik
              </span>
            </div>
            <input
              id="gap-lang-range"
              type="range"
              min={200}
              max={2500}
              step={100}
              value={settings.gapBetweenLanguagesMs}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  gapBetweenLanguagesMs: Number(e.target.value),
                })
              }
              className="w-full accent-blue-700 dark:accent-sky-400"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              <label htmlFor="gap-closing-range">
                Jeda Sebelum Bel Penutup
              </label>
              <span className="font-mono tabular-nums text-blue-700 dark:text-sky-400">
                {(settings.gapBeforeClosingMs / 1000).toFixed(1)} detik
              </span>
            </div>
            <input
              id="gap-closing-range"
              type="range"
              min={200}
              max={2000}
              step={100}
              value={settings.gapBeforeClosingMs}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  gapBeforeClosingMs: Number(e.target.value),
                })
              }
              className="w-full accent-blue-700 dark:accent-sky-400"
            />
          </div>
        </div>
      </section>
      </>
      )}

      {/* Pre-Bell & Background Keepalive Controls */}
      {activeSubMenu === 'otomasi_audio' && (
      <>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <section
          aria-label="Pengingat Pra-Bel Otomatis"
          data-testid="advance-ping-section"
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col gap-4"
        >
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Pengingat Pra-Bel Otomatis (Advance Ping)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Sesuaikan waktu pengingat, pilih dari 6 variasi sound Pra-Bel atau unggah MP3 kustom, atur volume, serta pengumuman suara opsional.
            </p>
          </div>

          <div className="space-y-4 pt-3 border-t border-slate-100 dark:border-slate-800">
            {/* Enable & Flexible Minutes */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.preBellEnabled}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      preBellEnabled: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-blue-700 focus:ring-blue-600"
                />
                <span>Aktifkan Pra-Bel</span>
              </label>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="pre-bell-minutes-input"
                  className="text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Bunyi
                </label>
                <input
                  id="pre-bell-minutes-input"
                  data-testid="pre-bell-minutes-input"
                  type="number"
                  min={1}
                  max={30}
                  disabled={!settings.preBellEnabled}
                  value={settings.preBellMinutesBefore}
                  onChange={(e) => {
                    const parsed = Math.max(
                      1,
                      Math.min(30, Math.round(Number(e.target.value) || 1))
                    );
                    onUpdateSettings({
                      ...settings,
                      preBellMinutesBefore: parsed,
                    });
                  }}
                  className="w-16 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-sm font-mono font-semibold text-center text-slate-900 dark:text-slate-100 disabled:opacity-50"
                />
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  menit sebelum bel
                </span>
              </div>
            </div>

            {/* Quick Minute Presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
                Cepat:
              </span>
              {[1, 2, 3, 5, 10, 15].map((mins) => {
                const active = settings.preBellMinutesBefore === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    disabled={!settings.preBellEnabled}
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        preBellMinutesBefore: mins,
                      })
                    }
                    className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-45 ${
                      active
                        ? 'border-blue-600 dark:border-sky-400 bg-blue-700 dark:bg-sky-500 text-white dark:text-slate-950'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    {mins} mnt
                  </button>
                );
              })}
            </div>

            {/* Quick Sound Audition Row */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Pilihan Sound Khusus Pra-Bel (Klik untuk Pilih &amp; Dengar):
                </span>
                {isAdvancePingCustomLocked(isProActive) && (
                  <button
                    type="button"
                    onClick={() =>
                      onLockedFeature('Variasi Sound Pengingat Pra-Bel (Advance Ping)')
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                  >
                    <Crown className="h-3 w-3" aria-hidden="true" />
                    Suara Default Saja (Mode Pro)
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PRE_BELL_CHIME_PRESETS.map((preset) => {
                  const locked =
                    isAdvancePingCustomLocked(isProActive) &&
                    preset !== 'pre_bell_ping';
                  const activePreset =
                    (settings.preBellChime || 'pre_bell_ping') === preset &&
                    !locked;
                  const vol =
                    typeof settings.preBellVolume === 'number'
                      ? settings.preBellVolume
                      : settings.bellVolume * 0.85;
                  return (
                    <button
                      key={preset}
                      type="button"
                      disabled={!settings.preBellEnabled}
                      data-testid={`prebell-sound-chip-${preset}`}
                      onClick={() => {
                        if (locked) {
                          onLockedFeature(
                            `Sound Pra-Bel: ${CHIME_PRESET_LABELS[preset]}`
                          );
                          return;
                        }
                        onUpdateSettings({
                          ...settings,
                          preBellChime: preset,
                        });
                        onPreviewChime(preset, null, undefined, vol);
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-45 ${
                        locked
                          ? 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400 opacity-85 hover:border-amber-400'
                          : activePreset
                          ? 'border-blue-600 dark:border-sky-400 bg-blue-50 dark:bg-sky-950/60 text-blue-800 dark:text-sky-300'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-blue-50/70 dark:hover:bg-sky-950/40'
                      }`}
                    >
                      {locked ? (
                        <Lock
                          className="h-3 w-3 text-amber-600 dark:text-amber-400 shrink-0"
                          aria-label="Terkunci Mode Pro"
                        />
                      ) : (
                        <Play className="h-3 w-3 shrink-0" aria-hidden="true" />
                      )}
                      <span>{CHIME_PRESET_LABELS[preset].replace('Pra-Bel ', '').split(' (')[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Full Pre-Bell Sound Selector & Custom MP3 Upload */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="pre-bell-chime-select"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Semua Pilihan Sound Pra-Bel
                </label>
                {isAdvancePingCustomLocked(isProActive) && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    Default Ping Saja
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <select
                  id="pre-bell-chime-select"
                  data-testid="pre-bell-chime-select"
                  disabled={
                    !settings.preBellEnabled ||
                    isAdvancePingCustomLocked(isProActive)
                  }
                  value={
                    isAdvancePingCustomLocked(isProActive)
                      ? 'pre_bell_ping'
                      : settings.preBellChime || 'pre_bell_ping'
                  }
                  onChange={(e) => {
                    if (isAdvancePingCustomLocked(isProActive)) {
                      onLockedFeature('Pilihan Sound Pra-Bel Kustom');
                      return;
                    }
                    onUpdateSettings({
                      ...settings,
                      preBellChime: e.target.value as ChimePresetId,
                    });
                  }}
                  className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 disabled:opacity-55 disabled:cursor-not-allowed"
                >
                  <optgroup label="Sound Khusus Pra-Bel (Lembut &amp; Persiapan)">
                    {PRE_BELL_CHIME_PRESETS.map((opt) => (
                      <option key={opt} value={opt}>
                        {CHIME_PRESET_LABELS[opt]}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Variasi Nada Bel Sekolah &amp; Kustom">
                    {CHIME_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {CHIME_PRESET_LABELS[opt]}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {isAdvancePingCustomLocked(isProActive) ? (
                  <button
                    type="button"
                    data-testid="locked-upload-prebell-mp3-btn"
                    onClick={() =>
                      onLockedFeature('Unggah Sound Pra-Bel Kustom (MP3/WAV)')
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 cursor-pointer"
                  >
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    Unggah Sound Pra-Bel (Mode Pro)
                  </button>
                ) : (
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer">
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    Unggah Sound Pra-Bel (MP3/WAV)
                    <input
                      type="file"
                      accept="audio/*"
                      onChange={(e) => handleAudioUpload('pre_bell', e)}
                      className="sr-only"
                    />
                  </label>
                )}
                {settings.customPreBellAudioName && isProActive && (
                  <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                    <span className="truncate max-w-40 font-medium">
                      {settings.customPreBellAudioName}
                    </span>
                    <button
                      type="button"
                      aria-label="Hapus audio Pra-Bel kustom"
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          preBellChime: 'pre_bell_ping',
                          customPreBellAudioDataUrl: null,
                          customPreBellAudioName: null,
                        })
                      }
                      className="text-red-600 dark:text-red-400 hover:text-red-800 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Pre-Bell Volume Slider */}
            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                <label htmlFor="pre-bell-volume-range">
                  Volume Sound Pra-Bel
                </label>
                <span className="font-mono tabular-nums text-blue-700 dark:text-sky-400">
                  {Math.round(
                    (typeof settings.preBellVolume === 'number'
                      ? settings.preBellVolume
                      : 0.75) * 100
                  )}
                  %
                </span>
              </div>
              <input
                id="pre-bell-volume-range"
                data-testid="pre-bell-volume-range"
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                disabled={!settings.preBellEnabled}
                value={
                  typeof settings.preBellVolume === 'number'
                    ? settings.preBellVolume
                    : 0.75
                }
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    preBellVolume: Number(e.target.value),
                  })
                }
                className="w-full accent-blue-700 dark:accent-sky-400 disabled:opacity-45"
              />
            </div>

            {/* Optional Spoken Reminder on Pre-Bell */}
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="pre-bell-speak-toggle"
                    disabled={
                      !settings.preBellEnabled ||
                      isAdvancePingCustomLocked(isProActive)
                    }
                    checked={
                      isProActive && Boolean(settings.preBellSpeakEnabled)
                    }
                    onChange={(e) => {
                      if (isAdvancePingCustomLocked(isProActive)) {
                        onLockedFeature('Pengumuman Suara Pengingat Pra-Bel');
                        return;
                      }
                      onUpdateSettings({
                        ...settings,
                        preBellSpeakEnabled: e.target.checked,
                      });
                    }}
                    className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-blue-700 focus:ring-blue-600 disabled:opacity-50"
                  />
                  <span>Sertakan Pengumuman Suara Singkat Setelah Sound Pra-Bel</span>
                </label>
                {isAdvancePingCustomLocked(isProActive) && (
                  <Lock
                    className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0"
                    aria-label="Terkunci Mode Pro"
                  />
                )}
              </div>

              {settings.preBellSpeakEnabled && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Gunakan variabel <code className="font-mono">{'{menit}'}</code> &amp; <code className="font-mono">{'{sesi}'}</code>
                    </span>
                    <button
                      type="button"
                      onClick={() => setAutoTranslatePreBell((prev) => !prev)}
                      className="text-[11px] font-semibold text-blue-700 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      {autoTranslatePreBell ? 'Auto-Terjemah EN: Aktif' : 'Edit EN Manual'}
                    </button>
                  </div>
                  <input
                    type="text"
                    aria-label="Teks Pengingat Pra-Bel Indonesia"
                    data-testid="pre-bell-text-id"
                    value={
                      settings.preBellCustomTextId ??
                      DEFAULT_AUDIO_SETTINGS.preBellCustomTextId ??
                      ''
                    }
                    onChange={(e) => {
                      const nextId = e.target.value;
                      onUpdateSettings({
                        ...settings,
                        preBellCustomTextId: nextId,
                        ...(autoTranslatePreBell
                          ? { preBellCustomTextEn: translateIdToEn(nextId) }
                          : {}),
                      });
                    }}
                    className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                    placeholder="Perhatian, {menit} menit lagi memasuki {sesi}."
                  />
                  <input
                    type="text"
                    aria-label="Teks Pengingat Pra-Bel Inggris"
                    data-testid="pre-bell-text-en"
                    value={
                      settings.preBellCustomTextEn ??
                      DEFAULT_AUDIO_SETTINGS.preBellCustomTextEn ??
                      ''
                    }
                    onChange={(e) => {
                      setAutoTranslatePreBell(false);
                      onUpdateSettings({
                        ...settings,
                        preBellCustomTextEn: e.target.value,
                      });
                    }}
                    className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                    placeholder="Attention please, {minutes} minutes remaining until {session}."
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                data-testid="test-advance-ping-btn"
                onClick={() => {
                  const cfg = resolvePreBellSoundConfig(settings);
                  if (settings.preBellSpeakEnabled) {
                    const sampleId = formatPreBellAnnouncement(
                      settings.preBellCustomTextId?.trim() ||
                        DEFAULT_AUDIO_SETTINGS.preBellCustomTextId ||
                        'Perhatian, {menit} menit lagi memasuki {sesi}.',
                      settings.preBellMinutesBefore,
                      'Jam Pelajaran Berikutnya'
                    );
                    const sampleEn = formatPreBellAnnouncement(
                      settings.preBellCustomTextEn?.trim() ||
                        DEFAULT_AUDIO_SETTINGS.preBellCustomTextEn ||
                        'Attention please, {minutes} minutes remaining until {session}.',
                      settings.preBellMinutesBefore,
                      'the next period'
                    );
                    onTestFullSequence({
                      title: 'Tes Pengingat Pra-Bel (Advance Ping)',
                      source: 'pre_bell',
                      textId: sampleId,
                      textEn: sampleEn,
                      openingChimeOverride: cfg.preset,
                      customOpeningDataUrlOverride: cfg.customDataUrl,
                      customOpeningNotesOverride: cfg.customNotes,
                      bellVolumeOverride: cfg.volume,
                      skipClosingChime: true,
                    });
                  } else {
                    onPreviewChime(
                      cfg.preset,
                      cfg.customDataUrl,
                      cfg.customNotes,
                      cfg.volume
                    );
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-sky-800 bg-blue-50 dark:bg-sky-950/50 px-3.5 py-2 text-xs font-semibold text-blue-800 dark:text-sky-300 hover:bg-blue-100 dark:hover:bg-sky-900/50 transition-colors cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                Tes Pengingat Pra-Bel (Advance Ping)
              </button>
              {bellMuted && (
                <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                  Suara bel utama dinonaktifkan; tombol ini tetap dapat memutar pratinjau Pra-Bel.
                </span>
              )}
            </div>
          </div>
        </section>

        <section
          aria-label="Pengaturan Jalan di Latar Belakang"
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col gap-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Operasi Latar Belakang (Background Keepalive)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Menggunakan Web Worker & sinyal audio senyap agar jadwal bel tetap berbunyi meski tab diminimalkan atau layar tidak dalam mode standby.
              </p>
            </div>
            <Radio
              className={`h-5 w-5 shrink-0 ${
                settings.backgroundKeepaliveEnabled
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-400'
              }`}
              aria-hidden="true"
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.backgroundKeepaliveEnabled ?? true}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    backgroundKeepaliveEnabled: e.target.checked,
                  })
                }
                className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-emerald-600 focus:ring-emerald-600"
              />
              <span>Aktifkan Penjaga Latar Belakang</span>
            </label>
          </div>
        </section>
      </div>

      <AlertTonesSettingsCard
        value={settings.alertTones}
        isMasterAdmin={false}
        variant="card"
        onChange={(nextAlertTones) =>
          onUpdateSettings({
            ...settings,
            alertTones: nextAlertTones,
          })
        }
        onPreviewTone={(channel, item) => {
          if (onPreviewAlertTone) {
            onPreviewAlertTone(channel, item);
          } else {
            void audioEngine.playAlertTone(channel, item, { isPreview: true });
          }
        }}
      />
      </>
      )}
    </div>
  );
}
