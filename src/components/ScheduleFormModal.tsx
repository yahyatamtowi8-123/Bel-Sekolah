import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type {
  ScheduleItem,
  SessionBellTone,
  SessionCategory,
} from '../types/bell';
import {
  BELL_TONE_LABELS,
  CATEGORY_META,
} from '../utils/categoryMeta';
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
      setEnabled(initialItem.enabled);
    } else {
      setTime('07:00');
      setName('');
      setCategory('pergantian');
      setBellTone('standar');
      setTextId(
        'Perhatian, saatnya jam pelajaran berikutnya akan segera dimulai. Kepada seluruh siswa diharapkan masuk ke dalam kelas dengan tertib.'
      );
      setTextEn(
        'Attention please, the next period is about to begin. All students are expected to enter the classroom orderly.'
      );
      setEnabled(true);
    }
    setErrors({});
  }, [open, initialItem]);

  if (!open) return null;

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
    >
      <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden my-8">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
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
              Atur waktu presisi serta teks pengumuman Bahasa Indonesia dan Bahasa Inggris.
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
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
            <label
              htmlFor="sched-text-id"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Teks Pengumuman Bahasa Indonesia
            </label>
            <textarea
              id="sched-text-id"
              rows={3}
              value={textId}
              onChange={(e) => setTextId(e.target.value)}
              placeholder="Perhatian, saatnya jam pelajaran ke-1 akan segera dimulai..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
            />
            {errors.textId && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.textId}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="sched-text-en"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Teks Pengumuman Bahasa Inggris
            </label>
            <textarea
              id="sched-text-en"
              rows={3}
              value={textEn}
              onChange={(e) => setTextEn(e.target.value)}
              placeholder="Attention please, the first period is about to begin..."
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
