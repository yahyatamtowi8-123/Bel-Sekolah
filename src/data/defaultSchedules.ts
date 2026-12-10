import type {
  AudioSettings,
  CustomBellNote,
  QuickTriggerPreset,
  ScheduleItem,
  SchoolIdentity,
  WeeklySchedule,
} from '../types/bell';
import { DEFAULT_ALERT_SOUND_PREFERENCES } from '../utils/alertToneLogic';

export const DEFAULT_SCHOOL_IDENTITY: SchoolIdentity = {
  name: 'SMA Negeri 1 Nusantara',
  subtitle: 'Sistem Audio Sekolah Otomatis',
  logoDataUrl: null,
};

export const DEFAULT_CUSTOM_OPENING_NOTES: CustomBellNote[] = [
  {
    id: 'open-1',
    noteName: 'C5 (Do Tinggi)',
    freq: 523.25,
    startOffsetSec: 0,
    durationSec: 0.7,
    waveform: 'sine',
    gainScale: 0.9,
  },
  {
    id: 'open-2',
    noteName: 'E5 (Mi)',
    freq: 659.25,
    startOffsetSec: 0.3,
    durationSec: 0.7,
    waveform: 'sine',
    gainScale: 0.92,
  },
  {
    id: 'open-3',
    noteName: 'G5 (Sol)',
    freq: 783.99,
    startOffsetSec: 0.6,
    durationSec: 0.75,
    waveform: 'sine',
    gainScale: 0.95,
  },
  {
    id: 'open-4',
    noteName: 'C6 (Do Oktaf)',
    freq: 1046.5,
    startOffsetSec: 0.9,
    durationSec: 1.25,
    waveform: 'sine',
    gainScale: 1,
  },
];

export const DEFAULT_CUSTOM_CLOSING_NOTES: CustomBellNote[] = [
  {
    id: 'close-1',
    noteName: 'G5 (Sol)',
    freq: 783.99,
    startOffsetSec: 0,
    durationSec: 0.75,
    waveform: 'sine',
    gainScale: 0.9,
  },
  {
    id: 'close-2',
    noteName: 'C5 (Do Tinggi)',
    freq: 523.25,
    startOffsetSec: 0.4,
    durationSec: 1.2,
    waveform: 'sine',
    gainScale: 0.95,
  },
];

export const DEFAULT_CUSTOM_PREBELL_NOTES: CustomBellNote[] = [
  {
    id: 'pre-1',
    noteName: 'A5 (La)',
    freq: 880.0,
    startOffsetSec: 0,
    durationSec: 0.75,
    waveform: 'sine',
    gainScale: 0.7,
  },
  {
    id: 'pre-2',
    noteName: 'D6 (Re Tinggi)',
    freq: 1174.66,
    startOffsetSec: 0.28,
    durationSec: 0.95,
    waveform: 'sine',
    gainScale: 0.65,
  },
];

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  openingChime: 'westminster',
  closingChime: 'chime_desc',
  customOpeningAudioDataUrl: null,
  customOpeningAudioName: null,
  customClosingAudioDataUrl: null,
  customClosingAudioName: null,
  customOpeningNotes: DEFAULT_CUSTOM_OPENING_NOTES,
  customClosingNotes: DEFAULT_CUSTOM_CLOSING_NOTES,
  customPreBellNotes: DEFAULT_CUSTOM_PREBELL_NOTES,
  bellVolume: 0.85,
  bellSoundMuted: false,
  voiceAnnouncementMuted: false,
  bellChimeScope: 'opening_and_closing',
  speechVolume: 1.0,
  speechRate: 0.98,
  speechPitch: 1.04,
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
  preBellChime: 'pre_bell_ping',
  preBellVolume: 0.75,
  customPreBellAudioDataUrl: null,
  customPreBellAudioName: null,
  preBellSpeakEnabled: false,
  preBellCustomTextId:
    'Perhatian, {menit} menit lagi memasuki {sesi}. Harap bersiap dengan tertib.',
  preBellCustomTextEn:
    'Attention please, {minutes} minutes remaining until {session}. Please prepare orderly.',
  backgroundKeepaliveEnabled: true,
  alertTones: DEFAULT_ALERT_SOUND_PREFERENCES,
};

const REGULAR_WEEKDAY_TEMPLATE: Omit<ScheduleItem, 'id'>[] = [
  {
    time: '06:50',
    name: 'Persiapan & Literasi Pagi',
    category: 'upacara',
    bellTone: 'standar',
    textId:
      'Perhatian, kegiatan literasi pagi akan segera dimulai. Kepada seluruh siswa diharapkan segera memasuki ruang kelas masing-masing dengan tertib.',
    textEn:
      'Attention please, the morning literacy session is about to begin. All students are expected to enter their classrooms orderly.',
    enabled: true,
  },
  {
    time: '07:00',
    name: 'Jam Pelajaran Ke-1',
    category: 'masuk',
    bellTone: 'standar',
    textId:
      'Perhatian, saatnya jam pelajaran ke-1 akan segera dimulai. Kepada seluruh siswa diharapkan menyiapkan perlengkapan belajar dan berdoa sebelum pelajaran dimulai.',
    textEn:
      'Attention please, the first period is about to begin. All students are expected to prepare their learning materials and pray before the lesson starts.',
    enabled: true,
  },
  {
    time: '07:45',
    name: 'Jam Pelajaran Ke-2',
    category: 'pergantian',
    bellTone: 'pergantian',
    textId:
      'Perhatian, jam pelajaran ke-1 telah selesai. Saatnya memasuki jam pelajaran ke-2. Tetap fokus dan semangat dalam mengikuti pembelajaran.',
    textEn:
      'Attention please, the first period has ended. It is now time for the second period. Stay focused and enthusiastic in your studies.',
    enabled: true,
  },
  {
    time: '08:30',
    name: 'Jam Pelajaran Ke-3',
    category: 'pergantian',
    bellTone: 'pergantian',
    textId:
      'Perhatian, jam pelajaran ke-2 telah selesai. Saatnya memasuki jam pelajaran ke-3. Kepada bapak dan ibu guru dipersilakan menuju ruang kelas yang dijadwalkan.',
    textEn:
      'Attention please, the second period has ended. It is now time for the third period. Teachers are kindly invited to proceed to their scheduled classrooms.',
    enabled: true,
  },
  {
    time: '09:15',
    name: 'Jam Pelajaran Ke-4',
    category: 'pergantian',
    bellTone: 'pergantian',
    textId:
      'Perhatian, saatnya jam pelajaran ke-4 dimulai. Diharapkan kepada seluruh siswa tetap berada di dalam kelas dengan tertib.',
    textEn:
      'Attention please, the fourth period is now starting. All students are expected to remain orderly inside the classroom.',
    enabled: true,
  },
  {
    time: '10:00',
    name: 'Istirahat Pertama',
    category: 'istirahat',
    bellTone: 'istirahat',
    textId:
      'Perhatian, saatnya waktu istirahat pertama. Kepada seluruh siswa dipersilakan beristirahat, menjaga kebersihan lingkungan sekolah, dan kembali ke kelas tepat waktu.',
    textEn:
      'Attention please, it is now time for the first break. All students may take a rest, keep the school environment clean, and return to class on time.',
    enabled: true,
  },
  {
    time: '10:20',
    name: 'Jam Pelajaran Ke-5',
    category: 'masuk',
    bellTone: 'standar',
    textId:
      'Perhatian, waktu istirahat pertama telah selesai. Saatnya jam pelajaran ke-5 dimulai. Seluruh siswa diharapkan segera kembali ke dalam kelas.',
    textEn:
      'Attention please, the first break is over. The fifth period is about to begin. All students are expected to return to their classrooms immediately.',
    enabled: true,
  },
  {
    time: '11:05',
    name: 'Jam Pelajaran Ke-6',
    category: 'pergantian',
    bellTone: 'pergantian',
    textId:
      'Perhatian, jam pelajaran ke-5 telah selesai. Saatnya memasuki jam pelajaran ke-6.',
    textEn:
      'Attention please, the fifth period has ended. It is now time for the sixth period.',
    enabled: true,
  },
  {
    time: '11:50',
    name: 'Istirahat Kedua & Ibadah Dzuhur',
    category: 'istirahat',
    bellTone: 'istirahat',
    textId:
      'Perhatian, saatnya waktu istirahat kedua dan pelaksanaan ibadah shalat Dzuhur. Kepada siswa yang beragama Islam dipersilakan menuju mushola sekolah dengan tertib.',
    textEn:
      'Attention please, it is now time for the second break and midday prayer. Muslim students are kindly directed to the school prayer room orderly.',
    enabled: true,
  },
  {
    time: '12:30',
    name: 'Jam Pelajaran Ke-7',
    category: 'masuk',
    bellTone: 'standar',
    textId:
      'Perhatian, waktu istirahat kedua telah usai. Saatnya memasuki jam pelajaran ke-7.',
    textEn:
      'Attention please, the second break has ended. It is now time for the seventh period.',
    enabled: true,
  },
  {
    time: '13:15',
    name: 'Jam Pelajaran Ke-8',
    category: 'pergantian',
    bellTone: 'pergantian',
    textId:
      'Perhatian, saatnya memasuki jam pelajaran terakhir, jam pelajaran ke-8. Tetap jaga semangat hingga akhir kegiatan belajar.',
    textEn:
      'Attention please, it is now time for the eighth and final period of the day. Keep up your spirit until the end of the lesson.',
    enabled: true,
  },
  {
    time: '14:00',
    name: 'Pulang Sekolah',
    category: 'pulang',
    bellTone: 'pulang',
    textId:
      'Perhatian, seluruh rangkaian kegiatan belajar mengajar hari ini telah selesai. Rapikan peralatan belajar, periksa barang bawaan Anda, dan berhati-hatilah di jalan saat pulang.',
    textEn:
      'Attention please, all learning activities for today have concluded. Please tidy up your desk, check your belongings, and have a safe trip home.',
    enabled: true,
  },
];

const SENIN_TEMPLATE: Omit<ScheduleItem, 'id'>[] = [
  {
    time: '06:45',
    name: 'Persiapan Upacara Bendera',
    category: 'masuk',
    bellTone: 'standar',
    textId:
      'Perhatian, kepada seluruh siswa, guru, dan staf diharapkan segera menuju lapangan upacara untuk persiapan Upacara Bendera hari Senin dengan tertib dan rapi.',
    textEn:
      'Attention please, all students, teachers, and staff are requested to gather at the school yard for the Monday Flag Ceremony preparation in an orderly manner.',
    enabled: true,
  },
  {
    time: '07:00',
    name: 'Upacara Bendera',
    category: 'upacara',
    bellTone: 'standar',
    textId:
      'Perhatian, Upacara Bendera hari Senin segera dimulai. Dimohon kepada seluruh peserta upacara untuk menjaga ketenangan dan khidmat selama upacara berlangsung.',
    textEn:
      'Attention please, the Monday Flag Ceremony is about to begin. All participants are requested to maintain silence and solemnity throughout the ceremony.',
    enabled: true,
  },
  {
    time: '07:45',
    name: 'Jam Pelajaran Ke-1',
    category: 'masuk',
    bellTone: 'standar',
    textId:
      'Perhatian, Upacara Bendera telah selesai. Saatnya jam pelajaran ke-1 akan segera dimulai. Seluruh siswa diharapkan memasuki kelas dengan tertib.',
    textEn:
      'Attention please, the Flag Ceremony has concluded. The first period is about to begin. All students are expected to enter their classrooms orderly.',
    enabled: true,
  },
  {
    time: '08:30',
    name: 'Jam Pelajaran Ke-2',
    category: 'pergantian',
    bellTone: 'pergantian',
    textId:
      'Perhatian, jam pelajaran ke-1 telah selesai. Saatnya memasuki jam pelajaran ke-2.',
    textEn:
      'Attention please, the first period has ended. It is now time for the second period.',
    enabled: true,
  },
  {
    time: '09:15',
    name: 'Jam Pelajaran Ke-3',
    category: 'pergantian',
    bellTone: 'pergantian',
    textId:
      'Perhatian, jam pelajaran ke-2 telah selesai. Saatnya memasuki jam pelajaran ke-3.',
    textEn:
      'Attention please, the second period has ended. It is now time for the third period.',
    enabled: true,
  },
  {
    time: '10:00',
    name: 'Istirahat Pertama',
    category: 'istirahat',
    bellTone: 'istirahat',
    textId:
      'Perhatian, saatnya waktu istirahat pertama. Gunakan waktu istirahat dengan bijak dan jagalah kebersihan area sekolah.',
    textEn:
      'Attention please, it is now time for the first break. Please use your break wisely and keep the school area clean.',
    enabled: true,
  },
  {
    time: '10:20',
    name: 'Jam Pelajaran Ke-4',
    category: 'masuk',
    bellTone: 'standar',
    textId:
      'Perhatian, waktu istirahat pertama telah selesai. Saatnya jam pelajaran ke-4 dimulai. Seluruh siswa diharapkan segera masuk ke ruang kelas.',
    textEn:
      'Attention please, the first break is over. The fourth period is now starting. All students are expected to return to their classrooms.',
    enabled: true,
  },
  {
    time: '11:05',
    name: 'Jam Pelajaran Ke-5',
    category: 'pergantian',
    bellTone: 'pergantian',
    textId:
      'Perhatian, jam pelajaran ke-4 telah selesai. Saatnya memasuki jam pelajaran ke-5.',
    textEn:
      'Attention please, the fourth period has ended. It is now time for the fifth period.',
    enabled: true,
  },
  {
    time: '11:50',
    name: 'Istirahat Kedua & Ibadah Dzuhur',
    category: 'istirahat',
    bellTone: 'istirahat',
    textId:
      'Perhatian, saatnya waktu istirahat kedua dan ibadah shalat Dzuhur. Kepada seluruh siswa dipersilakan beristirahat dan menunaikan ibadah.',
    textEn:
      'Attention please, it is now time for the second break and midday prayer. All students may take a break and perform their prayers.',
    enabled: true,
  },
  {
    time: '12:30',
    name: 'Jam Pelajaran Ke-6',
    category: 'masuk',
    bellTone: 'standar',
    textId:
      'Perhatian, waktu istirahat kedua telah selesai. Saatnya memasuki jam pelajaran ke-6.',
    textEn:
      'Attention please, the second break has ended. It is now time for the sixth period.',
    enabled: true,
  },
  {
    time: '13:15',
    name: 'Jam Pelajaran Ke-7',
    category: 'pergantian',
    bellTone: 'pergantian',
    textId:
      'Perhatian, saatnya memasuki jam pelajaran ke-7 sebagai jam pelajaran penutup hari Senin.',
    textEn:
      'Attention please, it is now time for the seventh and final period for Monday.',
    enabled: true,
  },
  {
    time: '14:00',
    name: 'Pulang Sekolah',
    category: 'pulang',
    bellTone: 'pulang',
    textId:
      'Perhatian, kegiatan pembelajaran hari Senin telah berakhir. Terima kasih atas semangat belajarnya hari ini, selamat pulang dan hati-hati di jalan.',
    textEn:
      'Attention please, Monday learning activities have concluded. Thank you for your enthusiasm today, and have a safe journey home.',
    enabled: true,
  },
];

const JUMAT_TEMPLATE: Omit<ScheduleItem, 'id'>[] = [
  {
    time: '06:45',
    name: 'Jumat Bersih & Senam Pagi',
    category: 'upacara',
    bellTone: 'standar',
    textId:
      'Perhatian, saatnya kegiatan Jumat Bersih dan kebugaran pagi dimulai. Seluruh siswa diharapkan berkumpul di halaman sekolah dengan tertib.',
    textEn:
      'Attention please, the Friday Cleanliness and Morning Exercise program is about to begin. All students are expected to gather at the school courtyard orderly.',
    enabled: true,
  },
  {
    time: '07:20',
    name: 'Jam Pelajaran Ke-1',
    category: 'masuk',
    bellTone: 'standar',
    textId:
      'Perhatian, saatnya jam pelajaran ke-1 hari Jumat akan segera dimulai. Seluruh siswa diharapkan masuk ke ruang kelas.',
    textEn:
      'Attention please, the first period for Friday is about to begin. All students are expected to enter their classrooms.',
    enabled: true,
  },
  {
    time: '08:00',
    name: 'Jam Pelajaran Ke-2',
    category: 'pergantian',
    bellTone: 'pergantian',
    textId:
      'Perhatian, jam pelajaran ke-1 telah selesai. Saatnya memasuki jam pelajaran ke-2.',
    textEn:
      'Attention please, the first period has ended. It is now time for the second period.',
    enabled: true,
  },
  {
    time: '08:40',
    name: 'Jam Pelajaran Ke-3',
    category: 'pergantian',
    bellTone: 'pergantian',
    textId:
      'Perhatian, jam pelajaran ke-2 telah selesai. Saatnya memasuki jam pelajaran ke-3.',
    textEn:
      'Attention please, the second period has ended. It is now time for the third period.',
    enabled: true,
  },
  {
    time: '09:20',
    name: 'Istirahat Jumat',
    category: 'istirahat',
    bellTone: 'istirahat',
    textId:
      'Perhatian, saatnya waktu istirahat. Kepada seluruh siswa dipersilakan beristirahat dan menjaga kebersihan sekolah.',
    textEn:
      'Attention please, it is now break time. All students may take a rest and keep the school clean.',
    enabled: true,
  },
  {
    time: '09:40',
    name: 'Jam Pelajaran Ke-4',
    category: 'masuk',
    bellTone: 'standar',
    textId:
      'Perhatian, waktu istirahat telah selesai. Saatnya jam pelajaran ke-4 dimulai.',
    textEn:
      'Attention please, break time is over. The fourth period is now starting.',
    enabled: true,
  },
  {
    time: '10:20',
    name: 'Jam Pelajaran Ke-5',
    category: 'pergantian',
    bellTone: 'pergantian',
    textId:
      'Perhatian, jam pelajaran ke-4 telah selesai. Saatnya memasuki jam pelajaran ke-5.',
    textEn:
      'Attention please, the fourth period has ended. It is now time for the fifth period.',
    enabled: true,
  },
  {
    time: '11:00',
    name: 'Jam Pelajaran Ke-6',
    category: 'pergantian',
    bellTone: 'pergantian',
    textId:
      'Perhatian, saatnya memasuki jam pelajaran ke-6 sebelum kepulangan hari Jumat.',
    textEn:
      'Attention please, it is now time for the sixth period prior to Friday dismissal.',
    enabled: true,
  },
  {
    time: '11:35',
    name: 'Pulang Sekolah (Hari Jumat)',
    category: 'pulang',
    bellTone: 'pulang',
    textId:
      'Perhatian, kegiatan pembelajaran hari Jumat telah selesai. Kepada seluruh siswa dipersilakan pulang dengan tertib dan mempersiapkan diri untuk ibadah shalat Jumat.',
    textEn:
      'Attention please, Friday learning activities have concluded. All students are dismissed orderly to prepare for Friday prayers.',
    enabled: true,
  },
];

const SABTU_TEMPLATE: Omit<ScheduleItem, 'id'>[] = [
  {
    time: '07:00',
    name: 'Apel Pagi & Pembinaan Karakter',
    category: 'upacara',
    bellTone: 'standar',
    textId:
      'Perhatian, saatnya kegiatan apel pagi dan pembinaan karakter hari Sabtu dimulai. Seluruh siswa diharapkan memasuki kelas atau area kegiatan dengan tertib.',
    textEn:
      'Attention please, the Saturday morning assembly and character building session is about to begin. All students are expected to proceed orderly.',
    enabled: true,
  },
  {
    time: '07:30',
    name: 'Jam Pelajaran Ke-1',
    category: 'masuk',
    bellTone: 'standar',
    textId:
      'Perhatian, saatnya jam pelajaran ke-1 dimulai.',
    textEn:
      'Attention please, the first period is now starting.',
    enabled: true,
  },
  {
    time: '08:15',
    name: 'Jam Pelajaran Ke-2',
    category: 'pergantian',
    bellTone: 'pergantian',
    textId:
      'Perhatian, jam pelajaran ke-1 telah selesai. Saatnya memasuki jam pelajaran ke-2.',
    textEn:
      'Attention please, the first period has ended. It is now time for the second period.',
    enabled: true,
  },
  {
    time: '09:00',
    name: 'Jam Pelajaran Ke-3',
    category: 'pergantian',
    bellTone: 'pergantian',
    textId:
      'Perhatian, jam pelajaran ke-2 telah selesai. Saatnya memasuki jam pelajaran ke-3.',
    textEn:
      'Attention please, the second period has ended. It is now time for the third period.',
    enabled: true,
  },
  {
    time: '09:45',
    name: 'Istirahat Sabtu',
    category: 'istirahat',
    bellTone: 'istirahat',
    textId:
      'Perhatian, saatnya waktu istirahat. Seluruh siswa dipersilakan beristirahat dengan tertib.',
    textEn:
      'Attention please, it is now break time. All students may take a rest orderly.',
    enabled: true,
  },
  {
    time: '10:05',
    name: 'Kegiatan Ekstrakurikuler & Pramuka',
    category: 'upacara',
    bellTone: 'standar',
    textId:
      'Perhatian, saatnya kegiatan ekstrakurikuler dan Pramuka dimulai. Kepada seluruh siswa dipersilakan menuju lokasi kegiatan masing-masing.',
    textEn:
      'Attention please, extracurricular and scouting activities are about to begin. All students are directed to their respective activity areas.',
    enabled: true,
  },
  {
    time: '12:00',
    name: 'Pulang Sekolah (Akhir Pekan)',
    category: 'pulang',
    bellTone: 'pulang',
    textId:
      'Perhatian, seluruh kegiatan belajar dan ekstrakurikuler minggu ini telah selesai. Selamat beristirahat di akhir pekan dan sampai jumpa pada hari Senin.',
    textEn:
      'Attention please, all learning and extracurricular activities for this week have concluded. Have a wonderful weekend and see you on Monday.',
    enabled: true,
  },
];

function stampIds(
  day: string,
  items: Omit<ScheduleItem, 'id'>[]
): ScheduleItem[] {
  return items.map((item, idx) => ({
    ...item,
    id: `${day}-${idx + 1}`,
  }));
}

export function createDefaultWeeklySchedule(): WeeklySchedule {
  return {
    senin: stampIds('senin', SENIN_TEMPLATE),
    selasa: stampIds('selasa', REGULAR_WEEKDAY_TEMPLATE),
    rabu: stampIds('rabu', REGULAR_WEEKDAY_TEMPLATE),
    kamis: stampIds('kamis', REGULAR_WEEKDAY_TEMPLATE),
    jumat: stampIds('jumat', JUMAT_TEMPLATE),
    sabtu: stampIds('sabtu', SABTU_TEMPLATE),
  };
}

export const QUICK_TRIGGER_PRESETS: QuickTriggerPreset[] = [
  {
    id: 'manual-masuk',
    label: 'Bel Masuk',
    description: 'Panggilan masuk kelas segera dimulai',
    category: 'masuk',
    textId:
      'Perhatian, bel tanda masuk telah berbunyi. Kepada seluruh siswa diharapkan segera memasuki ruang kelas masing-masing dengan tertib.',
    textEn:
      'Attention please, the entrance bell has rung. All students are expected to enter their classrooms immediately and orderly.',
  },
  {
    id: 'manual-istirahat',
    label: 'Bel Istirahat',
    description: 'Tanda dimulainya jam istirahat',
    category: 'istirahat',
    textId:
      'Perhatian, saatnya waktu istirahat. Kepada seluruh siswa dipersilakan beristirahat dan tetap menjaga kebersihan lingkungan sekolah.',
    textEn:
      'Attention please, it is now break time. All students may take a rest and keep the school environment clean.',
  },
  {
    id: 'manual-pulang',
    label: 'Bel Pulang',
    description: 'Tanda berakhirnya jam pelajaran hari ini',
    category: 'pulang',
    textId:
      'Perhatian, kegiatan belajar mengajar hari ini telah selesai. Kepada seluruh siswa dipersilakan pulang dengan tertib dan berhati-hati di jalan.',
    textEn:
      'Attention please, today’s learning activities have concluded. All students are dismissed orderly and please have a safe trip home.',
  },
  {
    id: 'manual-rapat',
    label: 'Rapat Guru',
    description: 'Pengumuman koordinasi dewan guru',
    category: 'rapat',
    textId:
      'Perhatian, pengumuman khusus untuk bapak dan ibu guru. Dimohon kehadirannya di ruang rapat guru untuk mengikuti rapat koordinasi.',
    textEn:
      'Attention please, special announcement for all teachers. Your presence is requested in the faculty meeting room for a coordination meeting.',
  },
  {
    id: 'manual-evakuasi',
    label: 'Bel Evakuasi',
    description: 'Sinyal darurat evakuasi segera',
    category: 'darurat',
    textId:
      'Peringatan darurat! Harap tetap tenang. Seluruh siswa, guru, dan staf dimohon segera meninggalkan gedung melalui jalur evakuasi menuju titik kumpul yang aman.',
    textEn:
      'Emergency alert! Please remain calm. All students, teachers, and staff are instructed to evacuate the building immediately via the nearest exit to the safe assembly point.',
  },
];

const EXAM_DAY_TEMPLATE: Omit<ScheduleItem, 'id'>[] = [
  {
    time: '07:15',
    name: 'Persiapan Peserta Ujian',
    category: 'masuk',
    bellTone: 'standar',
    textId:
      'Perhatian, kepada seluruh peserta ujian diharapkan segera memasuki ruang ujian, menempati kursi sesuai nomor peserta, dan menyiapkan alat tulis.',
    textEn:
      'Attention please, all exam participants are requested to enter the examination room, take your assigned seats, and prepare your stationery.',
    enabled: true,
  },
  {
    time: '07:30',
    name: 'Ujian Sesi Pertama Dimulai',
    category: 'upacara',
    bellTone: 'standar',
    textId:
      'Perhatian, waktu pengerjaan ujian sesi pertama dimulai sekarang. Dilarang membuka catatan dan jagalah ketertiban selama ujian berlangsung.',
    textEn:
      'Attention please, the first examination session begins now. No notes are permitted and please maintain silence throughout the test.',
    enabled: true,
  },
  {
    time: '09:15',
    name: 'Peringatan 15 Menit Terakhir',
    category: 'pergantian',
    bellTone: 'pergantian',
    textId:
      'Perhatian, waktu pengerjaan ujian sesi pertama tersisa lima belas menit lagi. Silakan periksa kembali kelengkapan jawaban dan identitas Anda.',
    textEn:
      'Attention please, fifteen minutes remaining for the first examination session. Please review your answers and verify your student details.',
    enabled: true,
  },
  {
    time: '09:30',
    name: 'Ujian Sesi Pertama Selesai & Istirahat',
    category: 'istirahat',
    bellTone: 'istirahat',
    textId:
      'Perhatian, waktu pengerjaan ujian sesi pertama telah berakhir. Letakkan alat tulis Anda dan dipersilakan beristirahat di luar ruang ujian.',
    textEn:
      'Attention please, the first examination session has ended. Please put down your pens and leave the examination room for a short break.',
    enabled: true,
  },
  {
    time: '10:00',
    name: 'Ujian Sesi Kedua Dimulai',
    category: 'masuk',
    bellTone: 'standar',
    textId:
      'Perhatian, waktu pengerjaan ujian sesi kedua dimulai. Kepada seluruh peserta ujian dipersilakan mengerjakan soal dengan tenang dan jujur.',
    textEn:
      'Attention please, the second examination session begins now. All participants are reminded to work calmly and honestly.',
    enabled: true,
  },
  {
    time: '11:45',
    name: 'Ujian Hari Ini Selesai & Pulang',
    category: 'pulang',
    bellTone: 'pulang',
    textId:
      'Perhatian, seluruh sesi ujian hari ini telah selesai. Serahkan lembar jawaban kepada pengawas ruang dan dipersilakan pulang dengan tertib.',
    textEn:
      'Attention please, all examination sessions for today have concluded. Please submit your answer sheets to the proctor and leave orderly.',
    enabled: true,
  },
];

const RAMADHAN_DAY_TEMPLATE: Omit<ScheduleItem, 'id'>[] = [
  {
    time: '07:30',
    name: 'Tadarus & Pembinaan Ramadhan',
    category: 'upacara',
    bellTone: 'standar',
    textId:
      'Perhatian, kegiatan tadarus pagi dan pembinaan karakter bulan Ramadhan dimulai. Seluruh siswa diharapkan memasuki kelas dengan tertib.',
    textEn:
      'Attention please, the Ramadhan morning recitation and character session is about to begin. All students are expected to enter their classrooms orderly.',
    enabled: true,
  },
  {
    time: '08:00',
    name: 'Jam Pelajaran Ke-1 (Ramadhan)',
    category: 'masuk',
    bellTone: 'standar',
    textId:
      'Perhatian, saatnya jam pelajaran ke-1 dimulai.',
    textEn:
      'Attention please, the first period is now starting.',
    enabled: true,
  },
  {
    time: '08:35',
    name: 'Jam Pelajaran Ke-2 (Ramadhan)',
    category: 'pergantian',
    bellTone: 'pergantian',
    textId:
      'Perhatian, saatnya memasuki jam pelajaran ke-2.',
    textEn:
      'Attention please, it is now time for the second period.',
    enabled: true,
  },
  {
    time: '09:10',
    name: 'Jam Pelajaran Ke-3 (Ramadhan)',
    category: 'pergantian',
    bellTone: 'pergantian',
    textId:
      'Perhatian, saatnya memasuki jam pelajaran ke-3.',
    textEn:
      'Attention please, it is now time for the third period.',
    enabled: true,
  },
  {
    time: '09:45',
    name: 'Istirahat Singkat Ramadhan',
    category: 'istirahat',
    bellTone: 'istirahat',
    textId:
      'Perhatian, saatnya waktu istirahat singkat. Tetap jaga ketenangan dan kebersihan lingkungan sekolah.',
    textEn:
      'Attention please, it is now time for a short break. Please keep the school environment calm and clean.',
    enabled: true,
  },
  {
    time: '10:05',
    name: 'Jam Pelajaran Ke-4 (Ramadhan)',
    category: 'masuk',
    bellTone: 'standar',
    textId:
      'Perhatian, waktu istirahat telah selesai. Saatnya memasuki jam pelajaran ke-4.',
    textEn:
      'Attention please, break time is over. It is now time for the fourth period.',
    enabled: true,
  },
  {
    time: '10:40',
    name: 'Jam Pelajaran Ke-5 (Ramadhan)',
    category: 'pergantian',
    bellTone: 'pergantian',
    textId:
      'Perhatian, saatnya memasuki jam pelajaran ke-5.',
    textEn:
      'Attention please, it is now time for the fifth period.',
    enabled: true,
  },
  {
    time: '11:30',
    name: 'Pulang Sekolah & Shalat Dzuhur',
    category: 'pulang',
    bellTone: 'pulang',
    textId:
      'Perhatian, kegiatan pembelajaran hari ini telah selesai. Selamat berpuasa dan berhati-hatilah di jalan saat pulang.',
    textEn:
      'Attention please, today’s learning activities have concluded. Have a blessed fasting day and a safe trip home.',
    enabled: true,
  },
];

export function createDefaultProfileSchedules() {
  return {
    reguler: createDefaultWeeklySchedule(),
    ujian: {
      senin: stampIds('ujian-senin', EXAM_DAY_TEMPLATE),
      selasa: stampIds('ujian-selasa', EXAM_DAY_TEMPLATE),
      rabu: stampIds('ujian-rabu', EXAM_DAY_TEMPLATE),
      kamis: stampIds('ujian-kamis', EXAM_DAY_TEMPLATE),
      jumat: stampIds('ujian-jumat', EXAM_DAY_TEMPLATE.slice(0, 5)),
      sabtu: stampIds('ujian-sabtu', EXAM_DAY_TEMPLATE.slice(0, 4)),
    },
    ramadhan: {
      senin: stampIds('ramadhan-senin', RAMADHAN_DAY_TEMPLATE),
      selasa: stampIds('ramadhan-selasa', RAMADHAN_DAY_TEMPLATE),
      rabu: stampIds('ramadhan-rabu', RAMADHAN_DAY_TEMPLATE),
      kamis: stampIds('ramadhan-kamis', RAMADHAN_DAY_TEMPLATE),
      jumat: stampIds('ramadhan-jumat', RAMADHAN_DAY_TEMPLATE.slice(0, 6)),
      sabtu: stampIds('ramadhan-sabtu', RAMADHAN_DAY_TEMPLATE.slice(0, 6)),
    },
  };
}

export const CUSTOM_PAGING_TEMPLATES = [
  {
    id: 'tpl-siswa',
    title: 'Panggilan Siswa ke Ruang BK / TU',
    textId:
      'Perhatian, panggilan kepada perwakilan kelas untuk segera menuju ruang Tata Usaha sekarang juga. Terima kasih.',
    textEn:
      'Attention please, class representatives are requested to come to the administration office immediately. Thank you.',
  },
  {
    id: 'tpl-tamu',
    title: 'Informasi Tamu / Orang Tua',
    textId:
      'Perhatian, kepada wali kelas diharapkan menuju lobi utama sekolah karena terdapat tamu atau wali murid yang menunggu.',
    textEn:
      'Attention please, homeroom teachers are kindly requested to proceed to the main lobby to meet waiting visitors or parents.',
  },
  {
    id: 'tpl-hujan',
    title: 'Himbauan Cuaca Hujan & Parkir',
    textId:
      'Perhatian, dikarenakan kondisi cuaca hujan, seluruh siswa diharapkan tetap berteduh di koridor sekolah dan tidak berlarian di area licin.',
    textEn:
      'Attention please, due to rainy weather, all students are advised to remain under covered corridors and avoid running on slippery areas.',
  },
  {
    id: 'tpl-upacara-pindah',
    title: 'Perubahan Lokasi Kegiatan ke Aula',
    textId:
      'Perhatian, kegiatan bersama hari ini dialihkan dari lapangan utama ke Aula Serbaguna sekolah. Harap menyesuaikan dengan tertib.',
    textEn:
      'Attention please, today’s assembly has been relocated from the main field to the multipurpose hall. Please proceed orderly.',
  },
];

