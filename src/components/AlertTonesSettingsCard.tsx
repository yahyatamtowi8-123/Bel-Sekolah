import { useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  MessageSquare,
  Play,
  RotateCcw,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import type {
  AlertSoundPreferences,
  AlertToneChannel,
  AlertToneItemConfig,
  AlertTonePresetId,
} from '../types/bell';
import {
  ALERT_TONE_PRESET_LABELS,
  DEFAULT_ALERT_SOUND_PREFERENCES,
  INCOMING_MESSAGE_PRESET_OPTIONS,
  NOTIFICATION_PRESET_OPTIONS,
  normalizeAlertSoundPreferences,
} from '../utils/alertToneLogic';
import { compressAudioFileToDataUrl } from '../utils/audioMedia';

interface AlertTonesSettingsCardProps {
  value: AlertSoundPreferences | undefined;
  isMasterAdmin: boolean;
  onChange: (next: AlertSoundPreferences) => void;
  onPreviewTone: (channel: AlertToneChannel, item: AlertToneItemConfig) => void;
  variant?: 'card' | 'embedded';
}

interface ChannelRowProps {
  channel: AlertToneChannel;
  title: string;
  description: string;
  config: AlertToneItemConfig;
  defaultPreset: AlertTonePresetId;
  presets: AlertTonePresetId[];
  testPrefix: 'notification' | 'message';
  uploading: boolean;
  previewing: boolean;
  onUpdate: (next: AlertToneItemConfig) => void;
  onUploadFile: (e: ChangeEvent<HTMLInputElement>) => void;
  onResetDefault: () => void;
  onRemoveCustom: () => void;
  onPreview: () => void;
}

function AlertToneChannelBlock({
  channel,
  title,
  description,
  config,
  defaultPreset,
  presets,
  testPrefix,
  uploading,
  previewing,
  onUpdate,
  onUploadFile,
  onResetDefault,
  onRemoveCustom,
  onPreview,
}: ChannelRowProps) {
  const Icon = channel === 'notification' ? Bell : MessageSquare;
  const isModified =
    !config.enabled ||
    config.preset !== defaultPreset ||
    config.volume !== 0.85 ||
    Boolean(config.customDataUrl);

  return (
    <div
      data-testid={`alert-tone-block-${testPrefix}`}
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-4 flex flex-col justify-between gap-4"
    >
      <div className="space-y-3.5">
        {/* Title + Preview action */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
              <Icon className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                {title}
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                {description}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid={`preview-alert-${testPrefix}-btn`}
            onClick={onPreview}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-blue-200 dark:border-sky-800 bg-blue-50 dark:bg-sky-950/50 px-3 py-2 text-xs font-semibold text-blue-800 dark:text-sky-300 hover:bg-blue-100 dark:hover:bg-sky-900/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] w-full sm:w-auto"
          >
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            {previewing ? 'Memutar...' : 'Putar Pratinjau'}
          </button>
        </div>

        {/* Enable switch */}
        <div className="flex items-center justify-between gap-3 py-2 border-y border-slate-200/80 dark:border-slate-800/80">
          <label
            htmlFor={`alert-${testPrefix}-enabled-input`}
            className="inline-flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 cursor-pointer select-none"
          >
            <input
              id={`alert-${testPrefix}-enabled-input`}
              data-testid={`alert-${testPrefix}-enabled`}
              type="checkbox"
              checked={config.enabled}
              onChange={(e) =>
                onUpdate({
                  ...config,
                  enabled: e.target.checked,
                })
              }
              className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600 cursor-pointer"
            />
            <span>Aktifkan {title}</span>
          </label>
          <span
            className={`text-[11px] font-semibold font-mono ${
              config.enabled
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {config.enabled ? 'Aktif' : 'Nonaktif'}
          </span>
        </div>

        {/* Preset Selector */}
        <div>
          <label
            htmlFor={`alert-${testPrefix}-preset-select`}
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
          >
            Sumber / Pilihan Nada
          </label>
          <select
            id={`alert-${testPrefix}-preset-select`}
            data-testid={`alert-${testPrefix}-preset`}
            value={config.preset}
            onChange={(e) => {
              const nextPreset = e.target.value as AlertTonePresetId;
              onUpdate({
                ...config,
                preset: nextPreset,
              });
            }}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none min-h-[40px]"
          >
            {presets.map((presetId) => (
              <option
                key={presetId}
                value={presetId}
                disabled={presetId === 'custom' && !config.customDataUrl}
              >
                {presetId === 'custom' && !config.customDataUrl
                  ? 'Audio Perangkat Kustom (Unggah file terlebih dahulu)'
                  : ALERT_TONE_PRESET_LABELS[presetId]}
              </option>
            ))}
          </select>
        </div>

        {/* Device Upload + Reset Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 rounded-lg bg-blue-700 dark:bg-sky-500 px-3.5 py-2 text-xs font-semibold text-white dark:text-slate-950 hover:bg-blue-800 dark:hover:bg-sky-400 transition-colors whitespace-nowrap cursor-pointer min-h-[38px]">
            <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {uploading
                ? 'Memproses Audio...'
                : 'Unggah Nada dari Perangkat (MP3/WAV)'}
            </span>
            <input
              data-testid={`upload-alert-${testPrefix}-input`}
              type="file"
              accept="audio/*"
              disabled={uploading}
              onChange={onUploadFile}
              className="sr-only"
            />
          </label>

          {isModified && (
            <button
              type="button"
              data-testid={`reset-alert-${testPrefix}-btn`}
              onClick={onResetDefault}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer min-h-[38px]"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Reset Default
            </button>
          )}
        </div>

        {/* Active custom audio indicator */}
        {config.customDataUrl && (
          <div
            data-testid={`alert-${testPrefix}-custom-file`}
            className="rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-2 flex items-center justify-between gap-2 text-xs"
          >
            <div className="min-w-0">
              <span className="font-semibold text-emerald-900 dark:text-emerald-200 block truncate">
                {config.customName || 'Audio Kustom Perangkat'}
              </span>
              <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                {config.preset === 'custom'
                  ? 'Aktif digunakan dari penyimpanan perangkat'
                  : 'Tersimpan · Pilih Audio Kustom untuk memutar file ini'}
              </span>
            </div>
            <button
              type="button"
              data-testid={`remove-alert-${testPrefix}-btn`}
              aria-label={`Hapus file audio kustom ${title}`}
              onClick={onRemoveCustom}
              className="inline-flex items-center gap-1 rounded-md border border-red-200 dark:border-red-900/50 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Hapus
            </button>
          </div>
        )}
      </div>

      {/* Volume Control */}
      <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800/80">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
          <label
            htmlFor={`alert-${testPrefix}-volume-range`}
            className="inline-flex items-center gap-1.5"
          >
            <Volume2 className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            Volume {title}
          </label>
          <span
            data-testid={`alert-${testPrefix}-volume-value`}
            className="font-mono tabular-nums text-blue-700 dark:text-sky-400"
          >
            {Math.round(config.volume * 100)}%
          </span>
        </div>
        <input
          id={`alert-${testPrefix}-volume-range`}
          data-testid={`alert-${testPrefix}-volume`}
          type="range"
          min={0.05}
          max={1}
          step={0.05}
          disabled={!config.enabled}
          value={config.volume}
          onChange={(e) =>
            onUpdate({
              ...config,
              volume: Number(e.target.value),
            })
          }
          className="w-full accent-blue-700 dark:accent-sky-400 disabled:opacity-45 cursor-pointer"
        />
      </div>
    </div>
  );
}

export function AlertTonesSettingsCard({
  value,
  isMasterAdmin,
  onChange,
  onPreviewTone,
  variant = 'card',
}: AlertTonesSettingsCardProps) {
  const prefs = normalizeAlertSoundPreferences(value);
  const [uploadingChannel, setUploadingChannel] = useState<AlertToneChannel | null>(
    null
  );
  const [previewingChannel, setPreviewingChannel] = useState<AlertToneChannel | null>(
    null
  );
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const handleUploadForChannel = async (
    channel: AlertToneChannel,
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const looksLikeAudio =
      (file.type && file.type.startsWith('audio/')) ||
      /\.(mp3|wav|ogg|m4a|aac|flac|webm)$/i.test(file.name);
    if (!looksLikeAudio) {
      setFeedback({
        type: 'error',
        message:
          'Format file tidak valid. Pilih file audio (MP3, WAV, OGG, M4A, atau AAC) dari perangkat Anda.',
      });
      return;
    }

    setUploadingChannel(channel);
    setFeedback(null);
    try {
      const processed = await compressAudioFileToDataUrl(file);
      const nextItem: AlertToneItemConfig = {
        ...(channel === 'notification' ? prefs.notification : prefs.incomingMessage),
        enabled: true,
        preset: 'custom',
        customDataUrl: processed.dataUrl,
        customName: processed.name,
      };
      onChange({
        ...prefs,
        ...(channel === 'notification'
          ? { notification: nextItem }
          : { incomingMessage: nextItem }),
      });
      setFeedback({
        type: 'success',
        message: `${
          channel === 'notification' ? 'Nada Notifikasi' : 'Nada Pesan Masuk'
        } berhasil diperbarui (${processed.name}${
          processed.wasCompressed ? ' · dioptimalkan otomatis' : ''
        }).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal membaca file audio dari perangkat.',
      });
    } finally {
      setUploadingChannel(null);
    }
  };

  const handlePreview = (channel: AlertToneChannel, item: AlertToneItemConfig) => {
    setPreviewingChannel(channel);
    onPreviewTone(channel, item);
    window.setTimeout(() => {
      setPreviewingChannel((prev) => (prev === channel ? null : prev));
    }, 850);
  };

  const containerClass =
    variant === 'card'
      ? 'rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4'
      : 'pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4';

  return (
    <section
      aria-label="Pengaturan Nada Notifikasi dan Nada Pesan Masuk"
      data-testid="alert-tones-settings-section"
      className={containerClass}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
            Nada Notifikasi &amp; Nada Pesan Masuk
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isMasterAdmin
              ? 'Atur bunyi peringatan saat notifikasi pendaftaran/Mode Pro atau pesan laporan sekolah masuk. Anda dapat memilih nada bawaan maupun mengunggah file audio dari perangkat.'
              : 'Atur bunyi peringatan saat pembaruan akun/status Mode Pro atau balasan pesan dari Master Admin masuk. Mendukung pilihan bawaan maupun unggah MP3/WAV dari perangkat.'}
          </p>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          data-testid="alert-tones-feedback"
          className={`rounded-lg border px-3.5 py-2.5 text-xs font-medium flex items-center gap-2 ${
            feedback.type === 'error'
              ? 'border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300'
              : 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <AlertToneChannelBlock
          channel="notification"
          title="Nada Notifikasi"
          description={
            isMasterAdmin
              ? 'Berbunyi otomatis ketika terdapat pendaftaran sekolah baru atau verifikasi Mode Pro masuk.'
              : 'Berbunyi otomatis saat terdapat notifikasi pembaruan akun atau status Mode Pro.'
          }
          config={prefs.notification}
          defaultPreset={DEFAULT_ALERT_SOUND_PREFERENCES.notification.preset}
          presets={NOTIFICATION_PRESET_OPTIONS}
          testPrefix="notification"
          uploading={uploadingChannel === 'notification'}
          previewing={previewingChannel === 'notification'}
          onUpdate={(nextItem) =>
            onChange({
              ...prefs,
              notification: nextItem,
            })
          }
          onUploadFile={(e) => void handleUploadForChannel('notification', e)}
          onResetDefault={() => {
            onChange({
              ...prefs,
              notification: { ...DEFAULT_ALERT_SOUND_PREFERENCES.notification },
            });
            setFeedback({
              type: 'success',
              message: 'Nada Notifikasi dikembalikan ke pengaturan default.',
            });
          }}
          onRemoveCustom={() => {
            onChange({
              ...prefs,
              notification: {
                ...prefs.notification,
                preset: DEFAULT_ALERT_SOUND_PREFERENCES.notification.preset,
                customDataUrl: null,
                customName: null,
              },
            });
            setFeedback({
              type: 'success',
              message: 'File audio kustom Nada Notifikasi dihapus.',
            });
          }}
          onPreview={() => handlePreview('notification', prefs.notification)}
        />

        <AlertToneChannelBlock
          channel="incoming_message"
          title="Nada Pesan Masuk"
          description={
            isMasterAdmin
              ? 'Berbunyi otomatis setiap kali Admin Sekolah mengirim pesan baru pada Laporan Pelanggan.'
              : 'Berbunyi otomatis setiap kali Master Admin membalas pesan pada Hubungi Master Admin.'
          }
          config={prefs.incomingMessage}
          defaultPreset={DEFAULT_ALERT_SOUND_PREFERENCES.incomingMessage.preset}
          presets={INCOMING_MESSAGE_PRESET_OPTIONS}
          testPrefix="message"
          uploading={uploadingChannel === 'incoming_message'}
          previewing={previewingChannel === 'incoming_message'}
          onUpdate={(nextItem) =>
            onChange({
              ...prefs,
              incomingMessage: nextItem,
            })
          }
          onUploadFile={(e) => void handleUploadForChannel('incoming_message', e)}
          onResetDefault={() => {
            onChange({
              ...prefs,
              incomingMessage: {
                ...DEFAULT_ALERT_SOUND_PREFERENCES.incomingMessage,
              },
            });
            setFeedback({
              type: 'success',
              message: 'Nada Pesan Masuk dikembalikan ke pengaturan default.',
            });
          }}
          onRemoveCustom={() => {
            onChange({
              ...prefs,
              incomingMessage: {
                ...prefs.incomingMessage,
                preset: DEFAULT_ALERT_SOUND_PREFERENCES.incomingMessage.preset,
                customDataUrl: null,
                customName: null,
              },
            });
            setFeedback({
              type: 'success',
              message: 'File audio kustom Nada Pesan Masuk dihapus.',
            });
          }}
          onPreview={() =>
            handlePreview('incoming_message', prefs.incomingMessage)
          }
        />
      </div>
    </section>
  );
}
