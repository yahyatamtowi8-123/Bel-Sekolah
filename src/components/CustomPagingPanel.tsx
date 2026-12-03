import { useState, type FormEvent } from 'react';
import {
  BookmarkPlus,
  Crown,
  Languages,
  Lock,
  Megaphone,
  Play,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { CUSTOM_PAGING_TEMPLATES } from '../data/defaultSchedules';
import type {
  CustomAnnouncementPreset,
  PlaybackRequest,
} from '../types/bell';
import { translateIdToEn } from '../utils/idToEnTranslator';

interface CustomPagingPanelProps {
  isProActive: boolean;
  customPresets: CustomAnnouncementPreset[];
  onBroadcast: (request: PlaybackRequest) => void;
  onSavePreset: (preset: Omit<CustomAnnouncementPreset, 'id' | 'createdAt'>) => void;
  onDeletePreset: (id: string) => void;
  onGoToProMenu: () => void;
}

export function CustomPagingPanel({
  isProActive,
  customPresets,
  onBroadcast,
  onSavePreset,
  onDeletePreset,
  onGoToProMenu,
}: CustomPagingPanelProps) {
  const [title, setTitle] = useState('Pengumuman Khusus Sekolah');
  const [textId, setTextId] = useState('');
  const [textEn, setTextEn] = useState('');
  const [autoTranslate, setAutoTranslate] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(true);

  const handleChangeId = (nextId: string) => {
    setTextId(nextId);
    if (autoTranslate) {
      setTextEn(translateIdToEn(nextId));
    }
  };

  const handleChangeEn = (nextEn: string) => {
    setTextEn(nextEn);
    if (autoTranslate && nextEn.trim().length > 0) {
      setAutoTranslate(false);
    }
  };

  const handleToggleAutoTranslate = () => {
    setAutoTranslate((prev) => {
      const next = !prev;
      if (next && textId.trim()) {
        setTextEn(translateIdToEn(textId));
      }
      return next;
    });
  };

  const handleSyncTranslateNow = () => {
    setAutoTranslate(true);
    setTextEn(translateIdToEn(textId));
  };

  const applyTemplate = (tpl: {
    title: string;
    textId: string;
    textEn: string;
  }) => {
    setTitle(tpl.title);
    setTextId(tpl.textId);
    setTextEn(tpl.textEn);
    setAutoTranslate(true);
    setError(null);
    setExpanded(true);
  };

  const handleBroadcast = (e: FormEvent) => {
    e.preventDefault();
    if (textId.trim().length < 5 && textEn.trim().length < 5) {
      setError('Isi minimal satu teks pengumuman (ID atau EN) sebelum menyiarkan.');
      return;
    }
    setError(null);
    onBroadcast({
      title: title.trim() || 'Pengumuman Langsung',
      source: 'paging',
      textId: textId.trim(),
      textEn: textEn.trim(),
    });
  };

  const handleSavePreset = () => {
    if (
      title.trim().length < 2 ||
      (textId.trim().length < 5 && textEn.trim().length < 5)
    ) {
      setError('Judul dan isi pengumuman harus diisi untuk menyimpan preset.');
      return;
    }
    setError(null);
    onSavePreset({
      title: title.trim(),
      textId: textId.trim(),
      textEn: textEn.trim(),
    });
  };

  if (!isProActive) {
    return (
      <section
        data-testid="studio-pro-locked"
        aria-label="Studio Siaran Langsung Terkunci Mode Pro"
        className="rounded-xl bg-white dark:bg-slate-900 border border-amber-300/70 dark:border-amber-700/50 p-6 sm:p-8 text-center space-y-4"
      >
        <div className="mx-auto h-12 w-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex items-center justify-center">
          <Lock
            className="h-6 w-6 text-amber-600 dark:text-amber-400"
            aria-hidden="true"
          />
        </div>
        <div className="max-w-lg mx-auto space-y-1.5">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            Studio Siaran Langsung Terkunci (Khusus Mode Pro)
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Fitur Studio Siaran Langsung, templat panggilan cepat, dan siaran teks bebas otomatis tersedia pada akun sekolah yang telah mengaktifkan <strong>Mode Pro</strong>.
          </p>
        </div>
        <div>
          <button
            type="button"
            data-testid="studio-unlock-pro-btn"
            onClick={onGoToProMenu}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer"
          >
            <Crown className="h-4 w-4" aria-hidden="true" />
            Aktifkan Mode Pro Sekarang
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Siaran Pengumuman Bebas Dwibahasa"
      className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
    >
      <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 dark:bg-sky-950/60 text-blue-700 dark:text-sky-400 border border-blue-200 dark:border-sky-800">
            <Megaphone className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Studio Pengumuman Langsung (Live Paging Dwibahasa)
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Ketik pengumuman Bahasa Indonesia untuk diterjemahkan otomatis secara langsung ke Bahasa Inggris (100% offline), lalu siarkan dengan bel pembuka dan penutup.
            </p>
          </div>
        </div>

        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {expanded ? 'Tutup Studio Siaran' : 'Buka Studio Siaran'}
        </button>
      </div>

      {/* Quick Template Strip */}
      <div className="px-5 pb-4 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">
          Templat Cepat:
        </span>
        {CUSTOM_PAGING_TEMPLATES.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            onClick={() => applyTemplate(tpl)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer"
          >
            {tpl.title}
          </button>
        ))}

        {customPresets.map((preset) => (
          <div
            key={preset.id}
            className="inline-flex items-center rounded-lg border border-blue-200 dark:border-sky-800 bg-blue-50/70 dark:bg-sky-950/40 overflow-hidden"
          >
            <button
              type="button"
              onClick={() => applyTemplate(preset)}
              className="px-3 py-1.5 text-xs font-semibold text-blue-800 dark:text-sky-300 hover:bg-blue-100 dark:hover:bg-sky-900/50 transition-colors whitespace-nowrap cursor-pointer"
            >
              {preset.title}
            </button>
            <button
              type="button"
              onClick={() => onDeletePreset(preset.id)}
              aria-label={`Hapus preset ${preset.title}`}
              className="px-2 py-1.5 text-blue-600 dark:text-sky-400 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>

      {expanded && (
        <form
          onSubmit={handleBroadcast}
          className="p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 space-y-4"
        >
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2 text-xs font-medium text-red-800 dark:text-red-200"
            >
              {error}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="flex-1">
              <label
                htmlFor="paging-title"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Judul Pengumuman (untuk Riwayat & Preset)
              </label>
              <input
                id="paging-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Panggilan Perwakilan Kelas"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                aria-pressed={autoTranslate}
                onClick={handleToggleAutoTranslate}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  autoTranslate
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50'
                }`}
              >
                <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                {autoTranslate ? 'Auto-Terjemah ID → EN: Aktif' : 'Edit Inggris Manual'}
              </button>

              {!autoTranslate && (
                <button
                  type="button"
                  onClick={handleSyncTranslateNow}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-sky-800 bg-blue-50 dark:bg-sky-950/40 px-3 py-2 text-xs font-semibold text-blue-800 dark:text-sky-300 hover:bg-blue-100 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Sinkronkan dari ID
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="paging-text-id"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Teks Pengumuman Bahasa Indonesia
              </label>
              <textarea
                id="paging-text-id"
                rows={3}
                value={textId}
                onChange={(e) => handleChangeId(e.target.value)}
                placeholder="Perhatian, kepada seluruh siswa harap segera menuju aula sekolah sekarang juga."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="paging-text-en"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Teks Pengumuman Bahasa Inggris
                </label>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {autoTranslate ? 'Diperbarui otomatis dari ID' : 'Disunting manual'}
                </span>
              </div>
              <textarea
                id="paging-text-en"
                rows={3}
                value={textEn}
                onChange={(e) => handleChangeEn(e.target.value)}
                placeholder="Terjemahan Bahasa Inggris akan muncul otomatis saat Anda mengetik..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleSavePreset}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer"
            >
              <BookmarkPlus className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              Simpan Sebagai Preset
            </button>

            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 dark:bg-sky-500 dark:text-slate-950 px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-blue-800 dark:hover:bg-sky-400 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              Siarkan Sekarang
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
