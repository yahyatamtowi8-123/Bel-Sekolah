// Offline Indonesian -> English translator tailored for Indonesian school announcements

const ORDINAL_MAP: Record<number, string> = {
  1: 'first',
  2: 'second',
  3: 'third',
  4: 'fourth',
  5: 'fifth',
  6: 'sixth',
  7: 'seventh',
  8: 'eighth',
  9: 'ninth',
  10: 'tenth',
  11: 'eleventh',
  12: 'twelfth',
};

function formatOrdinalPeriod(rawNumber: string, withArticle = true): string {
  const num = Number.parseInt(rawNumber, 10);
  const ord = ORDINAL_MAP[num];
  if (ord) {
    return withArticle ? `the ${ord} period` : `${ord} period`;
  }
  return `period ${rawNumber}`;
}

const PHRASE_RULES: [RegExp, string][] = [
  // Opening & Closing Salutations & Warnings
  [/\bterima kasih atas perhatiannya\b/gi, 'thank you for your attention'],
  [/\bterima kasih atas perhatian dan kerjasamanya\b/gi, 'thank you for your attention and cooperation'],
  [/\bterima kasih banyak\b/gi, 'thank you very much'],
  [/\bterima kasih\b/gi, 'thank you'],
  [/\bmohon perhatiannya\b/gi, 'your attention please'],
  [/\bmohon perhatian\b/gi, 'your attention please'],
  [/\bperingatan darurat!\s*/gi, 'Emergency alert! '],
  [/\bperingatan darurat\b/gi, 'emergency alert'],
  [/\bperhatian,\s*/gi, 'Attention please, '],
  [/\bperhatian!\s*/gi, 'Attention please! '],
  [/\bperhatian\b/gi, 'Attention please'],
  [/\bselamat pagi\b/gi, 'good morning'],
  [/\bselamat siang\b/gi, 'good afternoon'],
  [/\bselamat sore\b/gi, 'good afternoon'],
  [/\bselamat datang\b/gi, 'welcome'],
  [/\bselamat belajar\b/gi, 'have a great study session'],
  [/\bselamat beristirahat di akhir pekan\b/gi, 'have a wonderful weekend'],
  [/\bselamat beristirahat\b/gi, 'enjoy your break'],
  [/\bsampai jumpa pada hari senin\b/gi, 'see you on Monday'],
  [/\bselamat berpuasa\b/gi, 'have a blessed fasting day'],
  [/\bberhati-hatilah di jalan saat pulang\b/gi, 'have a safe trip home'],
  [/\bberhati-hatilah di jalan\b/gi, 'please be careful on the road'],
  [/\bhati-hati di jalan\b/gi, 'have a safe journey home'],
  [/\bselamat pulang\b/gi, 'have a safe trip home'],

  // Audiences & Roles (Longest First)
  [/\bseluruh siswa, guru, dan staf\b/gi, 'all students, teachers, and staff'],
  [/\bkepada seluruh warga sekolah\b/gi, 'to all school members'],
  [/\bseluruh warga sekolah\b/gi, 'all school members'],
  [/\bkepada bapak dan ibu guru\b/gi, 'to all teachers'],
  [/\bbapak dan ibu guru\b/gi, 'all teachers'],
  [/\bdewan guru\b/gi, 'the teachers council'],
  [/\bwali kelas\b/gi, 'homeroom teachers'],
  [/\bkepala sekolah\b/gi, 'the school principal'],
  [/\bguru piket\b/gi, 'the duty teacher'],
  [/\bpengawas ruang\b/gi, 'the exam proctor'],
  [/\bpengawas ujian\b/gi, 'the exam proctor'],
  [/\bkepada seluruh peserta upacara\b/gi, 'all ceremony participants'],
  [/\bseluruh peserta upacara\b/gi, 'all ceremony participants'],
  [/\bkepada seluruh peserta ujian\b/gi, 'all exam participants'],
  [/\bseluruh peserta ujian\b/gi, 'all exam participants'],
  [/\bseluruh peserta\b/gi, 'all participants'],
  [/\bkepada siswa yang beragama islam\b/gi, 'Muslim students'],
  [/\bsiswa yang beragama islam\b/gi, 'Muslim students'],
  [/\bkepada seluruh siswa-siswi\b/gi, 'all students'],
  [/\bkepada seluruh siswa\b/gi, 'all students'],
  [/\bseluruh siswa-siswi\b/gi, 'all students'],
  [/\bseluruh siswa\b/gi, 'all students'],
  [/\bpara siswa\b/gi, 'all students'],
  [/\bperwakilan kelas\b/gi, 'class representatives'],
  [/\bketua kelas\b/gi, 'class leaders'],
  [/\borang tua siswa\b/gi, 'parents and guardians'],
  [/\bwali murid\b/gi, 'parents and guardians'],
  [/\bpanitia ujian\b/gi, 'the exam committee'],
  [/\bpengurus osis\b/gi, 'student council members'],

  // Verbs & Directives (Natural English Imperatives / Passive Constructions)
  [/\bdiumumkan kepada\b/gi, 'it is announced to'],
  [/\bdiinformasikan kepada\b/gi, 'please be informed'],
  [/\bpengumuman khusus untuk\b/gi, 'a special announcement for'],
  [/\bpanggilan kepada\b/gi, 'calling'],
  [/\bdimohon kehadirannya di\b/gi, 'your presence is kindly requested at'],
  [/\bdimohon untuk segera\b/gi, 'are kindly requested to immediately'],
  [/\bdiharapkan untuk segera\b/gi, 'are expected to immediately'],
  [/\bdimohon segera\b/gi, 'are kindly requested to immediately'],
  [/\bdiharapkan segera\b/gi, 'are expected to immediately'],
  [/\bdimohon agar\b/gi, 'are kindly requested to'],
  [/\bdimohon untuk\b/gi, 'are kindly requested to'],
  [/\bdimohon\b/gi, 'are kindly requested to'],
  [/\bdiharapkan kepada\b/gi, ''],
  [/\bdiharapkan untuk\b/gi, 'are expected to'],
  [/\bdiharapkan\b/gi, 'are expected to'],
  [/\bdipersilakan untuk\b/gi, 'are kindly invited to'],
  [/\bdipersilakan\b/gi, 'are kindly invited to'],
  [/\bharap tetap tenang\b/gi, 'please remain calm'],
  [/\bharap segera\b/gi, 'please immediately'],
  [/\bsegera meninggalkan gedung melalui\b/gi, 'immediately evacuate the building via'],
  [/\bsegera menuju ke\b/gi, 'proceed immediately to'],
  [/\bsegera menuju\b/gi, 'proceed immediately to'],
  [/\bsegera masuk ke dalam kelas\b/gi, 'immediately enter the classroom'],
  [/\bsegera masuk ke ruang kelas\b/gi, 'immediately enter the classroom'],
  [/\bsegera memasuki ruang kelas masing-masing\b/gi, 'immediately enter their respective classrooms'],
  [/\bsegera memasuki ruang ujian\b/gi, 'immediately enter the examination room'],
  [/\bsegera memasuki\b/gi, 'immediately enter'],
  [/\bmasuk ke dalam kelas\b/gi, 'enter the classroom'],
  [/\bmemasuki ruang kelas masing-masing\b/gi, 'enter their respective classrooms'],
  [/\bmemasuki ruang kelas yang dijadwalkan\b/gi, 'proceed to their scheduled classrooms'],
  [/\bmemasuki ruang kelas\b/gi, 'enter the classroom'],
  [/\bmemasuki kelas\b/gi, 'enter the classroom'],
  [/\bmenempati kursi sesuai nomor peserta\b/gi, 'take your assigned seats'],
  [/\bmenyiapkan perlengkapan belajar\b/gi, 'prepare your learning materials'],
  [/\bmenyiapkan alat tulis\b/gi, 'prepare your stationery'],
  [/\bmeletakkan alat tulis\b/gi, 'put down your stationery'],
  [/\bletakkan alat tulis anda\b/gi, 'please put down your stationery'],
  [/\bmengerjakan soal dengan tenang dan jujur\b/gi, 'work on the exam calmly and honestly'],
  [/\bmengerjakan soal\b/gi, 'work on the exam'],
  [/\bmemeriksa kembali kelengkapan jawaban dan identitas anda\b/gi, 'review your answers and verify your student details'],
  [/\bperiksa kembali kelengkapan jawaban dan identitas anda\b/gi, 'please review your answers and verify your student details'],
  [/\bperiksa barang bawaan anda\b/gi, 'check your personal belongings'],
  [/\brapikan peralatan belajar\b/gi, 'please tidy up your study materials'],
  [/\bserahkan lembar jawaban kepada\b/gi, 'submit your answer sheets to'],
  [/\bkembali ke dalam kelas\b/gi, 'return to the classroom'],
  [/\bkembali ke kelas tepat waktu\b/gi, 'return to class on time'],
  [/\bkembali ke kelas\b/gi, 'return to the classroom'],
  [/\btetap berada di dalam kelas\b/gi, 'remain inside the classroom'],
  [/\btetap berada di dalam\b/gi, 'remain inside'],
  [/\btetap berada di\b/gi, 'remain at'],
  [/\btetap berteduh di\b/gi, 'stay sheltered in'],
  [/\btetap jaga ketenangan\b/gi, 'please maintain calm'],
  [/\btetap jaga semangat hingga akhir kegiatan belajar\b/gi, 'keep up your spirit until the end of the lesson'],
  [/\btetap fokus dan semangat dalam mengikuti pembelajaran\b/gi, 'stay focused and enthusiastic in your studies'],
  [/\bmenjaga ketenangan dan khidmat selama upacara berlangsung\b/gi, 'maintain silence and solemnity throughout the ceremony'],
  [/\bmenjaga kebersihan lingkungan sekolah\b/gi, 'keep the school environment clean'],
  [/\bmenjaga kebersihan area sekolah\b/gi, 'keep the school area clean'],
  [/\bmenjaga kebersihan sekolah\b/gi, 'keep the school clean'],
  [/\bjagalah kebersihan area sekolah\b/gi, 'keep the school area clean'],
  [/\bjagalah ketertiban selama ujian berlangsung\b/gi, 'maintain order throughout the examination'],
  [/\bmenjaga ketertiban\b/gi, 'maintain order'],
  [/\bberdoa sebelum pelajaran dimulai\b/gi, 'pray before the lesson starts'],
  [/\bmenunaikan ibadah\b/gi, 'perform prayers'],
  [/\bmempersiapkan diri untuk\b/gi, 'prepare yourselves for'],
  [/\bmengikuti kegiatan\b/gi, 'attend the activity'],
  [/\bmengikuti rapat koordinasi\b/gi, 'attend the coordination meeting'],
  [/\bmengikuti rapat\b/gi, 'attend the meeting'],
  [/\bmengikuti upacara\b/gi, 'attend the ceremony'],
  [/\bmengikuti pembelajaran\b/gi, 'join the lesson'],
  [/\bdilarang membuka catatan\b/gi, 'opening notes is strictly prohibited'],
  [/\btidak berlarian di area licin\b/gi, 'avoid running on slippery areas'],
  [/\btidak berlarian\b/gi, 'avoid running'],
  [/\bdilarang keras\b/gi, 'strictly prohibited from'],
  [/\bdilarang\b/gi, 'not allowed to'],
  [/\bharap menyesuaikan\b/gi, 'please adjust accordingly'],
  [/\bdialihkan dari\b/gi, 'has been relocated from'],
  [/\bdialihkan ke\b/gi, 'has been relocated to'],
  [/\bdipindahkan ke\b/gi, 'has been moved to'],

  // Time, Periods & School Events
  [/\bjam pelajaran berikutnya\b/gi, 'the next period'],
  [/\bjam pelajaran terakhir\b/gi, 'the final period'],
  [/\bjam pelajaran pertama\b/gi, 'the first period'],
  [/\bsaatnya memasuki jam pelajaran ke-(\d+)\b/gi, 'it is now time for $1-period-ordinal'],
  [/\bmemasuki jam pelajaran ke-(\d+)\b/gi, 'it is now time for $1-period-ordinal'],
  [/\bjam pelajaran ke-(\d+)\b/gi, '$1-period-ordinal'],
  [/\bjam pelajaran\b/gi, 'the lesson period'],
  [/\bjam ke-(\d+)\b/gi, '$1-period-ordinal'],
  [/\bwaktu istirahat pertama\b/gi, 'the first break'],
  [/\bwaktu istirahat kedua\b/gi, 'the second break'],
  [/\bwaktu istirahat singkat\b/gi, 'a short break'],
  [/\bwaktu istirahat\b/gi, 'break time'],
  [/\bistirahat pertama\b/gi, 'the first break'],
  [/\bistirahat kedua\b/gi, 'the second break'],
  [/\bistirahat singkat\b/gi, 'a short break'],
  [/\bpelaksanaan ibadah shalat dzuhur\b/gi, 'midday prayer'],
  [/\bibadah shalat dzuhur\b/gi, 'midday prayer'],
  [/\bibadah shalat jumat\b/gi, 'Friday prayer'],
  [/\bshalat dzuhur\b/gi, 'midday prayer'],
  [/\bsholat dzuhur\b/gi, 'midday prayer'],
  [/\bshalat jumat\b/gi, 'Friday prayer'],
  [/\bsholat jumat\b/gi, 'Friday prayer'],
  [/\bshalat ashar\b/gi, 'afternoon prayer'],
  [/\bsholat ashar\b/gi, 'afternoon prayer'],
  [/\bshalat dhuha\b/gi, 'morning Dhuha prayer'],
  [/\bsholat dhuha\b/gi, 'morning Dhuha prayer'],
  [/\bupacara bendera hari senin\b/gi, 'the Monday Flag Ceremony'],
  [/\bupacara bendera\b/gi, 'the flag ceremony'],
  [/\bapel pagi dan pembinaan karakter\b/gi, 'the morning assembly and character building session'],
  [/\bapel pagi\b/gi, 'the morning assembly'],
  [/\bpembinaan karakter\b/gi, 'character building session'],
  [/\btadarus pagi\b/gi, 'morning Quran recitation'],
  [/\btadarus\b/gi, 'Quran recitation'],
  [/\bliterasi pagi\b/gi, 'the morning literacy session'],
  [/\bjumat bersih dan senam pagi\b/gi, 'Friday Cleanliness and Morning Exercise'],
  [/\bjumat bersih dan kebugaran pagi\b/gi, 'Friday Cleanliness and Morning Fitness'],
  [/\bjumat bersih\b/gi, 'Friday Cleanliness program'],
  [/\bsenam pagi\b/gi, 'morning exercise'],
  [/\bkegiatan ekstrakurikuler dan pramuka\b/gi, 'extracurricular and scouting activities'],
  [/\bekstrakurikuler\b/gi, 'extracurricular activities'],
  [/\bpramuka\b/gi, 'scouting'],
  [/\brapat koordinasi\b/gi, 'a coordination meeting'],
  [/\brapat guru\b/gi, 'the teachers meeting'],
  [/\bwaktu pengerjaan ujian sesi pertama\b/gi, 'the first examination session'],
  [/\bwaktu pengerjaan ujian sesi kedua\b/gi, 'the second examination session'],
  [/\bujian sesi pertama\b/gi, 'the first examination session'],
  [/\bujian sesi kedua\b/gi, 'the second examination session'],
  [/\bseluruh sesi ujian hari ini\b/gi, 'all examination sessions for today'],
  [/\bpenilaian sumatif\b/gi, 'the summative assessment'],
  [/\bpenilaian tengah semester\b/gi, 'the midterm assessment'],
  [/\bpenilaian akhir semester\b/gi, 'the final semester assessment'],
  [/\bseluruh rangkaian kegiatan belajar mengajar hari ini\b/gi, 'all learning activities for today'],
  [/\bkegiatan belajar mengajar hari ini\b/gi, "today's learning activities"],
  [/\bkegiatan pembelajaran hari senin\b/gi, 'Monday learning activities'],
  [/\bkegiatan pembelajaran hari jumat\b/gi, 'Friday learning activities'],
  [/\bkegiatan pembelajaran hari ini\b/gi, "today's learning activities"],
  [/\bpulang sekolah\b/gi, 'school dismissal'],
  [/\bbel tanda masuk telah berbunyi\b/gi, 'the entrance bell has rung'],
  [/\bbel pulang telah berbunyi\b/gi, 'the dismissal bell has rung'],
  [/\bbel istirahat telah berbunyi\b/gi, 'the break bell has rung'],
  [/\bcuaca hujan\b/gi, 'rainy weather'],
  [/\bkondisi cuaca hujan\b/gi, 'rainy weather conditions'],
  [/\bhujan deras\b/gi, 'heavy rain'],
  [/\bkeadaan darurat\b/gi, 'emergency situation'],
  [/\bevakuasi segera\b/gi, 'immediate evacuation'],
  [/\bjalur evakuasi\b/gi, 'the evacuation route'],
  [/\btitik kumpul yang aman\b/gi, 'the safe assembly point'],
  [/\btitik kumpul\b/gi, 'the assembly point'],

  // School Locations
  [/\bruang tata usaha\b/gi, 'the administration office'],
  [/\bruang tu\b/gi, 'the administration office'],
  [/\btata usaha\b/gi, 'the administration office'],
  [/\bruang bk\b/gi, 'the counseling room'],
  [/\bruang rapat guru\b/gi, 'the faculty meeting room'],
  [/\bruang guru\b/gi, 'the teachers room'],
  [/\bruang kepala sekolah\b/gi, 'the principal office'],
  [/\bruang ujian\b/gi, 'the examination room'],
  [/\bluar ruang ujian\b/gi, 'outside the examination room'],
  [/\bruang kelas masing-masing\b/gi, 'their respective classrooms'],
  [/\bruang kelas\b/gi, 'the classroom'],
  [/\bruang uks\b/gi, 'the school health clinic'],
  [/\buks\b/gi, 'the school health clinic'],
  [/\blaboratorium komputer\b/gi, 'the computer laboratory'],
  [/\blaboratorium ipa\b/gi, 'the science laboratory'],
  [/\blaboratorium bahasa\b/gi, 'the language laboratory'],
  [/\blaboratorium\b/gi, 'the laboratory'],
  [/\baula serbaguna sekolah\b/gi, 'the multipurpose school hall'],
  [/\baula serbaguna\b/gi, 'the multipurpose hall'],
  [/\baula sekolah\b/gi, 'the school hall'],
  [/\blapangan upacara\b/gi, 'the ceremony field'],
  [/\blapangan utama\b/gi, 'the main field'],
  [/\bhalaman sekolah\b/gi, 'the school courtyard'],
  [/\bperpustakaan\b/gi, 'the library'],
  [/\bmushola sekolah\b/gi, 'the school prayer room'],
  [/\bmushola\b/gi, 'the prayer room'],
  [/\blobi utama sekolah\b/gi, 'the main school lobby'],
  [/\blobi utama\b/gi, 'the main lobby'],
  [/\bkoridor sekolah\b/gi, 'the school corridors'],
  [/\barea kegiatan masing-masing\b/gi, 'their respective activity areas'],
  [/\blokasi kegiatan masing-masing\b/gi, 'their respective activity areas'],
  [/\barea parkir\b/gi, 'the parking area'],
  [/\btempat parkir\b/gi, 'the parking area'],
  [/\bgerbang sekolah\b/gi, 'the school gate'],
  [/\bkantin sekolah\b/gi, 'the school canteen'],
  [/\bkantin\b/gi, 'the canteen'],

  // Remaining Numbers, Transitions & Status
  [/\b(\d+)\s+menit\s+lagi\s+memasuki\b/gi, '$1 minutes remaining until'],
  [/\b(\d+)\s+menit\s+lagi\s+sebelum\b/gi, '$1 minutes before'],
  [/\b(\d+)\s+menit\s+lagi\b/gi, '$1 minutes remaining'],
  [/\bmenit\s+lagi\s+memasuki\b/gi, 'minutes remaining until'],
  [/\bpelajaran\s+berikutnya\b/gi, 'the next period'],
  [/\bsesi\s+berikutnya\b/gi, 'the next session'],
  [/\bjam\s+berikutnya\b/gi, 'the next period'],
  [/\btersisa lima belas menit lagi\b/gi, 'has fifteen minutes remaining'],
  [/\btersisa sepuluh menit lagi\b/gi, 'has ten minutes remaining'],
  [/\btersisa lima menit lagi\b/gi, 'has five minutes remaining'],
  [/\btersisa (\d+) menit lagi\b/gi, 'has $1 minutes remaining'],
  [/\bakan segera dimulai\b/gi, 'is about to begin'],
  [/\bsegera dimulai\b/gi, 'is about to begin'],
  [/\bdimulai sekarang\b/gi, 'begins now'],
  [/\btelah berakhir\b/gi, 'has ended'],
  [/\btelah selesai\b/gi, 'has ended'],
  [/\btelah usai\b/gi, 'has concluded'],
  [/\bsaatnya masuk\b/gi, 'it is time to enter'],
  [/\bsekarang juga\b/gi, 'right now'],
  [/\bpada pukul\b/gi, 'at'],
  [/\bpukul (\d{1,2})[.:](\d{2})\b/gi, 'at $1:$2'],
  [/\btepat waktu\b/gi, 'on time'],
  [/\bdengan tertib dan rapi\b/gi, 'in an orderly manner'],
  [/\bdengan tertib\b/gi, 'orderly'],
  [/\bdengan tenang\b/gi, 'calmly'],
  [/\bdengan jujur\b/gi, 'honestly'],
  [/\bdengan penuh semangat\b/gi, 'with full enthusiasm'],
  [/\bminggu ini\b/gi, 'this week'],
  [/\bhari ini\b/gi, 'today'],
  [/\bbesok pagi\b/gi, 'tomorrow morning'],
  [/\bbesok\b/gi, 'tomorrow'],
  [/\bpagi ini\b/gi, 'this morning'],
  [/\bsiang ini\b/gi, 'this afternoon'],
  [/\bhari senin\b/gi, 'on Monday'],
  [/\bhari selasa\b/gi, 'on Tuesday'],
  [/\bhari rabu\b/gi, 'on Wednesday'],
  [/\bhari kamis\b/gi, 'on Thursday'],
  [/\bhari jumat\b/gi, 'on Friday'],
  [/\bhari sabtu\b/gi, 'on Saturday'],
];

const WORD_MAP: Record<string, string> = {
  saatnya: 'it is now time for',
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
  staf: 'staff',
  kelas: 'class',
  sekolah: 'school',
  ruang: 'room',
  ruangan: 'room',
  aula: 'hall',
  lapangan: 'field',
  halaman: 'courtyard',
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
  dimulai: 'begins',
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
  kebugaran: 'fitness',
  karakter: 'character',
  pembinaan: 'development',
  bulan: 'month',
  ramadhan: 'Ramadhan',
  selamat: 'have a safe',
};

function cleanSentenceGrammar(sentence: string): string {
  let out = sentence
    // Expand ordinal placeholders generated by phrase rules
    .replace(/(\d+)-period-ordinal/gi, (_, num: string) =>
      formatOrdinalPeriod(num, true)
    )
    // Remove duplicated prepositions / connectors
    .replace(/\bto to\b/gi, 'to')
    .replace(/\bfor for\b/gi, 'for')
    .replace(/\bat at\b/gi, 'at')
    .replace(/\bplease please\b/gi, 'please')
    .replace(/\bthe the\b/gi, 'the')
    .replace(/\ba a\b/gi, 'a')
    .replace(/\bit is now time for it is now time for\b/gi, 'it is now time for')
    .replace(/\bat inside\b/gi, 'inside')
    .replace(/\bto proceed immediately to\b/gi, 'proceed immediately to')
    .replace(/\bare kindly requested to to\b/gi, 'are kindly requested to')
    .replace(/\bare expected to to\b/gi, 'are expected to')
    .replace(/\bare kindly invited to to\b/gi, 'are kindly invited to')
    .replace(/\bto all students are\b/gi, 'all students are')
    .replace(/\bto all teachers are\b/gi, 'all teachers are')
    .replace(/\bto all exam participants are\b/gi, 'all exam participants are')
    .replace(/\bto all ceremony participants are\b/gi, 'all ceremony participants are')
    .replace(/\bto all school members are\b/gi, 'all school members are')
    .replace(/\bto Muslim students are\b/gi, 'Muslim students are')
    .replace(/\b(are expected to|are kindly requested to)\s+(all students|all teachers|all participants|all exam participants)\b/gi, '$2 $1')
    .replace(/\bit is now time for the (\w+) period will is about to begin\b/gi, 'the $1 period is about to begin')
    .replace(/\bit is now time for the (\w+) period is about to begin\b/gi, 'the $1 period is about to begin')
    .replace(/\bthe (\w+) period will is about to begin\b/gi, 'the $1 period is about to begin')
    .replace(/\bthe (\w+) period begins now\b/gi, 'the $1 period is now starting')
    .replace(/\b(all [^,.!?]+|today's learning activities)\s+has ended\b/gi, '$1 have ended')
    .replace(/\b(all [^,.!?]+|today's learning activities)\s+has concluded\b/gi, '$1 have concluded')
    .replace(/\bfor the (Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)\b/gi, 'for $1')
    .replace(/\bspecial announcement to all teachers\b/gi, 'special announcement for all teachers')
    .replace(/\s+([,.!?])/g, '$1')
    .replace(/,\s*,+/g, ',')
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

    // 2. Translate remaining isolated Indonesian words cleanly (skipping ordinal markers)
    working = working.replace(/\b([a-zA-Z0-9-]+)\b/g, (token) => {
      if (/^\d+-period-ordinal$/i.test(token)) {
        return token;
      }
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
