import { useMemo, useState } from 'react';
import {
  Clock,
  Copy,
  Lock,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  Volume2,
} from 'lucide-react';
import type {
  DayKey,
  PlaybackRequest,
  ScheduleItem,
  ScheduleProfileId,
  SessionCategory,
  WeeklySchedule,
} from '../types/bell';
import {
  ORDERED_DAYS,
  VALID_CATEGORIES,
  VALID_PROFILES,
  sortScheduleItems,
} from '../utils/scheduleLogic';
import {
  BELL_TONE_LABELS,
  CATEGORY_META,
  SCHEDULE_PROFILE_META,
} from '../utils/categoryMeta';
import { isScheduleProfileLocked } from '../utils/proTierLogic';

interface ScheduleManagerProps {
  activeProfile: ScheduleProfileId;
  onSelectProfile: (profile: ScheduleProfileId) => void;
  isProActive: boolean;
  onLockedFeature: (featureName: string) => void;
  schedules: WeeklySchedule;
  activeDay: DayKey;
  todayDayKey: DayKey | null;
  activeSessionId: string | null;
  onSelectDay: (day: DayKey) => void;
  onAddClick: () => void;
  onEditClick: (item: ScheduleItem) => void;
  onDeleteItem: (day: DayKey, id: string) => void;
  onToggleItemEnabled: (day: DayKey, id: string) => void;
  onCopyClick: () => void;
  onShiftDayTime: (day: DayKey, deltaMinutes: number) => void;
  onPreviewItem: (request: PlaybackRequest) => void;
}

export function ScheduleManager({
  activeProfile,
  onSelectProfile,
  isProActive,
  onLockedFeature,
  schedules,
  activeDay,
  todayDayKey,
  activeSessionId,
  onSelectDay,
  onAddClick,
  onEditClick,
  onDeleteItem,
  onToggleItemEnabled,
  onCopyClick,
  onShiftDayTime,
  onPreviewItem,
}: ScheduleManagerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<
    SessionCategory | 'all'
  >('all');

  const dayItems = useMemo(
    () => sortScheduleItems(schedules[activeDay] ?? []),
    [schedules, activeDay]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dayItems.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.time.includes(q) ||
        item.textId.toLowerCase().includes(q) ||
        item.textEn.toLowerCase().includes(q)
      );
    });
  }, [dayItems, searchQuery, categoryFilter]);

  const activeDayLabel =
    ORDERED_DAYS.find((d) => d.key === activeDay)?.label ?? activeDay;

  return (
    <section
      aria-label="Manajemen Jadwal Pelajaran"
      className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
    >
      {/* Profile Selector Strip */}
      <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
            Profil Jadwal Aktif
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {SCHEDULE_PROFILE_META[activeProfile].description}
          </p>
        </div>

        <div
          role="group"
          aria-label="Pilih Profil Jadwal"
          className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg overflow-x-auto"
        >
          {VALID_PROFILES.map((profile) => {
            const isSelected = activeProfile === profile;
            const locked = isScheduleProfileLocked(profile, isProActive);
            return (
              <button
                key={profile}
                type="button"
                data-testid={`profile-btn-${profile}`}
                aria-pressed={isSelected}
                onClick={() => {
                  if (locked) {
                    onLockedFeature(
                      `Profil Jadwal Aktif: ${SCHEDULE_PROFILE_META[profile].label}`
                    );
                    return;
                  }
                  onSelectProfile(profile);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  locked
                    ? 'text-slate-500 dark:text-slate-400 opacity-85 hover:text-amber-700 dark:hover:text-amber-300'
                    : isSelected
                    ? 'bg-white dark:bg-slate-900 text-blue-800 dark:text-sky-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>{SCHEDULE_PROFILE_META[profile].label}</span>
                {locked && (
                  <Lock
                    className="h-3 w-3 text-amber-600 dark:text-amber-400"
                    aria-label="Terkunci Mode Pro"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Header & Primary Schedule Actions */}
      <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Jadwal Bel Sekolah Harian
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            {dayItems.length} total sesi pada hari {activeDayLabel} ·{' '}
            {dayItems.filter((i) => i.enabled).length} sesi aktif
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap items-center max-w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden">
            <span className="px-2.5 py-2 text-xs font-semibold text-slate-500 dark:text-slate-400 border-r border-slate-200 dark:border-slate-700 flex items-center gap-1 whitespace-nowrap">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Geser Waktu:
            </span>
            <button
              type="button"
              onClick={() => onShiftDayTime(activeDay, -15)}
              disabled={dayItems.length === 0}
              className="px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer border-r border-slate-200 dark:border-slate-700"
            >
              -15 mnt
            </button>
            <button
              type="button"
              onClick={() => onShiftDayTime(activeDay, 15)}
              disabled={dayItems.length === 0}
              className="px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
            >
              +15 mnt
            </button>
          </div>

          <button
            type="button"
            onClick={onCopyClick}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Copy className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            Salin Jadwal
          </button>

          <button
            type="button"
            onClick={onAddClick}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 dark:bg-sky-500 dark:text-slate-950 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-blue-800 dark:hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tambah Jadwal
          </button>
        </div>
      </div>

      {/* Day Tabs (Senin - Sabtu) & Filters */}
      <div className="px-5 py-3.5 bg-slate-50/70 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Pilih Hari Jadwal"
          className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg overflow-x-auto"
        >
          {ORDERED_DAYS.map((day) => {
            const isSelected = activeDay === day.key;
            const isToday = todayDayKey === day.key;
            return (
              <button
                key={day.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onSelectDay(day.key)}
                className={`px-3.5 py-1.5 rounded-md text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-white dark:bg-slate-900 text-blue-800 dark:text-sky-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {day.label}
                {isToday ? ' (Hari Ini)' : ''}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative">
            <Search
              className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari jadwal atau teks..."
              aria-label="Cari jadwal pelajaran"
              className="w-full sm:w-60 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter kategori sesi"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as SessionCategory | 'all')
            }
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm text-slate-700 dark:text-slate-200 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">Semua Kategori</option>
            {VALID_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_META[cat].label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Schedule Table / List */}
      {filteredItems.length === 0 ? (
        <div className="p-10 text-center">
          <Volume2
            className="h-8 w-8 text-slate-300 dark:text-slate-700 mx-auto"
            aria-hidden="true"
          />
          <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
            {dayItems.length === 0
              ? `Belum ada jadwal pada hari ${activeDayLabel}`
              : 'Tidak ada jadwal yang cocok dengan pencarian'}
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {dayItems.length === 0
              ? 'Tambahkan sesi baru atau salin jadwal dari hari lain.'
              : 'Coba ubah kata kunci pencarian atau filter kategori.'}
          </p>
          {dayItems.length === 0 && (
            <button
              type="button"
              onClick={onAddClick}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Tambah Jadwal Pertama
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {filteredItems.map((item) => {
            const meta = CATEGORY_META[item.category];
            const isCurrentActive =
              activeProfile !== 'libur' &&
              activeDay === todayDayKey &&
              item.id === activeSessionId;

            return (
              <div
                key={item.id}
                className={`p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
                  isCurrentActive
                    ? 'bg-blue-50/50 dark:bg-sky-950/30'
                    : item.enabled
                    ? 'bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/50'
                    : 'bg-slate-50/60 dark:bg-slate-950/40 opacity-70'
                }`}
              >
                <div className="flex items-start gap-4 min-w-0 flex-1">
                  <div className="pt-0.5 shrink-0">
                    <div className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white">
                      {item.time}
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                        {item.name}
                      </h3>
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${meta.textClass}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${meta.dotColorClass}`}
                          aria-hidden="true"
                        />
                        {meta.label}
                      </span>
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {BELL_TONE_LABELS[item.bellTone]}
                      </span>
                      {isCurrentActive && (
                        <>
                          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-xs font-semibold text-blue-700 dark:text-sky-400">
                            Sesi Berjalan
                          </span>
                        </>
                      )}
                    </div>

                    <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs text-slate-600 dark:text-slate-400">
                      <div>
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          ID:{' '}
                        </span>
                        <span>{item.textId}</span>
                      </div>
                      <div>
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          EN:{' '}
                        </span>
                        <span className="italic">{item.textEn}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onPreviewItem({
                        title: `${item.time} · ${item.name}`,
                        source: 'preview',
                        textId: item.textId,
                        textEn: item.textEn,
                        bellTone: item.bellTone,
                      })
                    }
                    aria-label={`Tes Full Siklus untuk ${item.name}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-sky-800 bg-blue-50 dark:bg-sky-950/40 px-3 py-1.5 text-xs font-semibold text-blue-800 dark:text-sky-300 hover:bg-blue-100 dark:hover:bg-sky-900/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    Tes Full Siklus (Preview)
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleItemEnabled(activeDay, item.id)}
                    aria-label={`${
                      item.enabled ? 'Nonaktifkan' : 'Aktifkan'
                    } ${item.name}`}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      item.enabled
                        ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {item.enabled ? 'Aktif' : 'Nonaktif'}
                  </button>

                  <button
                    type="button"
                    onClick={() => onEditClick(item)}
                    aria-label={`Edit ${item.name}`}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteItem(activeDay, item.id)}
                    aria-label={`Hapus ${item.name}`}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-1.5 text-slate-500 dark:text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 hover:border-red-200 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
