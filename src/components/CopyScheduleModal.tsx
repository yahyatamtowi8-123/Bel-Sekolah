import { useEffect, useState, type FormEvent } from 'react';
import { Copy, X } from 'lucide-react';
import type { DayKey } from '../types/bell';
import { ORDERED_DAYS } from '../utils/scheduleLogic';

interface CopyScheduleModalProps {
  open: boolean;
  sourceDay: DayKey;
  sourceCount: number;
  onClose: () => void;
  onConfirmCopy: (targetDays: DayKey[]) => void;
}

export function CopyScheduleModal({
  open,
  sourceDay,
  sourceCount,
  onClose,
  onConfirmCopy,
}: CopyScheduleModalProps) {
  const [selectedDays, setSelectedDays] = useState<DayKey[]>([]);

  useEffect(() => {
    if (open) {
      setSelectedDays([]);
    }
  }, [open, sourceDay]);

  if (!open) return null;

  const sourceDayLabel =
    ORDERED_DAYS.find((d) => d.key === sourceDay)?.label ?? sourceDay;

  const toggleDay = (day: DayKey) => {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (selectedDays.length === 0) return;
    onConfirmCopy(selectedDays);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="copy-schedule-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Copy className="h-5 w-5 text-blue-700 dark:text-sky-400" aria-hidden="true" />
            <h2
              id="copy-schedule-title"
              className="text-base font-bold text-slate-900 dark:text-white"
            >
              Salin Jadwal Hari {sourceDayLabel}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog salin jadwal"
            className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Pilih hari tujuan untuk menyalin{' '}
            <span className="font-semibold text-slate-900 dark:text-white">
              {sourceCount} sesi jadwal
            </span>{' '}
            dari hari {sourceDayLabel}. Jadwal lama pada hari tujuan akan digantikan.
          </p>

          <div className="grid grid-cols-2 gap-2.5">
            {ORDERED_DAYS.filter((d) => d.key !== sourceDay).map((day) => {
              const checked = selectedDays.includes(day.key);
              return (
                <label
                  key={day.key}
                  className={`flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm font-medium cursor-pointer transition-colors ${
                    checked
                      ? 'border-blue-600 dark:border-sky-400 bg-blue-50 dark:bg-sky-950/40 text-blue-900 dark:text-sky-200'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleDay(day.key)}
                    className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-blue-700 focus:ring-blue-600"
                  />
                  <span>{day.label}</span>
                </label>
              );
            })}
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
              disabled={selectedDays.length === 0}
              className="rounded-lg bg-blue-700 dark:bg-sky-500 dark:text-slate-950 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 dark:hover:bg-sky-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              Salin ke {selectedDays.length} Hari
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
