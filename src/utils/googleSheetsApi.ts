import type {
  DayKey,
  ProfileSchedulesMap,
  ScheduleItem,
  ScheduleProfileId,
  SessionBellTone,
  SessionCategory,
} from '../types/bell';
import { ORDERED_DAYS, sortScheduleItems } from './scheduleLogic';

export interface GoogleSheetFile {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface GoogleSheetTabInfo {
  sheetId: number;
  title: string;
  index: number;
  rowCount: number;
  columnCount: number;
}

export interface GoogleSpreadsheetMeta {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheets: GoogleSheetTabInfo[];
}

export class GoogleSheetsAuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = 'GoogleSheetsAuthError';
    this.status = status;
  }
}

function escapeSheetTitleForA1(sheetTitle: string): string {
  return `'${sheetTitle.replace(/'/g, "''")}'`;
}

async function googleFetchJson<T>(
  url: string,
  accessToken: string,
  init?: RequestInit
): Promise<T> {
  if (!accessToken) {
    throw new GoogleSheetsAuthError(
      'Token akses Google Workspace belum tersedia. Silakan hubungkan akun Google Anda.',
      401
    );
  }
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (res.status === 401 || res.status === 403) {
    throw new GoogleSheetsAuthError(
      'Sesi akses Google Sheets berakhir atau izin ditolak. Klik tombol hubungkan ulang Google Sheets.',
      res.status
    );
  }

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errJson = (await res.json()) as {
        error?: { message?: string };
      };
      if (errJson?.error?.message) {
        detail = errJson.error.message;
      }
    } catch {
      // keep HTTP code
    }
    throw new Error(`Gagal mengakses Google Sheets API: ${detail}`);
  }

  return (await res.json()) as T;
}

export async function listUserSpreadsheets(
  accessToken: string
): Promise<GoogleSheetFile[]> {
  const q = encodeURIComponent(
    "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false"
  );
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,modifiedTime,webViewLink)&orderBy=modifiedTime desc&pageSize=30`;
  const data = await googleFetchJson<{ files?: GoogleSheetFile[] }>(
    url,
    accessToken
  );
  return Array.isArray(data.files) ? data.files : [];
}

export async function createSpreadsheet(
  accessToken: string,
  title: string
): Promise<GoogleSpreadsheetMeta> {
  const cleanTitle = title.trim() || 'Jadwal Bel Sekolah Otomatis';
  const payload = await googleFetchJson<{
    spreadsheetId?: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{
      properties?: {
        sheetId?: number;
        title?: string;
        index?: number;
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
    }>;
  }>('https://sheets.googleapis.com/v4/spreadsheets', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: cleanTitle },
      sheets: [{ properties: { title: 'Jadwal_Bel' } }],
    }),
  });

  return {
    spreadsheetId: payload.spreadsheetId ?? '',
    title: payload.properties?.title ?? cleanTitle,
    spreadsheetUrl:
      payload.spreadsheetUrl ??
      (payload.spreadsheetId
        ? `https://docs.google.com/spreadsheets/d/${payload.spreadsheetId}/edit`
        : ''),
    sheets: (payload.sheets ?? []).map((s, idx) => ({
      sheetId: s.properties?.sheetId ?? idx,
      title: s.properties?.title ?? `Tab ${idx + 1}`,
      index: s.properties?.index ?? idx,
      rowCount: s.properties?.gridProperties?.rowCount ?? 1000,
      columnCount: s.properties?.gridProperties?.columnCount ?? 26,
    })),
  };
}

export async function fetchSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<GoogleSpreadsheetMeta> {
  const safeId = encodeURIComponent(spreadsheetId.trim());
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${safeId}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties`;
  const payload = await googleFetchJson<{
    spreadsheetId?: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{
      properties?: {
        sheetId?: number;
        title?: string;
        index?: number;
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
    }>;
  }>(url, accessToken);

  return {
    spreadsheetId: payload.spreadsheetId ?? spreadsheetId,
    title: payload.properties?.title ?? 'Spreadsheet Tanpa Judul',
    spreadsheetUrl:
      payload.spreadsheetUrl ??
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    sheets: (payload.sheets ?? []).map((s, idx) => ({
      sheetId: s.properties?.sheetId ?? idx,
      title: s.properties?.title ?? `Tab ${idx + 1}`,
      index: s.properties?.index ?? idx,
      rowCount: s.properties?.gridProperties?.rowCount ?? 1000,
      columnCount: s.properties?.gridProperties?.columnCount ?? 26,
    })),
  };
}

export async function readSheetRange(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  rangeSuffix = 'A1:I400'
): Promise<string[][]> {
  const safeId = encodeURIComponent(spreadsheetId.trim());
  const a1Range = encodeURIComponent(
    `${escapeSheetTitleForA1(sheetTitle)}!${rangeSuffix}`
  );
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${safeId}/values/${a1Range}`;
  const payload = await googleFetchJson<{ values?: string[][] }>(
    url,
    accessToken
  );
  return Array.isArray(payload.values) ? payload.values : [];
}

export async function writeRowsToSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  rows: (string | number | boolean)[][]
): Promise<{ updatedRows: number; updatedRange: string }> {
  const safeId = encodeURIComponent(spreadsheetId.trim());
  const clearRange = encodeURIComponent(
    `${escapeSheetTitleForA1(sheetTitle)}!A1:I600`
  );
  await googleFetchJson(
    `https://sheets.googleapis.com/v4/spreadsheets/${safeId}/values/${clearRange}:clear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({}),
    }
  );

  const writeRange = encodeURIComponent(
    `${escapeSheetTitleForA1(sheetTitle)}!A1`
  );
  const result = await googleFetchJson<{
    updatedRows?: number;
    updatedRange?: string;
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${safeId}/values/${writeRange}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        range: `${escapeSheetTitleForA1(sheetTitle)}!A1`,
        majorDimension: 'ROWS',
        values: rows,
      }),
    }
  );

  return {
    updatedRows: result.updatedRows ?? rows.length,
    updatedRange: result.updatedRange ?? `${sheetTitle}!A1`,
  };
}

export function extractSpreadsheetIdFromUrl(urlOrId: string): string {
  const trimmed = urlOrId.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (match?.[1]) return match[1];
  if (/^[a-zA-Z0-9_-]{20,}$/.test(trimmed)) return trimmed;
  return '';
}

const VALID_PROFILES: Array<Exclude<ScheduleProfileId, 'libur'>> = [
  'reguler',
  'ujian',
  'ramadhan',
];
const VALID_DAYS = new Set<DayKey>(ORDERED_DAYS.map((d) => d.key));
const VALID_CATEGORIES = new Set<SessionCategory>([
  'masuk',
  'pergantian',
  'istirahat',
  'upacara',
  'pulang',
]);
const VALID_TONES = new Set<SessionBellTone>([
  'standar',
  'pergantian',
  'istirahat',
  'pulang',
]);

export function buildScheduleSheetRows(
  schoolName: string,
  profileSchedules: ProfileSchedulesMap
): string[][] {
  const rows: string[][] = [
    [
      'Profil',
      'Hari',
      'Jam',
      'Nama Sesi',
      'Kategori',
      'Nada Bel',
      'Teks Pengumuman ID',
      'Teks Pengumuman EN',
      'Aktif (TRUE/FALSE)',
    ],
  ];

  for (const profileId of VALID_PROFILES) {
    const weekly = profileSchedules[profileId];
    if (!weekly) continue;
    for (const { key } of ORDERED_DAYS) {
      const items = sortScheduleItems(weekly[key] ?? []);
      for (const item of items) {
        rows.push([
          profileId,
          key,
          item.time,
          item.name,
          item.category,
          item.bellTone,
          item.textId,
          item.textEn,
          item.enabled ? 'TRUE' : 'FALSE',
        ]);
      }
    }
  }

  if (rows.length === 1) {
    rows.push([
      'reguler',
      'senin',
      '07:00',
      `Bel Masuk ${schoolName}`,
      'masuk',
      'standar',
      'Selamat pagi. Pelajaran jam pertama segera dimulai.',
      'Good morning. The first period is about to begin.',
      'TRUE',
    ]);
  }

  return rows;
}

export function parseScheduleRowsFromSheet(
  rows: string[][]
): Partial<ProfileSchedulesMap> | null {
  if (!Array.isArray(rows) || rows.length < 2) return null;

  const parsed: Partial<ProfileSchedulesMap> = {};
  let importedCount = 0;

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (!Array.isArray(row) || row.length < 4) continue;
    const rawProfile = String(row[0] ?? '').trim().toLowerCase();
    const rawDayString = String(row[1] ?? '').trim().toLowerCase();
    const rawDay = rawDayString as DayKey;
    const rawTime = String(row[2] ?? '').trim();
    const rawName = String(row[3] ?? '').trim();

    if (
      i === 0 &&
      (rawProfile === 'profil' || rawProfile === 'profile' || rawDayString === 'hari')
    ) {
      continue;
    }

    if (
      rawProfile !== 'reguler' &&
      rawProfile !== 'ujian' &&
      rawProfile !== 'ramadhan'
    ) {
      continue;
    }
    if (!VALID_DAYS.has(rawDay)) continue;
    if (!/^\d{1,2}:\d{2}$/.test(rawTime) || !rawName) continue;

    const [hh, mm] = rawTime.split(':');
    const cleanTime = `${hh.padStart(2, '0')}:${mm.padStart(2, '0')}`;
    const rawCat = String(row[4] ?? 'masuk').trim().toLowerCase() as SessionCategory;
    const rawTone = String(row[5] ?? 'standar').trim().toLowerCase() as SessionBellTone;
    const textId = String(row[6] ?? '').trim() || rawName;
    const textEn = String(row[7] ?? '').trim() || rawName;
    const enabledRaw = String(row[8] ?? 'TRUE').trim().toLowerCase();
    const enabled = enabledRaw !== 'false' && enabledRaw !== '0' && enabledRaw !== 'no';

    const profileId = rawProfile as Exclude<ScheduleProfileId, 'libur'>;
    if (!parsed[profileId]) {
      parsed[profileId] = {
        senin: [],
        selasa: [],
        rabu: [],
        kamis: [],
        jumat: [],
        sabtu: [],
      };
    }

    const item: ScheduleItem = {
      id: `gs-${profileId}-${rawDay}-${i}-${cleanTime.replace(':', '')}`,
      time: cleanTime,
      name: rawName,
      category: VALID_CATEGORIES.has(rawCat) ? rawCat : 'masuk',
      bellTone: VALID_TONES.has(rawTone) ? rawTone : 'standar',
      textId,
      textEn,
      enabled,
    };

    parsed[profileId]![rawDay].push(item);
    importedCount += 1;
  }

  if (importedCount === 0) return null;

  for (const profileId of VALID_PROFILES) {
    const weekly = parsed[profileId];
    if (!weekly) continue;
    for (const { key } of ORDERED_DAYS) {
      weekly[key] = sortScheduleItems(weekly[key]);
    }
  }

  return parsed;
}
