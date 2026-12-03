import { Check, Lock, Palette, Sparkles, Type, UserCheck } from 'lucide-react';
import type { AppearanceSettings } from '../types/bell';
import {
  BACKGROUND_ACCENT_PRESETS,
  FONT_PRESETS,
  THEME_PRESETS,
} from '../utils/appearanceMeta';
import { isFontLocked, isThemeLocked } from '../utils/proTierLogic';

interface AppearancePanelProps {
  appearance: AppearanceSettings;
  isMasterAdmin: boolean;
  isProActive: boolean;
  onUpdateAppearance: (next: AppearanceSettings) => void;
  onToggleAuthorCredit: (visible: boolean) => void;
  onLockedFeature: (featureName: string) => void;
}

export function AppearancePanel({
  appearance,
  isMasterAdmin,
  isProActive,
  onUpdateAppearance,
  onToggleAuthorCredit,
  onLockedFeature,
}: AppearancePanelProps) {
  return (
    <div className="space-y-6" data-testid="appearance-panel">
      {/* Theme Selection */}
      <section
        aria-label="Pengaturan Tema Aplikasi"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
      >
        <div className="flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-4">
          <Palette className="h-5 w-5 text-blue-700 dark:text-sky-400" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Tema Warna & Mode Tampilan
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Pilih skema warna terang atau gelap sesuai pencahayaan ruang operator sekolah.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {THEME_PRESETS.map((theme) => {
            const locked = isThemeLocked(theme.id, isProActive);
            const selected = !locked && appearance.themeId === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                aria-pressed={selected}
                data-testid={`theme-option-${theme.id}`}
                onClick={() => {
                  if (locked) {
                    onLockedFeature(`Tema Warna: ${theme.label}`);
                    return;
                  }
                  onUpdateAppearance({
                    ...appearance,
                    themeId: theme.id,
                  });
                }}
                className={`rounded-xl border p-4 text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                  locked
                    ? 'border-slate-200 dark:border-slate-800 bg-slate-100/75 dark:bg-slate-950/70 opacity-85 hover:border-amber-400 dark:hover:border-amber-600'
                    : selected
                    ? 'border-blue-600 dark:border-sky-400 ring-2 ring-blue-600/20 dark:ring-sky-400/20 bg-blue-50/40 dark:bg-sky-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/50 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-6 w-6 rounded-md border border-slate-300/60 shadow-xs shrink-0"
                      style={{ backgroundColor: theme.previewBg }}
                    />
                    <span
                      className="h-6 w-6 rounded-md border border-slate-300/40 shadow-xs shrink-0"
                      style={{ backgroundColor: theme.previewAccent }}
                    />
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {locked && (
                      <Lock
                        className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400"
                        aria-label="Terkunci Mode Pro"
                      />
                    )}
                    {theme.isDark ? 'Mode Gelap' : 'Mode Terang'}
                  </span>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {theme.label}
                    </span>
                    {selected && (
                      <Check className="h-4 w-4 text-blue-700 dark:text-sky-400 shrink-0" aria-hidden="true" />
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                    {locked ? 'Khusus Mode Pro · Klik untuk membuka' : theme.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Typography / Font Picker */}
      <section
        aria-label="Pilihan Tampilan Font Text"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
      >
        <div className="flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-4">
          <Type className="h-5 w-5 text-blue-700 dark:text-sky-400" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Pilihan Font Text & Tipografi
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Klasik Akademik (Serif) menjadi pilihan default. Empat pilihan font modern tersedia pada Mode Pro.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {FONT_PRESETS.map((font) => {
            const locked = isFontLocked(font.id, isProActive);
            const selected = !locked && appearance.fontId === font.id;
            const isDefaultSerif = font.id === 'playfair_lora';
            return (
              <button
                key={font.id}
                type="button"
                aria-pressed={selected}
                data-testid={`font-option-${font.id}`}
                onClick={() => {
                  if (locked) {
                    onLockedFeature(`Pilihan Font: ${font.label}`);
                    return;
                  }
                  onUpdateAppearance({
                    ...appearance,
                    fontId: font.id,
                  });
                }}
                className={`rounded-xl border p-4 text-left transition-all cursor-pointer space-y-2.5 ${
                  locked
                    ? 'border-slate-200 dark:border-slate-800 bg-slate-100/75 dark:bg-slate-950/70 opacity-85 hover:border-amber-400 dark:hover:border-amber-600'
                    : selected
                    ? 'border-blue-600 dark:border-sky-400 ring-2 ring-blue-600/20 dark:ring-sky-400/20 bg-blue-50/40 dark:bg-sky-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/50 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-base font-bold text-slate-900 dark:text-white"
                    style={{ fontFamily: font.displayFamily }}
                  >
                    {font.label}
                  </span>
                  {locked ? (
                    <Lock
                      className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0"
                      aria-label="Terkunci Mode Pro"
                    />
                  ) : selected ? (
                    <Check className="h-4 w-4 text-blue-700 dark:text-sky-400 shrink-0" aria-hidden="true" />
                  ) : null}
                </div>
                <p
                  className="text-xs text-slate-600 dark:text-slate-400"
                  style={{ fontFamily: font.sansFamily }}
                >
                  {isDefaultSerif
                    ? `Default Aplikasi · ${font.description}`
                    : locked
                    ? 'Khusus Mode Pro · Klik untuk membuka'
                    : font.description}
                </p>
                <div
                  className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300"
                  style={{ fontFamily: font.sansFamily }}
                >
                  Aa Bb Cc · 07:00 Jam Pertama
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Lively Background Accents */}
      <section
        aria-label="Aksen Latar Belakang Aplikasi"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
      >
        <div className="flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-4">
          <Sparkles className="h-5 w-5 text-blue-700 dark:text-sky-400" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Aksen Latar Belakang Aplikasi
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Tambahkan efek pendar cahaya atau pola akustik lembut agar tampilan terasa lebih hidup.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {BACKGROUND_ACCENT_PRESETS.map((preset) => {
            const selected = appearance.bgAccent === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={selected}
                onClick={() =>
                  onUpdateAppearance({
                    ...appearance,
                    bgAccent: preset.id,
                  })
                }
                className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                  selected
                    ? 'border-blue-600 dark:border-sky-400 bg-blue-50/60 dark:bg-sky-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                    {preset.label}
                  </span>
                  {selected && (
                    <Check className="h-3.5 w-3.5 text-blue-700 dark:text-sky-400 shrink-0" aria-hidden="true" />
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  {preset.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Master Admin Exclusive Toggle for Author Credit Text */}
      {isMasterAdmin && (
        <section
          aria-label="Pengaturan Teks Pengembang"
          data-testid="master-credit-toggle-section"
          className="rounded-xl bg-white dark:bg-slate-900 border border-blue-200 dark:border-sky-800/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-50 dark:bg-sky-950/60 border border-blue-200 dark:border-sky-800 flex items-center justify-center shrink-0">
              <UserCheck className="h-5 w-5 text-blue-700 dark:text-sky-400" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Tampilkan Teks Pengembang (Khusus Master Admin)
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Aktifkan atau nonaktifkan tampilan teks <span className="font-semibold">&ldquo;Application Created By: Tamtowi Yahya&rdquo;</span> di bagian bawah Menu Bar pada seluruh akun.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={appearance.showAuthorCredit}
            data-testid="author-credit-switch"
            onClick={() => onToggleAuthorCredit(!appearance.showAuthorCredit)}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              appearance.showAuthorCredit
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            {appearance.showAuthorCredit ? 'Aktif (Ditampilkan)' : 'Nonaktif (Disembunyikan)'}
          </button>
        </section>
      )}
    </div>
  );
}
