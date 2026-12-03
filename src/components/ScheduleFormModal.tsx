import { useEffect, useState, type FormEvent } from 'react';
import { Languages, RefreshCw, X } from 'lucide-react';
import type {
  ScheduleItem,
  SessionBellTone,
  SessionCategory,
} from '../types/bell';
import {
  BELL_TONE_LABELS,
  CATEGORY_META,
} from '../utils/categoryMeta';
import { translateIdToEn } from '../utils/idToEnTranslator';
import {
  VALID_BELL_TONES,
  VALID_CATEGORIES,
  validateScheduleFormInput,
} from '../utils/scheduleLogic';

interface ScheduleFormModalProps {
  open: boolean;
  dayLabel: string;
  initialItem: ScheduleItem | null;
  onClose: () => void;
  onSave: (data: Omit<ScheduleItem, 'id'>, existingId?: string) => void;
}

export function ScheduleFormModal({
  open,
  dayLabel,
  initialItem,
  onClose,
  onSave,
}: ScheduleFormModalProps) {
  const [time, setTime] = useState('07:00');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<SessionCategory>('pergantian');
  const [bellTone, setBellTone] = useState<SessionBellTone>('standar');
  const [textId, setTextId] = useState('');
  const [textEn, setTextEn] = useState('');
  const [autoTranslate, setAutoTranslate] = useState(true);
  const [enabled, setEnabled] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    if (initialItem) {
      setTime(initialItem.time);
      setName(initialItem.name);
      setCategory(initialItem.category);
      setBellTone(initialItem.bellTone);
      setTextId(initialItem.textId);
      setTextEn(initialItem.textEn);
      setAutoTranslate(true);
      setEnabled(initialItem.enabled);
    } else {
      const defaultId =
        'Perhatian, saatnya jam pelajaran berikutnya akan segera dimulai. Kepada seluruh siswa diharapkan masuk ke dalam kelas dengan tertib.';
      setTime('07:00');
      setName('');
      setCategory('pergantian');
      setBellTone('standar');
      setTextId(defaultId);
      setTextEn(translateIdToEn(defaultId));
      setAutoTranslate(true);
      setEnabled(true);
    }
    setErrors({});
  }, [open, initialItem]);

  if (!open) return null;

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

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const validationErrors = validateScheduleFormInput({
      time,
      name,
      textId,
      textEn,
    });
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    onSave(
      {
        time,
        name: name.trim(),
        category,
        bellTone,
        textId: textId.trim(),
        textEn: textEn.trim(),
        enabled,
      },
      initialItem?.id
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="schedule-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden my-4 sm:my-8 max-h-[92dvh] flex flex-col">
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div>
            <h2
              id="schedule-modal-title"
              className="text-lg font-bold text-slate-900 dark:text-white"
            >
              {initialItem
                ? `Edit Jadwal — ${dayLabel}`
                : `Tambah Jadwal Baru — ${dayLabel}`}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Mengubah teks Bahasa Indonesia otomatis menerjemahkan teks Bahasa Inggris secara langsung.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form jadwal"
            className="rounded-lg p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="sched-time"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Waktu (JJ:MM)
              </label>
              <input
                id="sched-time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              />
              {errors.time && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.time}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="sched-name"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Nama Sesi / Jam Pelajaran
              </label>
              <input
                id="sched-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Jam Pelajaran Ke-1"
                required
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              />
              {errors.name && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.name}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="sched-category"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Kategori Sesi
              </label>
              <select
                id="sched-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as SessionCategory)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              >
                {VALID_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_META[cat].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="sched-bell-tone"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Pilihan Jenis Nada Bel
              </label>
              <select
                id="sched-bell-tone"
                value={bellTone}
                onChange={(e) => setBellTone(e.target.value as SessionBellTone)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              >
                {VALID_BELL_TONES.map((tone) => (
                  <option key={tone} value={tone}>
                    {BELL_TONE_LABELS[tone]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="sched-text-id"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Teks Pengumuman Bahasa Indonesia
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-pressed={autoTranslate}
                  onClick={handleToggleAutoTranslate}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    autoTranslate
                      ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Languages className="h-3 w-3" aria-hidden="true" />
                  {autoTranslate ? 'Auto-Terjemah ID → EN: Aktif' : 'Edit Inggris Manual'}
                </button>
                {!autoTranslate && (
                  <button
                    type="button"
                    onClick={handleSyncTranslateNow}
                    className="inline-flex items-center gap-1 rounded-md border border-blue-200 dark:border-sky-800 bg-blue-50 dark:bg-sky-950/40 px-2 py-1 text-[11px] font-semibold text-blue-800 dark:text-sky-300 hover:bg-blue-100 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Sinkronkan dari ID
                  </button>
                )}
              </div>
            </div>
            <textarea
              id="sched-text-id"
              rows={3}
              value={textId}
              onChange={(e) => handleChangeId(e.target.value)}
              placeholder="Perhatian, saatnya jam pelajaran ke-1 akan segera dimulai..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
            />
            {errors.textId && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.textId}</p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="sched-text-en"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Teks Pengumuman Bahasa Inggris
              </label>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {autoTranslate ? 'Diterjemahkan otomatis dari ID' : 'Disunting manual'}
              </span>
            </div>
            <textarea
              id="sched-text-en"
              rows={3}
              value={textEn}
              onChange={(e) => handleChangeEn(e.target.value)}
              placeholder="Terjemahan Bahasa Inggris akan muncul otomatis saat Anda mengetik..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
            />
            {errors.textEn && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.textEn}</p>
            )}
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <input
              id="sched-enabled"
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-blue-700 focus:ring-blue-600"
            />
            <label
              htmlFor="sched-enabled"
              className="text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Aktifkan jadwal ini untuk pemutaran otomatis
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-700 dark:bg-sky-500 dark:text-slate-950 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 dark:hover:bg-sky-400 transition-colors cursor-pointer"
            >
              Simpan Jadwal
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
