import type {
  AudioSettings,
  BackupPayload,
  ChimePresetId,
  CustomBellNote,
  DayKey,
  PlaybackRequest,
  PlaybackStep,
  ScheduleItem,
  ScheduleProfileId,
  SessionBellTone,
  SessionCategory,
  SessionStatusSummary,
  SpeechEnergyLevel,
  VoiceGenderPreference,
  WeeklySchedule,
} from '../types/bell';

export const MAX_RECENT_HISTORY_ROWS = 15;

export const PRE_BELL_CHIME_PRESETS: ChimePresetId[] = [
  'pre_bell_ping',
  'pre_bell_chime_3',
  'pre_bell_harp',
  'pre_bell_xylophone',
  'pre_bell_pulse_soft',
  'pre_bell_gong_soft',
];

export function getRecentHistoryEntries<T>(
  entries: T[],
  limit = MAX_RECENT_HISTORY_ROWS
): T[] {
  return entries.slice(0, Math.max(0, limit));
}

export function formatPreBellAnnouncement(
  template: string,
  minutesBefore: number,
  sessionName: string
): string {
  return template
    .replace(/\{menit\}/gi, String(minutesBefore))
    .replace(/\{minutes\}/gi, String(minutesBefore))
    .replace(/\{sesi\}/gi, sessionName)
    .replace(/\{session\}/gi, sessionName)
    .trim();
}

export function resolvePreBellSoundConfig(settings: AudioSettings): {
  preset: ChimePresetId;
  customDataUrl: string | null;
  customNotes: CustomBellNote[] | undefined;
  volume: number;
} {
  const preset = settings.preBellChime || 'pre_bell_ping';
  const rawVol =
    typeof settings.preBellVolume === 'number'
      ? settings.preBellVolume
      : settings.bellVolume * 0.85;
  const volume = Math.max(0.05, Math.min(1, rawVol));
  const customDataUrl =
    preset === 'custom' ? settings.customPreBellAudioDataUrl ?? null : null;
  const customNotes =
    preset === 'custom_notes'
      ? settings.customPreBellNotes ?? settings.customOpeningNotes
      : undefined;

  return {
    preset,
    customDataUrl,
    customNotes,
    volume,
  };
}

export interface SpeechPhraseSegment {
  text: string;
  rate: number;
  pitch: number;
  pauseAfterMs: number;
}

export const ORDERED_DAYS: { key: DayKey; label: string; shortLabel: string }[] = [
  { key: 'senin', label: 'Senin', shortLabel: 'Sen' },
  { key: 'selasa', label: 'Selasa', shortLabel: 'Sel' },
  { key: 'rabu', label: 'Rabu', shortLabel: 'Rab' },
  { key: 'kamis', label: 'Kamis', shortLabel: 'Kam' },
  { key: 'jumat', label: 'Jumat', shortLabel: 'Jum' },
  { key: 'sabtu', label: 'Sabtu', shortLabel: 'Sab' },
];

export const VALID_CATEGORIES: SessionCategory[] = [
  'masuk',
  'pergantian',
  'istirahat',
  'upacara',
  'pulang',
];

export const VALID_BELL_TONES: SessionBellTone[] = [
  'standar',
  'pergantian',
  'istirahat',
  'pulang',
];

export const VALID_PROFILES: ScheduleProfileId[] = [
  'reguler',
  'ujian',
  'ramadhan',
  'libur',
];

export function getDayKeyFromDate(date: Date): DayKey | null {
  const day = date.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  switch (day) {
    case 1:
      return 'senin';
    case 2:
      return 'selasa';
    case 3:
      return 'rabu';
    case 4:
      return 'kamis';
    case 5:
      return 'jumat';
    case 6:
      return 'sabtu';
    default:
      return null;
  }
}

export function isValidTimeFormat(time: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
}

export function parseTimeToSeconds(time: string): number {
  if (!isValidTimeFormat(time)) {
    return 0;
  }
  const [hoursStr, minutesStr] = time.split(':');
  return Number(hoursStr) * 3600 + Number(minutesStr) * 60;
}

export function shiftTimeString(time: string, deltaMinutes: number): string {
  if (!isValidTimeFormat(time)) return time;
  const [hh, mm] = time.split(':').map(Number);
  const totalMinutes = Math.max(0, Math.min(23 * 60 + 59, hh * 60 + mm + deltaMinutes));
  const nextH = Math.floor(totalMinutes / 60);
  const nextM = totalMinutes % 60;
  return `${String(nextH).padStart(2, '0')}:${String(nextM).padStart(2, '0')}`;
}

export function shiftDayScheduleTime(
  items: ScheduleItem[],
  deltaMinutes: number
): ScheduleItem[] {
  return sortScheduleItems(
    items.map((item) => ({
      ...item,
      time: shiftTimeString(item.time, deltaMinutes),
    }))
  );
}

export function formatClock24(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function formatTimeHM(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatDateId(date: Date): string {
  const days = [
    'Minggu',
    'Senin',
    'Selasa',
    'Rabu',
    'Kamis',
    'Jumat',
    'Sabtu',
  ];
  const months = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  return `${days[date.getDay()]}, ${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatCountdown(totalSeconds: number | null): string {
  if (totalSeconds === null || totalSeconds < 0) {
    return '--:--:--';
  }
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function sortScheduleItems(items: ScheduleItem[]): ScheduleItem[] {
  return [...items].sort((a, b) => {
    const diff = parseTimeToSeconds(a.time) - parseTimeToSeconds(b.time);
    if (diff !== 0) return diff;
    return a.name.localeCompare(b.name);
  });
}

export function getSessionStatus(
  now: Date,
  schedules: WeeklySchedule,
  activeProfile: ScheduleProfileId = 'reguler'
): SessionStatusSummary {
  if (activeProfile === 'libur') {
    return {
      dayKey: getDayKeyFromDate(now),
      activeSession: null,
      nextSession: null,
      secondsToNext: null,
      isWeekendSunday: false,
    };
  }

  const dayKey = getDayKeyFromDate(now);
  if (!dayKey) {
    return {
      dayKey: null,
      activeSession: null,
      nextSession: null,
      secondsToNext: null,
      isWeekendSunday: true,
    };
  }

  const todayEnabled = sortScheduleItems(
    (schedules[dayKey] ?? []).filter((item) => item.enabled)
  );

  if (todayEnabled.length === 0) {
    return {
      dayKey,
      activeSession: null,
      nextSession: null,
      secondsToNext: null,
      isWeekendSunday: false,
    };
  }

  const nowSeconds =
    now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

  let activeSession: ScheduleItem | null = null;
  let nextSession: ScheduleItem | null = null;

  for (const item of todayEnabled) {
    const itemSec = parseTimeToSeconds(item.time);
    if (itemSec <= nowSeconds) {
      activeSession = item;
    } else if (!nextSession) {
      nextSession = item;
    }
  }

  const secondsToNext = nextSession
    ? parseTimeToSeconds(nextSession.time) - nowSeconds
    : null;

  return {
    dayKey,
    activeSession,
    nextSession,
    secondsToNext,
    isWeekendSunday: false,
  };
}

export function findPreBellMatch(
  now: Date,
  items: ScheduleItem[],
  minutesBefore: number,
  maxSeconds = 35
): ScheduleItem | null {
  if (minutesBefore <= 0 || now.getSeconds() > maxSeconds) return null;
  const targetTime = new Date(now.getTime() + minutesBefore * 60 * 1000);
  const targetHM = formatTimeHM(targetTime);
  return (
    items.find((item) => item.enabled && item.time === targetHM) ?? null
  );
}

export function splitAnnouncementPhrases(
  text: string,
  energy: SpeechEnergyLevel,
  baseRate: number,
  basePitch: number
): SpeechPhraseSegment[] {
  const clean = text.trim();
  if (!clean) return [];

  const clampRate = (v: number) => Number(Math.max(0.6, Math.min(1.4, v)).toFixed(2));
  const clampPitch = (v: number) => Number(Math.max(0.7, Math.min(1.4, v)).toFixed(2));

  if (energy === 'normal') {
    return [
      {
        text: clean,
        rate: clampRate(baseRate),
        pitch: clampPitch(basePitch),
        pauseAfterMs: 0,
      },
    ];
  }

  // Split at sentence punctuation (. ! ?) and optionally strong attention commas for expressive mode,
  // also splitting overly long sentences (>145 chars) so Android/iOS Chrome TTS never stalls.
  const splitLongClause = (segment: string): string[] => {
    const trimmedSeg = segment.trim();
    if (trimmedSeg.length <= 145) return trimmedSeg ? [trimmedSeg] : [];
    const commaParts = trimmedSeg.split(/(?<=,)\s+/);
    const out: string[] = [];
    let current = '';
    for (const part of commaParts) {
      if (!part) continue;
      if (current && current.length + part.length + 1 > 145) {
        out.push(current.trim());
        current = part;
      } else {
        current = current ? `${current} ${part}` : part;
      }
    }
    if (current.trim()) out.push(current.trim());
    return out;
  };

  const rawChunks = clean
    .split(/(?<=[.!?])\s+/)
    .flatMap((sentence, sIdx) => {
      if (energy === 'ekspresif' && sIdx === 0 && /^(perhatian|attention please|mohon perhatian)/i.test(sentence)) {
        const commaIdx = sentence.indexOf(',');
        if (commaIdx > 2 && commaIdx < 28) {
          return [
            sentence.slice(0, commaIdx + 1).trim(),
            ...splitLongClause(sentence.slice(commaIdx + 1).trim()),
          ].filter(Boolean);
        }
      }
      return splitLongClause(sentence);
    })
    .filter(Boolean);

  if (rawChunks.length <= 1) {
    return [
      {
        text: rawChunks[0] ?? clean,
        rate: clampRate(baseRate + (energy === 'ekspresif' ? 0.04 : 0.02)),
        pitch: clampPitch(basePitch + (energy === 'ekspresif' ? 0.08 : 0.04)),
        pauseAfterMs: 0,
      },
    ];
  }

  return rawChunks.map((chunk, idx) => {
    const isFirst = idx === 0;
    const isLast = idx === rawChunks.length - 1;
    const isExclamation = /!$/.test(chunk) || /^(perhatian|attention)/i.test(chunk);

    if (energy === 'bertenaga') {
      const pitchBoost = isFirst || isExclamation ? 0.08 : isLast ? 0.03 : 0.02;
      const rateBoost = isFirst ? -0.02 : 0.03;
      return {
        text: chunk,
        rate: clampRate(baseRate + rateBoost),
        pitch: clampPitch(basePitch + pitchBoost),
        pauseAfterMs: isLast ? 0 : 120,
      };
    }

    // 'ekspresif': lively melodic arc (high attention hook -> energetic body -> uplifting close)
    const pitchBoost = isFirst || isExclamation
      ? 0.14
      : isLast
      ? 0.08
      : idx % 2 === 1
      ? 0.04
      : 0.09;
    const rateBoost = isFirst ? 0.0 : isLast ? 0.03 : 0.06;

    return {
      text: chunk,
      rate: clampRate(baseRate + rateBoost),
      pitch: clampPitch(basePitch + pitchBoost),
      pauseAfterMs: isLast ? 0 : isFirst ? 170 : 130,
    };
  });
}

export function resolveChimeForBellTone(
  bellTone: SessionBellTone | undefined,
  configuredChime: ChimePresetId,
  isClosing: boolean
): ChimePresetId {
  if (configuredChime === 'custom' || configuredChime === 'custom_notes') {
    return configuredChime;
  }
  if (!bellTone || bellTone === 'standar') {
    return configuredChime;
  }
  if (bellTone === 'pergantian') {
    return isClosing ? 'chime_double' : 'chime_asc';
  }
  if (bellTone === 'istirahat') {
    return isClosing ? 'chime_desc' : 'chime_soft_triad';
  }
  if (bellTone === 'pulang') {
    return isClosing ? 'chime_desc' : 'westminster';
  }
  return configuredChime;
}

export function buildPlaybackSteps(
  request: PlaybackRequest,
  settings: AudioSettings
): PlaybackStep[] {
  const steps: PlaybackStep[] = [];
  const bellMuted = Boolean(settings.bellSoundMuted);
  const voiceMuted = Boolean(settings.voiceAnnouncementMuted);
  const chimeScope =
    settings.bellChimeScope === 'opening_only'
      ? 'opening_only'
      : 'opening_and_closing';

  const openingPreset =
    request.openingChimeOverride ??
    resolveChimeForBellTone(request.bellTone, settings.openingChime, false);

  const closingPreset =
    request.closingChimeOverride ??
    resolveChimeForBellTone(request.bellTone, settings.closingChime, true);

  if (!bellMuted) {
    steps.push({
      stage: 'opening_chime',
      chimePreset: openingPreset,
      customDataUrl:
        request.customOpeningDataUrlOverride !== undefined
          ? request.customOpeningDataUrlOverride
          : openingPreset === 'custom'
          ? settings.customOpeningAudioDataUrl
          : null,
      customNotes:
        request.customOpeningNotesOverride !== undefined
          ? request.customOpeningNotesOverride
          : openingPreset === 'custom_notes'
          ? settings.customOpeningNotes
          : undefined,
      volumeOverride: request.bellVolumeOverride,
    });
  }

  const hasId =
    !voiceMuted &&
    (settings.languageMode === 'bilingual' ||
      settings.languageMode === 'id_only') &&
    request.textId.trim().length > 0;

  const hasEn =
    !voiceMuted &&
    (settings.languageMode === 'bilingual' ||
      settings.languageMode === 'en_only') &&
    request.textEn.trim().length > 0;

  if (!bellMuted && (hasId || hasEn)) {
    steps.push({
      stage: 'pause_after_opening',
      durationMs: Math.max(0, settings.gapAfterOpeningMs),
    });
  }

  if (hasId) {
    steps.push({
      stage: 'speech_id',
      text: request.textId.trim(),
      lang: 'id-ID',
    });
  }

  if (hasId && hasEn) {
    steps.push({
      stage: 'pause_between_languages',
      durationMs: Math.max(0, settings.gapBetweenLanguagesMs),
    });
  }

  if (hasEn) {
    steps.push({
      stage: 'speech_en',
      text: request.textEn.trim(),
      lang: 'en-US',
    });
  }

  const includeClosingChime =
    !bellMuted && !request.skipClosingChime && chimeScope !== 'opening_only';

  if (includeClosingChime && (hasId || hasEn)) {
    steps.push({
      stage: 'pause_before_closing',
      durationMs: Math.max(0, settings.gapBeforeClosingMs),
    });
  }

  if (includeClosingChime) {
    steps.push({
      stage: 'closing_chime',
      chimePreset: closingPreset,
      customDataUrl:
        closingPreset === 'custom' ? settings.customClosingAudioDataUrl : null,
      customNotes:
        closingPreset === 'custom_notes' ? settings.customClosingNotes : undefined,
      volumeOverride: request.bellVolumeOverride,
    });
  }

  return steps;
}

export function copyDaySchedule(
  schedules: WeeklySchedule,
  sourceDay: DayKey,
  targetDays: DayKey[],
  generateId: () => string
): WeeklySchedule {
  const sourceItems = sortScheduleItems(schedules[sourceDay] ?? []);
  const nextSchedules: WeeklySchedule = { ...schedules };

  for (const target of targetDays) {
    if (target === sourceDay) continue;
    nextSchedules[target] = sourceItems.map((item) => ({
      ...item,
      id: generateId(),
    }));
  }

  return nextSchedules;
}

export function validateScheduleFormInput(input: {
  time: string;
  name: string;
  textId: string;
  textEn: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!isValidTimeFormat(input.time)) {
    errors.time = 'Format waktu harus HH:MM (contoh: 07:00).';
  }
  if (input.name.trim().length < 2) {
    errors.name = 'Nama sesi minimal 2 karakter.';
  }
  if (input.textId.trim().length < 5) {
    errors.textId = 'Teks pengumuman Bahasa Indonesia minimal 5 karakter.';
  }
  if (input.textEn.trim().length < 5) {
    errors.textEn = 'Teks pengumuman Bahasa Inggris minimal 5 karakter.';
  }

  return errors;
}

function sanitizeWeeklySchedule(
  raw: unknown
): WeeklySchedule | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const sanitized: WeeklySchedule = {
    senin: [],
    selasa: [],
    rabu: [],
    kamis: [],
    jumat: [],
    sabtu: [],
  };

  for (const { key } of ORDERED_DAYS) {
    const list = obj[key];
    if (!Array.isArray(list)) {
      return null;
    }
    sanitized[key] = sortScheduleItems(
      list
        .filter(
          (item): item is ScheduleItem =>
            Boolean(item) &&
            typeof item.id === 'string' &&
            typeof item.time === 'string' &&
            isValidTimeFormat(item.time) &&
            typeof item.name === 'string'
        )
        .map((item) => ({
          id: item.id,
          time: item.time,
          name: item.name,
          category: VALID_CATEGORIES.includes(item.category)
            ? item.category
            : 'pergantian',
          bellTone: VALID_BELL_TONES.includes(item.bellTone)
            ? item.bellTone
            : 'standar',
          textId: typeof item.textId === 'string' ? item.textId : '',
          textEn: typeof item.textEn === 'string' ? item.textEn : '',
          enabled: typeof item.enabled === 'boolean' ? item.enabled : true,
        }))
    );
  }
  return sanitized;
}

export function parseBackupPayload(rawJson: string): {
  ok: true;
  payload: BackupPayload;
} | {
  ok: false;
  error: string;
} {
  try {
    const parsed = JSON.parse(rawJson) as Partial<BackupPayload>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Format file JSON tidak valid.' };
    }
    const sanitizedSchedules = sanitizeWeeklySchedule(parsed.schedules);
    if (!sanitizedSchedules) {
      return { ok: false, error: 'Data jadwal tidak valid di dalam file.' };
    }
    if (!parsed.audioSettings || typeof parsed.audioSettings !== 'object') {
      return { ok: false, error: 'Data pengaturan audio tidak ditemukan di dalam file.' };
    }
    if (!parsed.schoolIdentity || typeof parsed.schoolIdentity !== 'object') {
      return { ok: false, error: 'Data identitas sekolah tidak ditemukan di dalam file.' };
    }

    const activeProfile: ScheduleProfileId =
      parsed.activeProfile && VALID_PROFILES.includes(parsed.activeProfile)
        ? parsed.activeProfile
        : 'reguler';

    let profileSchedules = parsed.profileSchedules;
    if (profileSchedules && typeof profileSchedules === 'object') {
      const reg = sanitizeWeeklySchedule(profileSchedules.reguler);
      const uji = sanitizeWeeklySchedule(profileSchedules.ujian);
      const ram = sanitizeWeeklySchedule(profileSchedules.ramadhan);
      if (reg && uji && ram) {
        profileSchedules = { reguler: reg, ujian: uji, ramadhan: ram };
      } else {
        profileSchedules = undefined;
      }
    }

    return {
      ok: true,
      payload: {
        version: typeof parsed.version === 'number' ? parsed.version : 2,
        exportedAt:
          typeof parsed.exportedAt === 'string'
            ? parsed.exportedAt
            : new Date().toISOString(),
        schoolIdentity: {
          name:
            typeof parsed.schoolIdentity.name === 'string' &&
            parsed.schoolIdentity.name.trim()
              ? parsed.schoolIdentity.name
              : 'SMA Negeri 1 Nusantara',
          subtitle:
            typeof parsed.schoolIdentity.subtitle === 'string'
              ? parsed.schoolIdentity.subtitle
              : '',
          logoDataUrl:
            typeof parsed.schoolIdentity.logoDataUrl === 'string'
              ? parsed.schoolIdentity.logoDataUrl
              : null,
        },
        audioSettings: parsed.audioSettings,
        activeProfile,
        schedules: sanitizedSchedules,
        profileSchedules,
        customPresets: Array.isArray(parsed.customPresets)
          ? parsed.customPresets
          : undefined,
      },
    };
  } catch {
    return { ok: false, error: 'Gagal membaca file JSON. Pastikan format benar.' };
  }
}

export interface VoiceDescriptor {
  voiceURI: string;
  name: string;
  lang: string;
}

export function isIndonesianVoiceLang(lang: string): boolean {
  const normalized = lang.trim().toLowerCase().replace('_', '-');
  return (
    normalized === 'id' ||
    normalized.startsWith('id-') ||
    normalized === 'in' ||
    normalized.startsWith('in-') ||
    normalized === 'ind'
  );
}

export function isEnglishVoiceLang(lang: string): boolean {
  const normalized = lang.trim().toLowerCase().replace('_', '-');
  return (
    normalized === 'en' ||
    normalized.startsWith('en-') ||
    normalized === 'eng'
  );
}

export function inferGenderHintFromVoiceUri(
  voiceUri: string
): VoiceGenderPreference | null {
  if (!voiceUri) return null;
  const femaleRegex =
    /female|woman|wanita|perempuan|gadis|damayanti|samantha|jenny|aria|zira|karen|susan|victoria|serena|hazel|libby|sonia|natasha|id-id-x-(?:idd|idc)|en-us-x-(?:sfg|iob|tpf)/i;
  const maleRegex =
    /\bmale\b|man|pria|laki|ardi|andika|david|daniel|mark|george|ryan|guy|christopher|arthur|id-id-x-(?:ide|dfz)|en-us-x-(?:iom|iol|tpd)/i;

  if (femaleRegex.test(voiceUri)) return 'female';
  if (maleRegex.test(voiceUri)) return 'male';
  return null;
}

export function selectBestVoiceFromList<T extends VoiceDescriptor>(
  voices: T[],
  lang: 'id-ID' | 'en-US',
  genderPref: VoiceGenderPreference,
  preferredVoiceUri: string
): T | null {
  if (!voices.length) return null;

  if (preferredVoiceUri) {
    const exact = voices.find((v) => v.voiceURI === preferredVoiceUri);
    if (exact) return exact;
  }

  const candidates = voices.filter((v) =>
    lang === 'id-ID'
      ? isIndonesianVoiceLang(v.lang)
      : isEnglishVoiceLang(v.lang)
  );
  if (!candidates.length) {
    return voices[0] ?? null;
  }

  const localeSorted =
    lang === 'en-US'
      ? [...candidates].sort((a, b) => {
          const score = (v: T) => {
            const l = v.lang.toLowerCase().replace('_', '-');
            if (l === 'en-us') return 0;
            if (l === 'en-gb') return 1;
            return 2;
          };
          return score(a) - score(b);
        })
      : [...candidates].sort((a, b) => {
          const score = (v: T) => {
            const l = v.lang.toLowerCase().replace('_', '-');
            if (l === 'id-id') return 0;
            if (l === 'in-id') return 1;
            return 2;
          };
          return score(a) - score(b);
        });

  const inferredGender =
    genderPref === 'auto' && preferredVoiceUri
      ? inferGenderHintFromVoiceUri(preferredVoiceUri) ?? 'auto'
      : genderPref;

  if (inferredGender === 'auto') {
    const natural = localeSorted.find((v) =>
      /natural|google|samantha|damayanti|ardi|gadis|jenny|aria|zira|david|daniel/i.test(
        v.name
      )
    );
    return natural ?? localeSorted[0];
  }

  const femaleRegex =
    /female|woman|wanita|gadis|damayanti|samantha|jenny|aria|zira|karen|susan|victoria|serena|hazel|libby|sonia|natasha|id-id-x-(?:idd|idc)/i;
  const maleRegex =
    /\bmale\b|man|pria|ardi|andika|david|daniel|mark|george|ryan|guy|christopher|arthur|id-id-x-(?:ide|dfz)/i;

  const targetRegex = inferredGender === 'female' ? femaleRegex : maleRegex;
  const matched = localeSorted.find(
    (v) => targetRegex.test(v.name) || targetRegex.test(v.voiceURI)
  );
  return matched ?? localeSorted[0];
}

