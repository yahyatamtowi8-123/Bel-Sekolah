import test from 'node:test';
import assert from 'node:assert/strict';
import { translateIdToEn } from './idToEnTranslator';

test('translateIdToEn translates standard school attention and room directive accurately', () => {
  const result = translateIdToEn(
    'Perhatian, kepada seluruh siswa harap segera menuju aula sekolah sekarang juga. Terima kasih.'
  );
  assert.match(result, /^Attention please,/i);
  assert.match(result, /all students/i);
  assert.match(result, /school hall/i);
  assert.match(result, /thank you\./i);
  assert.doesNotMatch(result, /\bto to\b/i);
});

test('translateIdToEn uses natural ordinals for lesson periods', () => {
  const result = translateIdToEn(
    'Perhatian, jam pelajaran ke-3 akan segera dimulai pukul 08:30.'
  );
  assert.match(result, /the third period/i);
  assert.match(result, /is about to begin/i);
  assert.match(result, /at 08:30/i);
});

test('translateIdToEn accurately translates daily bell schedule entry and dismissal announcements', () => {
  const masuk = translateIdToEn(
    'Perhatian, saatnya jam pelajaran ke-1 akan segera dimulai. Kepada seluruh siswa diharapkan menyiapkan perlengkapan belajar dan berdoa sebelum pelajaran dimulai.'
  );
  assert.match(masuk, /the first period is about to begin/i);
  assert.match(masuk, /All students are expected to prepare your learning materials and pray before the lesson starts/i);

  const pulang = translateIdToEn(
    'Perhatian, seluruh rangkaian kegiatan belajar mengajar hari ini telah selesai. Berhati-hatilah di jalan saat pulang.'
  );
  assert.match(pulang, /all learning activities for today have ended/i);
  assert.match(pulang, /have a safe trip home/i);
});

test('translateIdToEn translates exam, ceremony, and prayer announcements without grammar artifacts', () => {
  const exam = translateIdToEn(
    'Perhatian, waktu pengerjaan ujian sesi pertama tersisa lima belas menit lagi. Serahkan lembar jawaban kepada pengawas ruang.'
  );
  assert.match(exam, /the first examination session has fifteen minutes remaining/i);
  assert.match(exam, /submit your answer sheets to the exam proctor/i);

  const prayer = translateIdToEn(
    'Perhatian, saatnya waktu istirahat kedua dan pelaksanaan ibadah shalat Dzuhur. Kepada siswa yang beragama Islam dipersilakan menuju mushola sekolah dengan tertib.'
  );
  assert.match(prayer, /the second break and midday prayer/i);
  assert.match(prayer, /Muslim students are kindly invited to proceed to the school prayer room orderly/i);
});

test('translateIdToEn returns empty string for blank input and updates incrementally', () => {
  assert.equal(translateIdToEn('   '), '');
  const first = translateIdToEn('Perhatian, rapat guru dimulai.');
  const edited = translateIdToEn('Perhatian, rapat guru dialihkan ke perpustakaan.');
  assert.notEqual(first, edited);
  assert.match(edited, /library/i);

  const preBell = translateIdToEn('Perhatian, 7 menit lagi memasuki pelajaran berikutnya.');
  assert.match(preBell, /7 minutes remaining until the next period/i);
});
