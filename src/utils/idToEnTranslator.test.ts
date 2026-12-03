import test from 'node:test';
import assert from 'node:assert/strict';
import { translateIdToEn } from './idToEnTranslator';

test('translateIdToEn translates standard school attention and room directive', () => {
  const result = translateIdToEn(
    'Perhatian, kepada seluruh siswa harap segera menuju aula sekolah sekarang juga. Terima kasih.'
  );
  assert.match(result, /^Attention please,/i);
  assert.match(result, /all students/i);
  assert.match(result, /school hall/i);
  assert.match(result, /thank you\./i);
});

test('translateIdToEn translates exam and period updates dynamically', () => {
  const result = translateIdToEn(
    'Perhatian, jam pelajaran ke-3 akan segera dimulai pukul 08:30.'
  );
  assert.match(result, /period 3/i);
  assert.match(result, /is about to begin/i);
  assert.match(result, /at 08:30/i);
});

test('translateIdToEn returns empty string for blank input and updates incrementally', () => {
  assert.equal(translateIdToEn('   '), '');
  const first = translateIdToEn('Perhatian, rapat guru dimulai.');
  const edited = translateIdToEn('Perhatian, rapat guru dialihkan ke perpustakaan.');
  assert.notEqual(first, edited);
  assert.match(edited, /library/i);
});
