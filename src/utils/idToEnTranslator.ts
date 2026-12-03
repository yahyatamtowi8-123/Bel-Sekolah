// Offline Indonesian -> English translator tailored for Indonesian school announcements

const PHRASE_RULES: [RegExp, string][] = [
  // Opening & Closing Salutations
  [/\bterima kasih atas perhatiannya\b/gi, 'thank you for your attention'],
  [/\bterima kasih banyak\b/gi, 'thank you very much'],
  [/\bterima kasih\b/gi, 'thank you'],
  [/\bmohon perhatiannya\b/gi, 'your attention please'],
  [/\bmohon perhatian\b/gi, 'your attention please'],
  [/\bperhatian,\s*/gi, 'Attention please, '],
  [/\bperhatian!\s*/gi, 'Attention please! '],
  [/\bperhatian\b/gi, 'Attention please'],
  [/\bselamat pagi\b/gi, 'good morning'],
  [/\bselamat siang\b/gi, 'good afternoon'],
  [/\bselamat sore\b/gi, 'good afternoon'],
  [/\bselamat datang\b/gi, 'welcome'],
  [/\bselamat belajar\b/gi, 'have a great study session'],
  [/\bselamat beristirahat\b/gi, 'enjoy your break'],
  [/\bberhati-hatilah di jalan saat pulang\b/gi, 'have a safe trip home'],
  [/\bberhati-hatilah di jalan\b/gi, 'please be careful on the road'],

  // Audiences & Roles
  [/\bkepada seluruh warga sekolah\b/gi, 'to all school members'],
  [/\bseluruh warga sekolah\b/gi, 'all school members'],
  [/\bkepada bapak dan ibu guru\b/gi, 'to all teachers'],
  [/\bbapak dan ibu guru\b/gi, 'all teachers'],
  [/\bdewan guru\b/gi, 'the teachers council'],
  [/\bwali kelas\b/gi, 'homeroom teachers'],
  [/\bkepala sekolah\b/gi, 'the school principal'],
  [/\bguru piket\b/gi, 'the duty teacher'],
  [/\bkepada seluruh siswa-siswi\b/gi, 'to all students'],
  [/\bkepada seluruh siswa\b/gi, 'to all students'],
  [/\bseluruh siswa-siswi\b/gi, 'all students'],
  [/\bseluruh siswa\b/gi, 'all students'],
  [/\bpara siswa\b/gi, 'all students'],
  [/\bperwakilan kelas\b/gi, 'class representatives'],
  [/\bketua kelas\b/gi, 'class leaders'],
  [/\borang tua siswa\b/gi, 'parents and guardians'],
  [/\bwali murid\b/gi, 'parents and guardians'],
  [/\bseluruh peserta ujian\b/gi, 'all exam participants'],
  [/\bseluruh peserta\b/gi, 'all participants'],
  [/\bpanitia ujian\b/gi, 'the exam committee'],
  [/\bpengurus osis\b/gi, 'student council members'],

  // Verbs & Directives
  [/\bdiumumkan kepada\b/gi, 'it is announced to'],
  [/\bdiinformasikan kepada\b/gi, 'please be informed'],
  [/\bpanggilan kepada\b/gi, 'calling'],
  [/\bdimohon untuk segera\b/gi, 'are kindly requested to immediately'],
  [/\bdiharapkan untuk segera\b/gi, 'are expected to immediately'],
  [/\bdiharapkan segera\b/gi, 'are expected to immediately'],
  [/\bdimohon agar\b/gi, 'are kindly requested to'],
  [/\bdimohon untuk\b/gi, 'are kindly requested to'],
  [/\bdimohon\b/gi, 'are kindly requested'],
  [/\bdiharapkan kepada\b/gi, 'it is expected of'],
  [/\bdiharapkan untuk\b/gi, 'are expected to'],
  [/\bdiharapkan\b/gi, 'are expected to'],
  [/\bdipersilakan untuk\b/gi, 'are kindly invited to'],
  [/\bdipersilakan\b/gi, 'are kindly invited to'],
  [/\bharap segera\b/gi, 'please immediately'],
  [/\bsegera menuju ke\b/gi, 'proceed immediately to'],
  [/\bsegera menuju\b/gi, 'proceed immediately to'],
  [/\bsegera masuk ke dalam\b/gi, 'enter immediately into'],
  [/\bsegera memasuki\b/gi, 'immediately enter'],
  [/\bmasuk ke dalam kelas\b/gi, 'enter the classroom'],
  [/\bkembali ke kelas\b/gi, 'return to the classroom'],
  [/\btetap berada di dalam\b/gi, 'remain inside'],
  [/\btetap berada di\b/gi, 'remain at'],
  [/\btetap berteduh di\b/gi, 'stay sheltered in'],
  [/\bmenyiapkan perlengkapan belajar\b/gi, 'prepare your learning materials'],
  [/\bmenjaga kebersihan lingkungan sekolah\b/gi, 'keep the school environment clean'],
  [/\bmenjaga ketertiban\b/gi, 'maintain order'],
  [/\bmengikuti kegiatan\b/gi, 'attend the activity'],
  [/\bmengikuti rapat\b/gi, 'attend the meeting'],
  [/\bmengikuti upacara\b/gi, 'attend the ceremony'],
  [/\bmengikuti pembelajaran\b/gi, 'join the lesson'],
  [/\btidak berlarian\b/gi, 'avoid running'],
  [/\bdilarang keras\b/gi, 'strictly prohibited from'],
  [/\bdilarang\b/gi, 'not allowed to'],
  [/\bharap menyesuaikan\b/gi, 'please adjust accordingly'],
  [/\bdialihkan ke\b/gi, 'has been relocated to'],
  [/\bdipindahkan ke\b/gi, 'has been moved to'],

  // Time & Events
  [/\bjam pelajaran ke-(\d+)\b/gi, 'period $1'],
  [/\bjam pelajaran pertama\b/gi, 'the first period'],
  [/\bjam pelajaran terakhir\b/gi, 'the final period'],
  [/\bjam pelajaran\b/gi, 'the lesson period'],
  [/\bjam ke-(\d+)\b/gi, 'period $1'],
  [/\bwaktu istirahat pertama\b/gi, 'the first break time'],
  [/\bwaktu istirahat kedua\b/gi, 'the second break time'],
  [/\bwaktu istirahat\b/gi, 'break time'],
  [/\bistirahat pertama\b/gi, 'the first break'],
  [/\bistirahat kedua\b/gi, 'the second break'],
  [/\bupacara bendera\b/gi, 'the flag ceremony'],
  [/\bliterasi pagi\b/gi, 'morning literacy session'],
  [/\brapat koordinasi\b/gi, 'coordination meeting'],
  [/\brapat guru\b/gi, 'teachers meeting'],
  [/\bpulang sekolah\b/gi, 'school dismissal'],
  [/\bshalat dzuhur\b/gi, 'midday prayer'],
  [/\bsholat dzuhur\b/gi, 'midday prayer'],
  [/\bshalat jumat\b/gi, 'Friday prayer'],
  [/\bsholat jumat\b/gi, 'Friday prayer'],
  [/\bcuaca hujan\b/gi, 'rainy weather'],
  [/\bhujan deras\b/gi, 'heavy rain'],
  [/\bkeadaan darurat\b/gi, 'emergency situation'],
  [/\bevakuasi segera\b/gi, 'immediate evacuation'],

  // School Locations
  [/\bruang tata usaha\b/gi, 'the administration office'],
  [/\bruang tu\b/gi, 'the administration office'],
  [/\btata usaha\b/gi, 'the administration office'],
  [/\bruang bk\b/gi, 'the counseling room'],
  [/\bruang guru\b/gi, 'the teachers room'],
  [/\bruang kepala sekolah\b/gi, 'the principal office'],
  [/\bruang kelas masing-masing\b/gi, 'their respective classrooms'],
  [/\bruang kelas\b/gi, 'the classroom'],
  [/\bruang uks\b/gi, 'the school health clinic'],
  [/\buks\b/gi, 'the school health clinic'],
  [/\blaboratorium komputer\b/gi, 'the computer laboratory'],
  [/\blaboratorium ipa\b/gi, 'the science laboratory'],
  [/\blaboratorium\b/gi, 'the laboratory'],
  [/\baula serbaguna\b/gi, 'the multipurpose hall'],
  [/\baula sekolah\b/gi, 'the school hall'],
  [/\blapangan upacara\b/gi, 'the ceremony field'],
  [/\blapangan utama\b/gi, 'the main field'],
  [/\bperpustakaan\b/gi, 'the library'],
  [/\bmushola sekolah\b/gi, 'the school prayer room'],
  [/\bmushola\b/gi, 'the prayer room'],
  [/\blobi utama sekolah\b/gi, 'the main school lobby'],
  [/\blobi utama\b/gi, 'the main lobby'],
  [/\bkoridor sekolah\b/gi, 'the school corridors'],
  [/\barea parkir\b/gi, 'the parking area'],
  [/\btempat parkir\b/gi, 'the parking area'],
  [/\bgerbang sekolah\b/gi, 'the school gate'],
  [/\bkantin sekolah\b/gi, 'the school canteen'],
  [/\bkantin\b/gi, 'the canteen'],

  // Status & Transitions
  [/\bakan segera dimulai\b/gi, 'is about to begin'],
  [/\btelah selesai\b/gi, 'has ended'],
  [/\btelah usai\b/gi, 'has concluded'],
  [/\bsekarang juga\b/gi, 'right now'],
  [/\bpada pukul\b/gi, 'at'],
  [/\bpukul (\d{1,2})[.:](\d{2})\b/gi, 'at $1:$2'],
  [/\btepat waktu\b/gi, 'on time'],
  [/\bdengan tertib\b/gi, 'orderly'],
  [/\bdengan tenang\b/gi, 'calmly'],
  [/\bdengan penuh semangat\b/gi, 'with full enthusiasm'],
  [/\bhari ini\b/gi, 'today'],
  [/\bbesok pagi\b/gi, 'tomorrow morning'],
  [/\bbesok\b/gi, 'tomorrow'],
  [/\bpagi ini\b/gi, 'this morning'],
  [/\bsiang ini\b/gi, 'this afternoon'],
];

const WORD_MAP: Record<string, string> = {
  saatnya: 'it is time for',
  sekarang: 'now',
  segera: 'immediately',
  harap: 'please',
  mohon: 'please',
  tolong: 'please',
  untuk: 'to',
  kepada: 'to',
  dari: 'from',
  di: 'at',
  ke: 'to',
  dalam: 'inside',
  pada: 'at',
  dan: 'and',
  atau: 'or',
  serta: 'as well as',
  karena: 'because',
  dikarenakan: 'due to',
  sebab: 'because',
  agar: 'so that',
  supaya: 'so that',
  tentang: 'regarding',
  mengenai: 'regarding',
  seluruh: 'all',
  semua: 'all',
  setiap: 'every',
  siswa: 'students',
  siswi: 'students',
  murid: 'students',
  guru: 'teachers',
  kelas: 'class',
  sekolah: 'school',
  ruang: 'room',
  ruangan: 'room',
  aula: 'hall',
  lapangan: 'field',
  ujian: 'exam',
  ulangan: 'test',
  rapat: 'meeting',
  kegiatan: 'activity',
  acara: 'event',
  pelajaran: 'lesson',
  belajar: 'study',
  istirahat: 'break',
  pulang: 'dismissal',
  masuk: 'entry',
  upacara: 'ceremony',
  tamu: 'visitors',
  menunggu: 'waiting',
  berkumpul: 'gather',
  datang: 'come',
  menuju: 'proceed to',
  kembali: 'return',
  mulai: 'start',
  dimulai: 'begin',
  selesai: 'finished',
  berakhir: 'ended',
  berdoa: 'pray',
  bersiap: 'prepare',
  menyiapkan: 'prepare',
  mengambil: 'collect',
  membawa: 'bring',
  mengumpulkan: 'submit',
  tugas: 'assignment',
  buku: 'books',
  tas: 'bags',
  barang: 'belongings',
  bawaan: 'personal items',
  kebersihan: 'cleanliness',
  lingkungan: 'environment',
  ketertiban: 'order',
  keamanan: 'safety',
  keselamatan: 'safety',
  hujan: 'rain',
  cuaca: 'weather',
  area: 'area',
  licin: 'slippery',
  parkir: 'parking',
  motor: 'motorcycles',
  mobil: 'cars',
  sepeda: 'bicycles',
  hadir: 'present',
  wajib: 'required to',
  penting: 'important',
  informasi: 'information',
  pengumuman: 'announcement',
  pemberitahuan: 'notice',
  jadwal: 'schedule',
  perubahan: 'change',
  waktu: 'time',
  menit: 'minutes',
  jam: 'hour',
  fokus: 'focused',
  semangat: 'enthusiastic',
  tetap: 'stay',
  tertib: 'orderly',
  tenang: 'calm',
  cepat: 'quickly',
  jalan: 'road',
  hati: 'careful',
  selamat: 'have a safe',
  doa: 'prayer',
  ibadah: 'worship',
  bersama: 'together',
  tersebut: 'mentioned',
  yang: 'who',
  sedang: 'currently',
  akan: 'will',
  telah: 'has',
  sudah: 'already',
  belum: 'not yet',
  tidak: 'not',
  jangan: 'do not',
  berlaku: 'effective',
  masing: 'each',
};

function cleanSentenceGrammar(sentence: string): string {
  let out = sentence
    // Remove common Indonesian filler connectors before verbs in English
    .replace(/\bto to\b/gi, 'to')
    .replace(/\bplease please\b/gi, 'please')
    .replace(/\bthe the\b/gi, 'the')
    .replace(/\bat inside\b/gi, 'inside')
    .replace(/\bto proceed immediately to\b/gi, 'proceed immediately to')
    .replace(/\bare kindly requested to to\b/gi, 'are kindly requested to')
    .replace(/\bare expected to to\b/gi, 'are expected to')
    .replace(/\bare kindly invited to to\b/gi, 'are kindly invited to')
    .replace(/\bto all students are kindly\b/gi, 'all students are kindly')
    .replace(/\bto all students are expected\b/gi, 'all students are expected')
    .replace(/\bto all teachers are kindly\b/gi, 'all teachers are kindly')
    .replace(/\s+([,.!?])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!out) return '';
  return out.charAt(0).toUpperCase() + out.slice(1);
}

/**
 * Translates Indonesian school announcement text into clean, natural English
 * completely offline in real time.
 */
export function translateIdToEn(textId: string): string {
  const trimmed = textId.trim();
  if (!trimmed) return '';

  // Split by sentence boundaries while retaining delimiters
  const parts = trimmed.split(/([.!?]+(?:\s+|$))/);
  const translatedParts: string[] = [];

  for (let i = 0; i < parts.length; i += 2) {
    const rawSentence = parts[i] ?? '';
    const delimiter = parts[i + 1] ?? '';
    if (!rawSentence.trim()) {
      if (delimiter) translatedParts.push(delimiter);
      continue;
    }

    let working = rawSentence;

    // 1. Apply longest-match multi-word phrase replacements
    for (const [pattern, replacement] of PHRASE_RULES) {
      working = working.replace(pattern, replacement);
    }

    // 2. Translate remaining isolated Indonesian words cleanly
    working = working.replace(/\b([a-zA-Z-]+)\b/g, (token) => {
      const lower = token.toLowerCase();
      if (WORD_MAP[lower]) {
        return WORD_MAP[lower];
      }
      return token;
    });

    const cleaned = cleanSentenceGrammar(working);
    if (cleaned) {
      translatedParts.push(cleaned + (delimiter || ''));
    }
  }

  return translatedParts.join('').trim();
}
