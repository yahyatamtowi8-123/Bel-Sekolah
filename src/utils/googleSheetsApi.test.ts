import test from 'node:test';
import assert from 'node:assert/strict';
import type { ProfileSchedulesMap, WeeklySchedule } from '../types/bell';
import {
  buildScheduleSheetRows,
  extractSpreadsheetIdFromUrl,
  parseScheduleRowsFromSheet,
} from './googleSheetsApi';

function createFixtureWeekly(label: string): WeeklySchedule {
  return {
    senin: [
      {
        id: 's1',
        time: '07:00',
        name: `${label} Masuk`,
        category: 'masuk',
        bellTone: 'standar',
        textId: 'Bel masuk berbunyi.',
        textEn: 'The morning bell rings.',
        enabled: true,
      },
    ],
    selasa: [],
    rabu: [],
    kamis: [],
    jumat: [],
    sabtu: [],
  };
}

test('extractSpreadsheetIdFromUrl parses full Google Sheets URLs and raw IDs', () => {
  assert.equal(
    extractSpreadsheetIdFromUrl(
      'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0'
    ),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(
    extractSpreadsheetIdFromUrl('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(extractSpreadsheetIdFromUrl('not-a-valid-sheet'), '');
});

test('buildScheduleSheetRows and parseScheduleRowsFromSheet round-trip schedule rows cleanly', () => {
  const fixture: ProfileSchedulesMap = {
    reguler: createFixtureWeekly('Reguler'),
    ujian: createFixtureWeekly('Ujian'),
    ramadhan: createFixtureWeekly('Ramadhan'),
  };
  const rows = buildScheduleSheetRows('SMA Uji Coba', fixture);
  assert.equal(rows.length, 4); // header + 3 profiles
  assert.equal(rows[0][0], 'Profil');
  assert.equal(rows[0][1], 'Hari');

  const restored = parseScheduleRowsFromSheet(rows);
  assert.ok(restored);
  assert.equal(restored?.reguler?.senin[0]?.time, '07:00');
  assert.equal(restored?.reguler?.senin[0]?.name, 'Reguler Masuk');
  assert.equal(restored?.ujian?.senin[0]?.name, 'Ujian Masuk');
  assert.equal(restored?.ramadhan?.senin[0]?.name, 'Ramadhan Masuk');
});

test('parseScheduleRowsFromSheet returns null on empty or header-only rows', () => {
  assert.equal(parseScheduleRowsFromSheet([]), null);
  assert.equal(
    parseScheduleRowsFromSheet([['Profil', 'Hari', 'Jam', 'Nama Sesi']]),
    null
  );
});
