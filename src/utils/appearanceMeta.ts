import type {
  AppFontId,
  AppThemeId,
  AppearanceSettings,
  BackgroundAccentId,
} from '../types/bell';

export interface ThemeMeta {
  id: AppThemeId;
  label: string;
  description: string;
  isDark: boolean;
  previewBg: string;
  previewCard: string;
  previewAccent: string;
}

export const THEME_PRESETS: ThemeMeta[] = [
  {
    id: 'nusantara_blue',
    label: 'Biru Nusantara',
    description: 'Terang bersih dengan aksen biru akademis profesional.',
    isDark: false,
    previewBg: '#f8fafc',
    previewCard: '#ffffff',
    previewAccent: '#1d4ed8',
  },
  {
    id: 'emerald_campus',
    label: 'Zamrud Kampus',
    description: 'Nuansa hijau zamrud tenang yang nyaman dilihat sepanjang hari.',
    isDark: false,
    previewBg: '#f4f9f6',
    previewCard: '#ffffff',
    previewAccent: '#047857',
  },
  {
    id: 'amber_heritage',
    label: 'Indigo Hangat',
    description: 'Latar gading lembut dengan aksen indigo dan emas akademik.',
    isDark: false,
    previewBg: '#faf9f5',
    previewCard: '#ffffff',
    previewAccent: '#4338ca',
  },
  {
    id: 'midnight_slate',
    label: 'Sabak Malam Modern',
    description: 'Mode gelap kontras tinggi yang ramah mata di ruang operator.',
    isDark: true,
    previewBg: '#0b1120',
    previewCard: '#111827',
    previewAccent: '#38bdf8',
  },
  {
    id: 'obsidian_emerald',
    label: 'Obsidian Zamrud',
    description: 'Mode gelap mendalam dengan aksen hijau neon lembut.',
    isDark: true,
    previewBg: '#090d16',
    previewCard: '#121826',
    previewAccent: '#34d399',
  },
];

export interface FontMeta {
  id: AppFontId;
  label: string;
  description: string;
  displayFamily: string;
  sansFamily: string;
}

export const FONT_PRESETS: FontMeta[] = [
  {
    id: 'playfair_lora',
    label: 'Klasik Akademik (Serif)',
    description: 'Tipografi default institusi pendidikan yang formal, rapi, dan elegan.',
    displayFamily: '"Playfair Display", Georgia, serif',
    sansFamily: '"Lora", Georgia, serif',
  },
  {
    id: 'jakarta_dm',
    label: 'Plus Jakarta & DM Sans',
    description: 'Standar modern, bersih, dan sangat terbaca untuk jadwal & panel.',
    displayFamily: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
    sansFamily: '"DM Sans", ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'outfit_public',
    label: 'Outfit & Public Sans',
    description: 'Geometris tegas dengan karakter tampilan papan kontrol modern.',
    displayFamily: '"Outfit", ui-sans-serif, system-ui, sans-serif',
    sansFamily: '"Public Sans", ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'manrope_dm',
    label: 'Manrope Presisi',
    description: 'Garis huruf rapi dan proporsional untuk kepadatan data tinggi.',
    displayFamily: '"Manrope", ui-sans-serif, system-ui, sans-serif',
    sansFamily: '"DM Sans", ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'bricolage_jakarta',
    label: 'Bricolage Dinamis',
    description: 'Tipografi ekspresif kontemporer dengan judul berkarakter.',
    displayFamily: '"Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif',
    sansFamily: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
  },
];

export interface BackgroundAccentMeta {
  id: BackgroundAccentId;
  label: string;
  description: string;
}

export const BACKGROUND_ACCENT_PRESETS: BackgroundAccentMeta[] = [
  {
    id: 'mesh_aurora',
    label: 'Gradien Cahaya Halus',
    description: 'Pendar warna atmosferik lembut pada sudut latar agar terasa hidup.',
  },
  {
    id: 'acoustic_waves',
    label: 'Gelombang Akustik Bel',
    description: 'Ornamen gelombang suara konsentris bernuansa sistem audio sekolah.',
  },
  {
    id: 'geometric_grid',
    label: 'Kisi Arsitektural Modern',
    description: 'Pola titik & garis presisi dengan cahaya lembut di sudut layar.',
  },
  {
    id: 'clean_minimal',
    label: 'Minimalis Polos',
    description: 'Latar belakang polos tanpa ornamen tambahan.',
  },
];

export const DEFAULT_APPEARANCE_SETTINGS: AppearanceSettings = {
  themeId: 'nusantara_blue',
  fontId: 'playfair_lora',
  bgAccent: 'mesh_aurora',
  showAuthorCredit: true,
};

export function getThemeMeta(id: AppThemeId): ThemeMeta {
  return THEME_PRESETS.find((t) => t.id === id) ?? THEME_PRESETS[0];
}

export function getFontMeta(id: AppFontId): FontMeta {
  return FONT_PRESETS.find((f) => f.id === id) ?? FONT_PRESETS[0];
}
