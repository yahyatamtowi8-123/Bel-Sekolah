import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPlaybackSteps,
  copyDaySchedule,
  findPreBellMatch,
  formatClock24,
  formatCountdown,
  formatPreBellAnnouncement,
  getDayKeyFromDate,
  getRecentHistoryEntries,
  getSessionStatus,
  inferGenderHintFromVoiceUri,
  isEnglishVoiceLang,
  isIndonesianVoiceLang,
  MAX_RECENT_HISTORY_ROWS,
  parseBackupPayload,
  parseTimeToSeconds,
  resolvePreBellSoundConfig,
  selectBestVoiceFromList,
  shiftDayScheduleTime,
  shiftTimeString,
  splitAnnouncementPhrases,
  validateScheduleFormInput,
} from './scheduleLogic';
import type { AudioSettings, ScheduleItem, WeeklySchedule } from '../types/bell';

const baseSettings: AudioSettings = {
  openingChime: 'westminster',
  closingChime: 'chime_desc',
  customOpeningAudioDataUrl: null,
  customOpeningAudioName: null,
  customClosingAudioDataUrl: null,
  customClosingAudioName: null,
  bellVolume: 0.8,
  speechVolume: 1,
  speechRate: 1,
  speechPitch: 1,
  voiceGender: 'auto',
  voiceCharacter: 'energik_pagi',
  speechEnergy: 'bertenaga',
  preferredVoiceIdUri: '',
  preferredVoiceEnUri: '',
  languageMode: 'bilingual',
  gapAfterOpeningMs: 600,
  gapBetweenLanguagesMs: 800,
  gapBeforeClosingMs: 600,
  preBellEnabled: true,
  preBellMinutesBefore: 2,
  backgroundKeepaliveEnabled: true,
};

const emptyWeekly: WeeklySchedule = {
  senin: [],
  selasa: [],
  rabu: [],
  kamis: [],
  jumat: [],
  sabtu: [],
};

test('time parsing, shifting, and countdown formatting work accurately', () => {
  assert.equal(parseTimeToSeconds('07:30'), 7 * 3600 + 30 * 60);
  assert.equal(shiftTimeString('07:45', 20), '08:05');
  assert.equal(shiftTimeString('00:05', -15), '00:00');
  assert.equal(formatCountdown(3665), '01:01:05');
  assert.equal(formatCountdown(null), '--:--:--');
  assert.equal(formatClock24(new Date(2026, 11, 2, 7, 5, 9)), '07:05:09');
});

test('shiftDayScheduleTime shifts and keeps items sorted chronologically', () => {
  const items: ScheduleItem[] = [
    {
      id: '1',
      time: '07:00',
      name: 'Masuk',
      category: 'masuk',
      bellTone: 'standar',
      textId: 'Masuk',
      textEn: 'Enter',
      enabled: true,
    },
    {
      id: '2',
      time: '08:30',
      name: 'Istirahat',
      category: 'istirahat',
      bellTone: 'istirahat',
      textId: 'Istirahat',
      textEn: 'Break',
      enabled: true,
    },
  ];
  const shifted = shiftDayScheduleTime(items, 15);
  assert.equal(shifted[0].time, '07:15');
  assert.equal(shifted[1].time, '08:45');
});

test('getDayKeyFromDate maps weekdays and Sunday correctly', () => {
  assert.equal(getDayKeyFromDate(new Date(2026, 11, 2, 8, 0, 0)), 'rabu');
  assert.equal(getDayKeyFromDate(new Date(2026, 11, 6, 8, 0, 0)), null);
});

test('getSessionStatus identifies active session, next session, and libur profile', () => {
  const schedules: WeeklySchedule = {
    ...emptyWeekly,
    rabu: [
      {
        id: '1',
        time: '07:00',
        name: 'Jam Pelajaran Ke-1',
        category: 'masuk',
        bellTone: 'standar',
        textId: 'Jam pertama',
        textEn: 'First period',
        enabled: true,
      },
      {
        id: '2',
        time: '07:45',
        name: 'Jam Pelajaran Ke-2',
        category: 'pergantian',
        bellTone: 'pergantian',
        textId: 'Jam kedua',
        textEn: 'Second period',
        enabled: true,
      },
    ],
  };

  const now = new Date(2026, 11, 2, 7, 30, 0);
  const status = getSessionStatus(now, schedules, 'reguler');
  assert.equal(status.dayKey, 'rabu');
  assert.equal(status.activeSession?.id, '1');
  assert.equal(status.nextSession?.id, '2');
  assert.equal(status.secondsToNext, 15 * 60);

  const holidayStatus = getSessionStatus(now, schedules, 'libur');
  assert.equal(holidayStatus.activeSession, null);
  assert.equal(holidayStatus.nextSession, null);
});

test('findPreBellMatch triggers exactly minutesBefore scheduled time', () => {
  const items: ScheduleItem[] = [
    {
      id: '1',
      time: '10:20',
      name: 'Jam Pelajaran Ke-5',
      category: 'masuk',
      bellTone: 'standar',
      textId: 'Masuk',
      textEn: 'Enter',
      enabled: true,
    },
  ];
  const at1018 = new Date(2026, 11, 2, 10, 18, 1);
  assert.equal(findPreBellMatch(at1018, items, 2)?.id, '1');

  const at1017 = new Date(2026, 11, 2, 10, 17, 1);
  assert.equal(findPreBellMatch(at1017, items, 2), null);
});

test('buildPlaybackSteps constructs exact 4-stage bilingual queue with pauses', () => {
  const steps = buildPlaybackSteps(
    {
      title: 'Jam Pelajaran Ke-1',
      source: 'preview',
      textId: 'Perhatian, jam pelajaran ke-1 dimulai.',
      textEn: 'Attention please, the first period begins.',
      bellTone: 'standar',
    },
    baseSettings
  );

  assert.deepEqual(
    steps.map((s) => s.stage),
    [
      'opening_chime',
      'pause_after_opening',
      'speech_id',
      'pause_between_languages',
      'speech_en',
      'pause_before_closing',
      'closing_chime',
    ]
  );
});

test('copyDaySchedule copies items to target days with new IDs', () => {
  let seq = 100;
  const schedules: WeeklySchedule = {
    ...emptyWeekly,
    selasa: [
      {
        id: 'orig-1',
        time: '07:00',
        name: 'Masuk',
        category: 'masuk',
        bellTone: 'standar',
        textId: 'Masuk kelas',
        textEn: 'Enter class',
        enabled: true,
      },
    ],
  };

  const updated = copyDaySchedule(
    schedules,
    'selasa',
    ['rabu', 'kamis'],
    () => `copy-${++seq}`
  );
  assert.equal(updated.rabu.length, 1);
  assert.notEqual(updated.rabu[0].id, 'orig-1');
});

test('validateScheduleFormInput rejects invalid time or short announcement', () => {
  const errors = validateScheduleFormInput({
    time: '99:00',
    name: 'A',
    textId: 'Hi',
    textEn: 'Hi',
  });
  assert.ok(errors.time);
  assert.ok(errors.name);
});

test('parseBackupPayload validates and rejects malformed JSON', () => {
  const invalid = parseBackupPayload('{not-json');
  assert.equal(invalid.ok, false);

  const validJson = JSON.stringify({
    version: 2,
    exportedAt: '2026-12-02T00:00:00.000Z',
    schoolIdentity: { name: 'SMP 1', subtitle: 'Jakarta', logoDataUrl: null },
    audioSettings: baseSettings,
    activeProfile: 'ujian',
    schedules: emptyWeekly,
  });
  const valid = parseBackupPayload(validJson);
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.payload.schoolIdentity.name, 'SMP 1');
    assert.equal(valid.payload.activeProfile, 'ujian');
  }
});

test('splitAnnouncementPhrases produces varied energetic pitch and clause pauses', () => {
  const flat = splitAnnouncementPhrases(
    'Perhatian, jam pertama dimulai. Tetap semangat belajar.',
    'normal',
    1.0,
    1.0
  );
  assert.equal(flat.length, 1);
  assert.equal(flat[0].pitch, 1.0);

  const expressive = splitAnnouncementPhrases(
    'Perhatian, jam pertama dimulai. Tetap semangat belajar!',
    'ekspresif',
    1.0,
    1.0
  );
  assert.ok(expressive.length >= 2);
  assert.ok(expressive[0].pitch > 1.0);
  assert.ok(expressive[0].pauseAfterMs > 0);
  assert.equal(expressive[expressive.length - 1].pauseAfterMs, 0);
});

test('manual quick trigger playback strictly uses configured opening and closing audio settings', () => {
  const customSettings: AudioSettings = {
    ...baseSettings,
    openingChime: 'gong_nusantara',
    closingChime: 'custom',
    customClosingAudioDataUrl: 'data:audio/mp3;base64,MOCKDATA',
    languageMode: 'id_only',
  };

  const steps = buildPlaybackSteps(
    {
      title: 'Bel Evakuasi',
      source: 'manual',
      textId: 'Peringatan darurat! Harap tetap tenang.',
      textEn: 'Emergency alert! Please remain calm.',
    },
    customSettings
  );

  assert.equal(steps[0].stage, 'opening_chime');
  assert.equal(steps[0].chimePreset, 'gong_nusantara');
  const lastStep = steps[steps.length - 1];
  assert.equal(lastStep.stage, 'closing_chime');
  assert.equal(lastStep.chimePreset, 'custom');
  assert.equal(lastStep.customDataUrl, 'data:audio/mp3;base64,MOCKDATA');
});

test('buildPlaybackSteps skips bell chimes when bellSoundMuted is true', () => {
  const mutedSettings: AudioSettings = {
    ...baseSettings,
    bellSoundMuted: true,
    languageMode: 'bilingual',
  };

  const steps = buildPlaybackSteps(
    {
      title: 'Pengumuman Tanpa Suara Bel',
      source: 'schedule',
      textId: 'Perhatian, jam pelajaran dimulai.',
      textEn: 'Attention please, the lesson begins.',
    },
    mutedSettings
  );

  assert.deepEqual(
    steps.map((s) => s.stage),
    ['speech_id', 'pause_between_languages', 'speech_en']
  );
});

test('isIndonesianVoiceLang and isEnglishVoiceLang recognize desktop, Android, and iOS locale variants', () => {
  assert.equal(isIndonesianVoiceLang('id-ID'), true);
  assert.equal(isIndonesianVoiceLang('id_ID'), true);
  assert.equal(isIndonesianVoiceLang('in-ID'), true);
  assert.equal(isIndonesianVoiceLang('in_ID'), true);
  assert.equal(isIndonesianVoiceLang('ind'), true);
  assert.equal(isIndonesianVoiceLang('en-US'), false);

  assert.equal(isEnglishVoiceLang('en-US'), true);
  assert.equal(isEnglishVoiceLang('en_GB'), true);
  assert.equal(isEnglishVoiceLang('eng'), true);
  assert.equal(isEnglishVoiceLang('id-ID'), false);
});

test('selectBestVoiceFromList matches exact URI or preserves Laptop gender hint on Tablet/HP voices', () => {
  const androidTabletVoices = [
    { voiceURI: 'id-id-x-ide-local', name: 'Indonesian Male', lang: 'in_ID' },
    { voiceURI: 'id-id-x-idd-local', name: 'Indonesian Female', lang: 'id-ID' },
    { voiceURI: 'en-gb-x-gba-local', name: 'English UK', lang: 'en_GB' },
    { voiceURI: 'en-us-x-tpf-local', name: 'English US Female', lang: 'en-US' },
  ];

  // Exact match on same device
  const exact = selectBestVoiceFromList(
    androidTabletVoices,
    'id-ID',
    'auto',
    'id-id-x-ide-local'
  );
  assert.equal(exact?.voiceURI, 'id-id-x-ide-local');

  // Laptop female URI synced to Tablet/HP -> preserves female hint
  assert.equal(inferGenderHintFromVoiceUri('Microsoft Gadis Online (Natural) - Indonesian'), 'female');
  const syncedFemale = selectBestVoiceFromList(
    androidTabletVoices,
    'id-ID',
    'auto',
    'Microsoft Gadis Online (Natural) - Indonesian'
  );
  assert.equal(syncedFemale?.voiceURI, 'id-id-x-idd-local');

  // Laptop male URI synced to Tablet/HP -> preserves male hint
  assert.equal(inferGenderHintFromVoiceUri('Microsoft Ardi Online (Natural) - Indonesian'), 'male');
  const syncedMale = selectBestVoiceFromList(
    androidTabletVoices,
    'id-ID',
    'auto',
    'Microsoft Ardi Online (Natural) - Indonesian'
  );
  assert.equal(syncedMale?.voiceURI, 'id-id-x-ide-local');

  // English prioritizes en-US over en-GB when auto
  const bestEn = selectBestVoiceFromList(androidTabletVoices, 'en-US', 'auto', '');
  assert.equal(bestEn?.voiceURI, 'en-us-x-tpf-local');
});

test('buildPlaybackSteps propagates custom_notes for user-edited bell melodies', () => {
  const composedSettings: AudioSettings = {
    ...baseSettings,
    openingChime: 'custom_notes',
    closingChime: 'custom_notes',
    customOpeningNotes: [
      {
        id: 'n1',
        noteName: 'C5',
        freq: 523.25,
        startOffsetSec: 0,
        durationSec: 0.6,
        waveform: 'sine',
        gainScale: 0.9,
      },
    ],
    customClosingNotes: [
      {
        id: 'n2',
        noteName: 'G4',
        freq: 392,
        startOffsetSec: 0,
        durationSec: 0.8,
        waveform: 'triangle',
        gainScale: 1,
      },
    ],
  };

  const steps = buildPlaybackSteps(
    {
      title: 'Tes Nada Kustom',
      source: 'preview',
      bellTone: 'pergantian',
      textId: 'Perhatian, tes nada buatan sendiri.',
      textEn: 'Attention please, custom chime note test.',
    },
    composedSettings
  );

  assert.equal(steps[0].stage, 'opening_chime');
  assert.equal(steps[0].chimePreset, 'custom_notes');
  assert.equal(steps[0].customNotes?.[0]?.freq, 523.25);

  const closingStep = steps[steps.length - 1];
  assert.equal(closingStep.stage, 'closing_chime');
  assert.equal(closingStep.chimePreset, 'custom_notes');
  assert.equal(closingStep.customNotes?.[0]?.waveform, 'triangle');
});

test('getRecentHistoryEntries caps list strictly at 15 newest rows', () => {
  const rows = Array.from({ length: 24 }, (_, idx) => ({ id: `row-${idx + 1}` }));
  const recent = getRecentHistoryEntries(rows);
  assert.equal(recent.length, MAX_RECENT_HISTORY_ROWS);
  assert.equal(recent.length, 15);
  assert.equal(recent[0].id, 'row-1');
  assert.equal(recent[14].id, 'row-15');
});

test('resolvePreBellSoundConfig and formatPreBellAnnouncement respect custom sound, volume, and placeholders', () => {
  const customPreBell: AudioSettings = {
    ...baseSettings,
    preBellChime: 'pre_bell_harp',
    preBellVolume: 0.65,
    preBellMinutesBefore: 7,
  };
  const resolved = resolvePreBellSoundConfig(customPreBell);
  assert.equal(resolved.preset, 'pre_bell_harp');
  assert.equal(resolved.volume, 0.65);

  const customNotePreBell: AudioSettings = {
    ...baseSettings,
    preBellChime: 'custom_notes',
    customPreBellNotes: [
      {
        id: 'pb1',
        noteName: 'E5',
        freq: 659.25,
        startOffsetSec: 0,
        durationSec: 0.5,
        waveform: 'triangle',
        gainScale: 0.7,
      },
    ],
  };
  const resolvedNotes = resolvePreBellSoundConfig(customNotePreBell);
  assert.equal(resolvedNotes.preset, 'custom_notes');
  assert.equal(resolvedNotes.customNotes?.[0]?.freq, 659.25);

  const formatted = formatPreBellAnnouncement(
    'Perhatian, {menit} menit lagi memasuki {sesi}.',
    7,
    'Upacara Bendera'
  );
  assert.equal(formatted, 'Perhatian, 7 menit lagi memasuki Upacara Bendera.');

  const preSteps = buildPlaybackSteps(
    {
      title: 'Pra-Bel Upacara',
      source: 'pre_bell',
      textId: formatted,
      textEn: 'Attention please, 7 minutes until Flag Ceremony.',
      openingChimeOverride: 'pre_bell_harp',
      bellVolumeOverride: 0.65,
      skipClosingChime: true,
    },
    customPreBell
  );
  assert.equal(preSteps[0].chimePreset, 'pre_bell_harp');
  assert.equal(preSteps[0].volumeOverride, 0.65);
  assert.equal(preSteps.some((s) => s.stage === 'closing_chime'), false);
});

test('buildPlaybackSteps supports voiceAnnouncementMuted (bell only), both muted, and bellChimeScope opening_only', () => {
  // 1. Bell Only (voiceAnnouncementMuted: true, bellSoundMuted: false)
  const bellOnlySteps = buildPlaybackSteps(
    {
      title: 'Hanya Suara Bel',
      source: 'schedule',
      textId: 'Perhatian, jam pelajaran dimulai.',
      textEn: 'Attention please, lesson starts.',
    },
    {
      ...baseSettings,
      bellSoundMuted: false,
      voiceAnnouncementMuted: true,
      bellChimeScope: 'opening_and_closing',
    }
  );
  assert.deepEqual(
    bellOnlySteps.map((s) => s.stage),
    ['opening_chime', 'closing_chime']
  );

  // 2. Opening Only (bellChimeScope: 'opening_only')
  const openingOnlySteps = buildPlaybackSteps(
    {
      title: 'Pembuka Saja + Suara Karakter',
      source: 'schedule',
      textId: 'Perhatian, jam pelajaran dimulai.',
      textEn: 'Attention please, lesson starts.',
    },
    {
      ...baseSettings,
      bellSoundMuted: false,
      voiceAnnouncementMuted: false,
      bellChimeScope: 'opening_only',
    }
  );
  assert.deepEqual(
    openingOnlySteps.map((s) => s.stage),
    [
      'opening_chime',
      'pause_after_opening',
      'speech_id',
      'pause_between_languages',
      'speech_en',
    ]
  );

  // 3. Bell Only + Opening Only -> Only opening_chime
  const openingChimeOnlySteps = buildPlaybackSteps(
    {
      title: 'Bel Pembuka Saja Tanpa Suara',
      source: 'schedule',
      textId: 'Perhatian.',
      textEn: 'Attention.',
    },
    {
      ...baseSettings,
      bellSoundMuted: false,
      voiceAnnouncementMuted: true,
      bellChimeScope: 'opening_only',
    }
  );
  assert.deepEqual(
    openingChimeOnlySteps.map((s) => s.stage),
    ['opening_chime']
  );

  // 4. Both Bell & Voice muted -> empty step list
  const silentSteps = buildPlaybackSteps(
    {
      title: 'Senyap Total',
      source: 'schedule',
      textId: 'Perhatian.',
      textEn: 'Attention.',
    },
    {
      ...baseSettings,
      bellSoundMuted: true,
      voiceAnnouncementMuted: true,
    }
  );
  assert.deepEqual(silentSteps, []);
});


