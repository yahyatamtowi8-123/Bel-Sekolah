import { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Crown,
  Lock,
  Music2,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_CUSTOM_CLOSING_NOTES,
  DEFAULT_CUSTOM_OPENING_NOTES,
  DEFAULT_CUSTOM_PREBELL_NOTES,
} from '../data/defaultSchedules';
import type {
  AudioSettings,
  ChimePresetId,
  CustomBellNote,
  CustomNoteWaveform,
} from '../types/bell';

interface CustomChimeEditorProps {
  settings: AudioSettings;
  isProActive: boolean;
  onUpdateSettings: (next: AudioSettings) => void;
  onLockedFeature: (featureName: string) => void;
  onPreviewChime: (
    preset: ChimePresetId,
    customDataUrl: string | null,
    customNotes?: CustomBellNote[]
  ) => void;
}

const MUSICAL_PITCH_PRESETS: { label: string; freq: number }[] = [
  { label: 'C4 (Do Sedang · 261.6 Hz)', freq: 261.63 },
  { label: 'D4 (Re · 293.7 Hz)', freq: 293.66 },
  { label: 'E4 (Mi · 329.6 Hz)', freq: 329.63 },
  { label: 'F4 (Fa · 349.2 Hz)', freq: 349.23 },
  { label: 'G4 (Sol · 392.0 Hz)', freq: 392.0 },
  { label: 'A4 (La · 440.0 Hz)', freq: 440.0 },
  { label: 'B4 (Si · 493.9 Hz)', freq: 493.88 },
  { label: 'C5 (Do Tinggi · 523.3 Hz)', freq: 523.25 },
  { label: 'D5 (Re · 587.3 Hz)', freq: 587.33 },
  { label: 'E5 (Mi · 659.3 Hz)', freq: 659.25 },
  { label: 'F5 (Fa · 698.5 Hz)', freq: 698.46 },
  { label: 'G5 (Sol · 784.0 Hz)', freq: 783.99 },
  { label: 'A5 (La · 880.0 Hz)', freq: 880.0 },
  { label: 'B5 (Si · 987.8 Hz)', freq: 987.77 },
  { label: 'C6 (Do Oktaf · 1046.5 Hz)', freq: 1046.5 },
  { label: 'D6 (Re · 1174.7 Hz)', freq: 1174.66 },
  { label: 'E6 (Mi · 1318.5 Hz)', freq: 1318.51 },
  { label: 'G6 (Sol · 1568.0 Hz)', freq: 1567.98 },
];

const WAVEFORM_OPTIONS: { value: CustomNoteWaveform; label: string }[] = [
  { value: 'sine', label: 'Lonceng Murni (Sine)' },
  { value: 'triangle', label: 'Marimba Lembut (Triangle)' },
  { value: 'square', label: 'Bip Digital (Square)' },
  { value: 'sawtooth', label: 'Klakson / Fanfare (Sawtooth)' },
];

const STARTER_MELODY_TEMPLATES: {
  id: string;
  label: string;
  notes: Omit<CustomBellNote, 'id'>[];
}[] = [
  {
    id: 'klasik_4',
    label: 'Do-Mi-Sol-Do (Klasik)',
    notes: [
      { noteName: 'C5', freq: 523.25, startOffsetSec: 0, durationSec: 0.65, waveform: 'sine', gainScale: 0.9 },
      { noteName: 'E5', freq: 659.25, startOffsetSec: 0.3, durationSec: 0.65, waveform: 'sine', gainScale: 0.92 },
      { noteName: 'G5', freq: 783.99, startOffsetSec: 0.6, durationSec: 0.7, waveform: 'sine', gainScale: 0.95 },
      { noteName: 'C6', freq: 1046.5, startOffsetSec: 0.9, durationSec: 1.25, waveform: 'sine', gainScale: 1.0 },
    ],
  },
  {
    id: 'lonceng_istirahat',
    label: 'Harmoni Istirahat',
    notes: [
      { noteName: 'G5', freq: 783.99, startOffsetSec: 0, durationSec: 0.7, waveform: 'triangle', gainScale: 0.85 },
      { noteName: 'E5', freq: 659.25, startOffsetSec: 0.32, durationSec: 0.7, waveform: 'triangle', gainScale: 0.85 },
      { noteName: 'C5', freq: 523.25, startOffsetSec: 0.64, durationSec: 0.7, waveform: 'triangle', gainScale: 0.85 },
      { noteName: 'G4', freq: 392.0, startOffsetSec: 0.96, durationSec: 1.35, waveform: 'sine', gainScale: 0.95 },
    ],
  },
  {
    id: 'presisi_ujian',
    label: 'Bip Ujian Presisi',
    notes: [
      { noteName: 'A5', freq: 880.0, startOffsetSec: 0, durationSec: 0.2, waveform: 'square', gainScale: 0.45 },
      { noteName: 'A5', freq: 880.0, startOffsetSec: 0.28, durationSec: 0.2, waveform: 'square', gainScale: 0.45 },
      { noteName: 'E6', freq: 1318.51, startOffsetSec: 0.56, durationSec: 0.5, waveform: 'square', gainScale: 0.5 },
    ],
  },
];

export function CustomChimeEditor({
  settings,
  isProActive,
  onUpdateSettings,
  onLockedFeature,
  onPreviewChime,
}: CustomChimeEditorProps) {
  const [target, setTarget] = useState<'opening' | 'closing' | 'pre_bell'>('opening');

  const currentNotes: CustomBellNote[] =
    target === 'opening'
      ? settings.customOpeningNotes && settings.customOpeningNotes.length > 0
        ? settings.customOpeningNotes
        : DEFAULT_CUSTOM_OPENING_NOTES
      : target === 'closing'
      ? settings.customClosingNotes && settings.customClosingNotes.length > 0
        ? settings.customClosingNotes
        : DEFAULT_CUSTOM_CLOSING_NOTES
      : settings.customPreBellNotes && settings.customPreBellNotes.length > 0
      ? settings.customPreBellNotes
      : DEFAULT_CUSTOM_PREBELL_NOTES;

  const isActiveAsChime =
    target === 'opening'
      ? settings.openingChime === 'custom_notes'
      : target === 'closing'
      ? settings.closingChime === 'custom_notes'
      : settings.preBellChime === 'custom_notes';

  const commitNotes = (nextNotes: CustomBellNote[]) => {
    const sorted = [...nextNotes].slice(0, 16);
    if (target === 'opening') {
      onUpdateSettings({
        ...settings,
        customOpeningNotes: sorted,
      });
    } else if (target === 'closing') {
      onUpdateSettings({
        ...settings,
        customClosingNotes: sorted,
      });
    } else {
      onUpdateSettings({
        ...settings,
        customPreBellNotes: sorted,
      });
    }
  };

  const handleActivateCustomNotes = () => {
    if (target === 'opening') {
      onUpdateSettings({
        ...settings,
        openingChime: 'custom_notes',
        customOpeningNotes: currentNotes,
      });
    } else if (target === 'closing') {
      onUpdateSettings({
        ...settings,
        closingChime: 'custom_notes',
        customClosingNotes: currentNotes,
      });
    } else {
      onUpdateSettings({
        ...settings,
        preBellChime: 'custom_notes',
        customPreBellNotes: currentNotes,
      });
    }
  };

  const handleUpdateNote = (
    noteId: string,
    patch: Partial<CustomBellNote>
  ) => {
    commitNotes(
      currentNotes.map((n) => (n.id === noteId ? { ...n, ...patch } : n))
    );
  };

  const handleAddNote = () => {
    if (currentNotes.length >= 16) return;
    const last = currentNotes[currentNotes.length - 1];
    const nextOffset = last
      ? Number(Math.min(9.5, last.startOffsetSec + 0.35).toFixed(2))
      : 0;
    const newNote: CustomBellNote = {
      id: `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      noteName: 'G5 (Sol · 784.0 Hz)',
      freq: 783.99,
      startOffsetSec: nextOffset,
      durationSec: 0.75,
      waveform: 'sine',
      gainScale: 0.9,
    };
    commitNotes([...currentNotes, newNote]);
  };

  const handleDuplicateNote = (note: CustomBellNote) => {
    if (currentNotes.length >= 16) return;
    const copy: CustomBellNote = {
      ...note,
      id: `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      startOffsetSec: Number(Math.min(9.8, note.startOffsetSec + 0.3).toFixed(2)),
    };
    commitNotes([...currentNotes, copy]);
  };

  const handleDeleteNote = (noteId: string) => {
    if (currentNotes.length <= 1) return;
    commitNotes(currentNotes.filter((n) => n.id !== noteId));
  };

  const applyTemplate = (
    notes: Omit<CustomBellNote, 'id'>[],
    templateId: string
  ) => {
    commitNotes(
      notes.map((n, idx) => ({
        ...n,
        id: `${target}-${templateId}-${idx + 1}`,
      }))
    );
  };

  const handleResetDefault = () => {
    commitNotes(
      target === 'opening'
        ? DEFAULT_CUSTOM_OPENING_NOTES
        : target === 'closing'
        ? DEFAULT_CUSTOM_CLOSING_NOTES
        : DEFAULT_CUSTOM_PREBELL_NOTES
    );
  };

  return (
    <section
      aria-label="Editor Nada Bel Buatan Sendiri"
      data-testid="custom-chime-editor"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex items-start gap-2.5">
          {isProActive ? (
            <Music2 className="h-5 w-5 text-blue-700 dark:text-sky-400 shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <Lock className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-label="Terkunci Mode Pro" />
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Editor & Komposer Nada Bel Sesuai Keinginan
              </h4>
              {!isProActive && (
                <button
                  type="button"
                  onClick={() =>
                    onLockedFeature('Editor & Komposer Nada Bel Sesuai Keinginan')
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                  Khusus Mode Pro
                </button>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Rangkai notasi musik, frekuensi (Hz), waktu tunda, durasi gema, dan jenis gelombang suara Anda sendiri. Otomatis tersinkron ke seluruh perangkat.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex flex-wrap rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
            <button
              type="button"
              data-testid="editor-tab-opening"
              onClick={() => setTarget('opening')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                target === 'opening'
                  ? 'bg-blue-700 dark:bg-sky-500 text-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Nada Pembuka ({(settings.customOpeningNotes ?? DEFAULT_CUSTOM_OPENING_NOTES).length})
            </button>
            <button
              type="button"
              data-testid="editor-tab-closing"
              onClick={() => setTarget('closing')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                target === 'closing'
                  ? 'bg-blue-700 dark:bg-sky-500 text-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Nada Penutup ({(settings.customClosingNotes ?? DEFAULT_CUSTOM_CLOSING_NOTES).length})
            </button>
            <button
              type="button"
              data-testid="editor-tab-prebell"
              onClick={() => setTarget('pre_bell')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                target === 'pre_bell'
                  ? 'bg-blue-700 dark:bg-sky-500 text-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Nada Pra-Bel ({(settings.customPreBellNotes ?? DEFAULT_CUSTOM_PREBELL_NOTES).length})
            </button>
          </div>
        </div>
      </div>

      {!isProActive && (
        <div className="rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
            <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Komposer Nada Bel Kustom hanya dapat diedit dan diterapkan pada Mode Pro.
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              onLockedFeature('Editor & Komposer Nada Bel Sesuai Keinginan')
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Crown className="h-3.5 w-3.5" aria-hidden="true" />
            Buka Mode Pro
          </button>
        </div>
      )}

      {/* Starter Melodies & Playback Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
            Pola Dasar:
          </span>
          {STARTER_MELODY_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => {
                if (!isProActive) {
                  onLockedFeature('Editor & Komposer Nada Bel Sesuai Keinginan');
                  return;
                }
                applyTemplate(tpl.notes, tpl.id);
              }}
              className={`rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer ${
                !isProActive
                  ? 'opacity-65'
                  : 'hover:bg-blue-50 dark:hover:bg-sky-950/40 hover:border-blue-300'
              }`}
            >
              {tpl.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              if (!isProActive) {
                onLockedFeature('Editor & Komposer Nada Bel Sesuai Keinginan');
                return;
              }
              handleResetDefault();
            }}
            className={`inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 transition-colors cursor-pointer ${
              !isProActive
                ? 'opacity-65'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="play-custom-notes-btn"
            onClick={() => {
              if (!isProActive) {
                onLockedFeature('Editor & Komposer Nada Bel Sesuai Keinginan');
                return;
              }
              onPreviewChime('custom_notes', null, currentNotes);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-sky-800 bg-blue-50 dark:bg-sky-950/50 px-3 py-1.5 text-xs font-semibold text-blue-800 dark:text-sky-300 transition-colors whitespace-nowrap cursor-pointer ${
              !isProActive ? 'opacity-65' : 'hover:bg-blue-100 dark:hover:bg-sky-900/50'
            }`}
          >
            {!isProActive ? (
              <Lock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            )}
            Putar Nada Buatan Sendiri
          </button>

          <button
            type="button"
            data-testid="apply-custom-notes-btn"
            onClick={() => {
              if (!isProActive) {
                onLockedFeature('Editor & Komposer Nada Bel Sesuai Keinginan');
                return;
              }
              handleActivateCustomNotes();
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              !isProActive
                ? 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                : isActiveAsChime
                ? 'bg-emerald-600 text-white'
                : 'bg-blue-700 dark:bg-sky-500 text-white dark:text-slate-950 hover:bg-blue-800 dark:hover:bg-sky-400'
            }`}
          >
            {!isProActive ? (
              <Lock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isActiveAsChime && isProActive
              ? `Aktif Sebagai ${
                  target === 'opening'
                    ? 'Bel Pembuka'
                    : target === 'closing'
                    ? 'Bel Penutup'
                    : 'Pra-Bel'
                }`
              : `Gunakan Sebagai ${
                  target === 'opening'
                    ? 'Bel Pembuka'
                    : target === 'closing'
                    ? 'Bel Penutup'
                    : 'Pra-Bel'
                }`}
          </button>
        </div>
      </div>

      {/* Note List Rows */}
      <div className={`space-y-2.5 ${!isProActive ? 'opacity-60 pointer-events-none select-none' : ''}`}>
        {currentNotes.map((note, idx) => {
          const matchedPitch = MUSICAL_PITCH_PRESETS.find(
            (p) => Math.abs(p.freq - note.freq) < 0.8
          );
          return (
            <div
              key={note.id}
              data-testid={`custom-note-row-${idx}`}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end"
            >
              <div className="lg:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Not #{idx + 1} (Tangga Nada)
                </label>
                <select
                  disabled={!isProActive}
                  value={matchedPitch ? String(matchedPitch.freq) : 'custom'}
                  onChange={(e) => {
                    if (e.target.value === 'custom') return;
                    const freqVal = Number(e.target.value);
                    const found = MUSICAL_PITCH_PRESETS.find((p) => p.freq === freqVal);
                    handleUpdateNote(note.id, {
                      freq: freqVal,
                      noteName: found ? found.label.split(' (')[0] : `${freqVal} Hz`,
                    });
                  }}
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                >
                  {MUSICAL_PITCH_PRESETS.map((p) => (
                    <option key={p.freq} value={String(p.freq)}>
                      {p.label}
                    </option>
                  ))}
                  {!matchedPitch && (
                    <option value="custom">Kustom ({note.freq} Hz)</option>
                  )}
                </select>
              </div>

              <div className="lg:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Frekuensi (Hz)
                </label>
                <input
                  type="number"
                  disabled={!isProActive}
                  min={110}
                  max={2200}
                  step={1}
                  value={Math.round(note.freq)}
                  onChange={(e) => {
                    const v = Math.max(110, Math.min(2200, Number(e.target.value) || 440));
                    handleUpdateNote(note.id, { freq: v, noteName: `${v} Hz` });
                  }}
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="lg:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Mulai (detik)
                </label>
                <input
                  type="number"
                  disabled={!isProActive}
                  min={0}
                  max={10}
                  step={0.05}
                  value={note.startOffsetSec}
                  onChange={(e) =>
                    handleUpdateNote(note.id, {
                      startOffsetSec: Math.max(
                        0,
                        Math.min(10, Number(e.target.value) || 0)
                      ),
                    })
                  }
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="lg:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Durasi (detik)
                </label>
                <input
                  type="number"
                  disabled={!isProActive}
                  min={0.12}
                  max={4}
                  step={0.05}
                  value={note.durationSec}
                  onChange={(e) =>
                    handleUpdateNote(note.id, {
                      durationSec: Math.max(
                        0.12,
                        Math.min(4, Number(e.target.value) || 0.5)
                      ),
                    })
                  }
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="lg:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Karakter Suara
                </label>
                <select
                  disabled={!isProActive}
                  value={note.waveform}
                  onChange={(e) =>
                    handleUpdateNote(note.id, {
                      waveform: e.target.value as CustomNoteWaveform,
                    })
                  }
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                >
                  {WAVEFORM_OPTIONS.map((w) => (
                    <option key={w.value} value={w.value}>
                      {w.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-1 flex items-center justify-end gap-1 pt-1">
                <button
                  type="button"
                  title="Duplikasi not ini"
                  aria-label={`Duplikasi not ${idx + 1}`}
                  disabled={!isProActive || currentNotes.length >= 16}
                  onClick={() => handleDuplicateNote(note)}
                  className="rounded-md border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  title="Hapus not ini"
                  aria-label={`Hapus not ${idx + 1}`}
                  disabled={!isProActive || currentNotes.length <= 1}
                  onClick={() => handleDeleteNote(note.id)}
                  className="rounded-md border border-red-200 dark:border-red-900/50 p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          data-testid="add-custom-note-btn"
          disabled={isProActive && currentNotes.length >= 16}
          onClick={() => {
            if (!isProActive) {
              onLockedFeature('Editor & Komposer Nada Bel Sesuai Keinginan');
              return;
            }
            handleAddNote();
          }}
          className={`inline-flex items-center gap-1.5 rounded-lg border border-dashed border-blue-400 dark:border-sky-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-blue-700 dark:text-sky-300 hover:bg-blue-50 dark:hover:bg-sky-950/40 disabled:opacity-40 transition-colors cursor-pointer ${
            !isProActive ? 'opacity-75' : ''
          }`}
        >
          {!isProActive ? (
            <Lock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          ) : (
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          Tambah Not Baru ({currentNotes.length}/16)
        </button>

        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Tips: Atur kolom Mulai bertingkat (0.00, 0.30, 0.60 d) agar membentuk rangkaian melodi bel.
        </span>
      </div>
    </section>
  );
}
