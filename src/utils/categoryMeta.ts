import type {
  ChimePresetId,
  ScheduleProfileId,
  SessionBellTone,
  SessionCategory,
  SpeechEnergyLevel,
  VoiceCharacterPresetId,
} from '../types/bell';

export const CATEGORY_META: Record<
  SessionCategory,
  {
    label: string;
    textClass: string;
    dotColorClass: string;
    rowAccentClass: string;
  }
> = {
  masuk: {
    label: 'Masuk',
    textClass: 'text-emerald-700',
    dotColorClass: 'bg-emerald-600',
    rowAccentClass: 'text-emerald-700',
  },
  pergantian: {
    label: 'Pergantian Jam',
    textClass: 'text-blue-700',
    dotColorClass: 'bg-blue-600',
    rowAccentClass: 'text-blue-700',
  },
  istirahat: {
    label: 'Istirahat',
    textClass: 'text-amber-700',
    dotColorClass: 'bg-amber-600',
    rowAccentClass: 'text-amber-700',
  },
  upacara: {
    label: 'Upacara / Literasi',
    textClass: 'text-indigo-700',
    dotColorClass: 'bg-indigo-600',
    rowAccentClass: 'text-indigo-700',
  },
  pulang: {
    label: 'Pulang',
    textClass: 'text-rose-700',
    dotColorClass: 'bg-rose-600',
    rowAccentClass: 'text-rose-700',
  },
};

export const BELL_TONE_LABELS: Record<SessionBellTone, string> = {
  standar: 'Nada Standar',
  pergantian: 'Nada Pergantian Jam',
  istirahat: 'Nada Istirahat',
  pulang: 'Nada Pulang',
};

export const CHIME_PRESET_LABELS: Record<ChimePresetId, string> = {
  westminster: 'Westminster Chimes (4 Nada Klasik)',
  big_ben_full: 'Westminster Agung (8 Nada Katedral)',
  carillon_royal: 'Carillon Royale (Arpeggio Lonceng 5 Nada)',
  japanese_school: 'Bel Sekolah Jepang (Kin-Kon-Kan-Kon)',
  chime_asc: 'Ding-Dong Naik (4 Nada Cerah)',
  chime_desc: 'Ding-Dong Turun (2 Nada Penutup)',
  chime_double: 'Bel Sekolah Ganda (2 Nada)',
  chime_soft_triad: 'Harmoni Lembut (3 Nada Istirahat)',
  marimba_warm: 'Marimba Kayu Hangat (4 Nada Melodis)',
  crystal_arpeggio: 'Kristal Lonceng Modern (5 Nada Jernih)',
  gong_nusantara: 'Gong Gema Nusantara (Upacara / Pulang)',
  fanfare_ceremony: 'Fanfare Semangat Pagi (4 Nada Tegap)',
  digital_beeps: 'Bip Digital Presisi (3 Nada Ujian/Lab)',
  emergency_pulse: 'Sinyal Darurat (Evakuasi)',
  pre_bell_ping: 'Pra-Bel Klasik (2 Nada Lembut)',
  pre_bell_chime_3: 'Pra-Bel Harmoni (3 Nada Lembut)',
  pre_bell_harp: 'Pra-Bel Harpa Tenang (4 Nada)',
  pre_bell_xylophone: 'Pra-Bel Silofon Ceria (3 Ketuk)',
  pre_bell_pulse_soft: 'Pra-Bel Bip Persiapan (2x Halus)',
  pre_bell_gong_soft: 'Pra-Bel Genta Tenang (1 Nada Gema)',
  custom: 'Audio MP3/WAV Kustom (Unggahan)',
  custom_notes: 'Nada Buatan Sendiri (Editor Not)',
};

export const VOICE_CHARACTER_META: Record<
  VoiceCharacterPresetId,
  {
    label: string;
    tagline: string;
    rate: number;
    pitch: number;
    energy: SpeechEnergyLevel;
    sampleId: string;
    sampleEn: string;
  }
> = {
  natural_netral: {
    label: 'Netral Formal',
    tagline: 'Jelas, seimbang, dan resmi untuk harian.',
    rate: 0.96,
    pitch: 1.0,
    energy: 'normal',
    sampleId:
      'Perhatian, kegiatan belajar mengajar akan segera dimulai. Seluruh siswa harap bersiap dengan tertib.',
    sampleEn:
      'Attention please, learning activities are about to begin. All students please prepare orderly.',
  },
  energik_pagi: {
    label: 'Energik & Bersemangat',
    tagline: 'Nada ceria, penuh tenaga, intonasi hidup!',
    rate: 1.04,
    pitch: 1.12,
    energy: 'ekspresif',
    sampleId:
      'Perhatian! Selamat pagi seluruh siswa hebat! Saatnya memulai pelajaran pertama dengan penuh semangat dan fokus!',
    sampleEn:
      'Attention please! Good morning everyone! It is time to start our first period with high energy and great focus!',
  },
  tegas_berwibawa: {
    label: 'Tegas & Berwibawa',
    tagline: 'Intonasi mantap, komando jelas & berkarakter.',
    rate: 0.95,
    pitch: 0.86,
    energy: 'bertenaga',
    sampleId:
      'Perhatian, kepada seluruh siswa diminta segera memasuki ruang kelas masing-masing sekarang juga.',
    sampleEn:
      'Attention please, all students are instructed to enter their respective classrooms immediately.',
  },
  hangat_ramah: {
    label: 'Ramah & Hangat',
    tagline: 'Bersahabat & menenangkan untuk istirahat/literasi.',
    rate: 0.92,
    pitch: 1.07,
    energy: 'bertenaga',
    sampleId:
      'Perhatian, saatnya waktu istirahat telah tiba. Selamat beristirahat, jaga kebersihan, dan tetap semangat.',
    sampleEn:
      'Attention please, break time has arrived. Enjoy your rest, keep our school clean, and stay energized.',
  },
  berita_profesional: {
    label: 'Penyiar Berita (Broadcast)',
    tagline: 'Artikulasi cepat, dinamis, & tajam ala penyiar.',
    rate: 1.09,
    pitch: 1.03,
    energy: 'ekspresif',
    sampleId:
      'Perhatian, informasi penting sekolah! Perubahan jadwal kegiatan berlaku mulai pukul sepuluh pagi ini.',
    sampleEn:
      'Attention please, important school announcement! The updated activity schedule takes effect at ten this morning.',
  },
  upacara_khidmat: {
    label: 'Khidmat & Agung',
    tagline: 'Tempo terukur, mendalam untuk upacara & doa.',
    rate: 0.85,
    pitch: 0.92,
    energy: 'bertenaga',
    sampleId:
      'Perhatian, upacara bendera akan segera dimulai. Seluruh peserta dimohon berdiri dengan sikap sempurna.',
    sampleEn:
      'Attention please, the flag ceremony is about to begin. All participants are kindly requested to stand at attention.',
  },
  kustom: {
    label: 'Pengaturan Manual Kustom',
    tagline: 'Atur kecepatan, tinggi nada, dan tekanan sendiri.',
    rate: 0.98,
    pitch: 1.0,
    energy: 'bertenaga',
    sampleId:
      'Perhatian, ini adalah uji coba karakter suara kustom bel sekolah dwibahasa.',
    sampleEn:
      'Attention please, this is a custom voice character test for the bilingual school bell.',
  },
};

export const SPEECH_ENERGY_META: Record<
  SpeechEnergyLevel,
  {
    label: string;
    description: string;
  }
> = {
  normal: {
    label: 'Standar Datar',
    description: 'Satu intonasi seragam untuk keseluruhan pengumuman.',
  },
  bertenaga: {
    label: 'Bertenaga (Penekanan Kalimat)',
    description: 'Penekanan nada pada kata pembuka dan tiap kalimat baru.',
  },
  ekspresif: {
    label: 'Ekspresif & Energik',
    description: 'Intonasi dinamis naik-turun antar klausa dengan jeda ritmis.',
  },
};

export const SCHEDULE_PROFILE_META: Record<
  ScheduleProfileId,
  {
    label: string;
    description: string;
  }
> = {
  reguler: {
    label: 'Reguler (Normal)',
    description: 'Jadwal kegiatan belajar mengajar mingguan standar.',
  },
  ujian: {
    label: 'Mode Ujian / Sumatif',
    description: 'Jadwal khusus pelaksanaan ujian sesi 1 & 2.',
  },
  ramadhan: {
    label: 'Mode Ramadhan',
    description: 'Jadwal pembelajaran dipadatkan & tadarus pagi.',
  },
  libur: {
    label: 'Mode Libur (Senyap)',
    description: 'Menjeda seluruh bel otomatis tanpa menghapus jadwal.',
  },
};
