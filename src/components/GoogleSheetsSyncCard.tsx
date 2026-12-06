import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderPlus,
  LogOut,
  RefreshCw,
  Upload,
} from 'lucide-react';
import type { ProfileSchedulesMap } from '../types/bell';
import {
  clearCachedGoogleAccessToken,
  connectGoogleSheetsOAuth,
  getCachedGoogleAccessToken,
  subscribeGoogleAccessTokenStatus,
} from '../utils/firebaseSync';
import {
  GoogleSheetsAuthError,
  buildScheduleSheetRows,
  createSpreadsheet,
  extractSpreadsheetIdFromUrl,
  fetchSpreadsheetMetadata,
  listUserSpreadsheets,
  parseScheduleRowsFromSheet,
  readSheetRange,
  writeRowsToSheet,
  type GoogleSheetFile,
  type GoogleSpreadsheetMeta,
} from '../utils/googleSheetsApi';

interface GoogleSheetsSyncCardProps {
  schoolName: string;
  profileSchedules: ProfileSchedulesMap;
  initialSpreadsheetUrl?: string;
  onSpreadsheetSelected?: (url: string) => void;
  onApplyImportedSchedules: (
    imported: Partial<ProfileSchedulesMap>,
    sourceLabel: string
  ) => void;
}

export function GoogleSheetsSyncCard({
  schoolName,
  profileSchedules,
  initialSpreadsheetUrl = '',
  onSpreadsheetSelected,
  onApplyImportedSchedules,
}: GoogleSheetsSyncCardProps) {
  const [hasToken, setHasToken] = useState<boolean>(() =>
    Boolean(getCachedGoogleAccessToken())
  );
  const [connecting, setConnecting] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [loadingMeta, setLoadingMeta] = useState(false);
  const [readingSheet, setReadingSheet] = useState(false);
  const [writingSheet, setWritingSheet] = useState(false);
  const [creatingSheet, setCreatingSheet] = useState(false);

  const [spreadsheets, setSpreadsheets] = useState<GoogleSheetFile[]>([]);
  const [manualUrlOrId, setManualUrlOrId] = useState<string>(
    initialSpreadsheetUrl
  );
  const [newSpreadsheetTitle, setNewSpreadsheetTitle] = useState<string>(
    () => `Jadwal Bel Sekolah - ${schoolName || 'Nusantara'}`
  );
  const [selectedMeta, setSelectedMeta] =
    useState<GoogleSpreadsheetMeta | null>(null);
  const [selectedTabTitle, setSelectedTabTitle] = useState<string>('');
  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState(false);
  const [pendingRowsToWrite, setPendingRowsToWrite] = useState<string[][]>([]);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setHasToken(Boolean(getCachedGoogleAccessToken()));
    return subscribeGoogleAccessTokenStatus((available) => {
      setHasToken(available);
      if (!available) {
        setSpreadsheets([]);
        setSelectedMeta(null);
        setSelectedTabTitle('');
      }
    });
  }, []);

  useEffect(() => {
    if (initialSpreadsheetUrl && !manualUrlOrId) {
      setManualUrlOrId(initialSpreadsheetUrl);
    }
  }, [initialSpreadsheetUrl, manualUrlOrId]);

  const handleAuthError = (err: unknown): boolean => {
    if (err instanceof GoogleSheetsAuthError) {
      clearCachedGoogleAccessToken();
      setHasToken(false);
      setErrorMsg(err.message);
      return true;
    }
    return false;
  };

  const loadFilesWithToken = async (token: string) => {
    setLoadingFiles(true);
    setErrorMsg(null);
    try {
      const files = await listUserSpreadsheets(token);
      setSpreadsheets(files);
      const initialId = extractSpreadsheetIdFromUrl(
        manualUrlOrId || initialSpreadsheetUrl
      );
      if (initialId) {
        await loadSpreadsheetMetaWithToken(token, initialId);
      }
    } catch (err) {
      if (!handleAuthError(err)) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Gagal memuat daftar Google Spreadsheet.'
        );
      }
    } finally {
      setLoadingFiles(false);
    }
  };

  const loadSpreadsheetMetaWithToken = async (
    token: string,
    spreadsheetId: string
  ) => {
    if (!spreadsheetId) {
      setErrorMsg('Masukkan tautan atau ID Google Spreadsheet yang valid.');
      return;
    }
    setLoadingMeta(true);
    setErrorMsg(null);
    try {
      const meta = await fetchSpreadsheetMetadata(token, spreadsheetId);
      setSelectedMeta(meta);
      const firstTab = meta.sheets[0]?.title ?? '';
      setSelectedTabTitle(firstTab);
      if (meta.spreadsheetUrl) {
        setManualUrlOrId(meta.spreadsheetUrl);
        onSpreadsheetSelected?.(meta.spreadsheetUrl);
      }
    } catch (err) {
      if (!handleAuthError(err)) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Gagal membaca metadata tab Google Spreadsheet.'
        );
      }
    } finally {
      setLoadingMeta(false);
    }
  };

  const handleConnectGoogle = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setConnecting(true);
    try {
      const { accessToken } = await connectGoogleSheetsOAuth();
      setHasToken(true);
      setSuccessMsg('Akun Google Sheets berhasil terhubung untuk sesi ini.');
      await loadFilesWithToken(accessToken);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menghubungkan akun Google Sheets.'
      );
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = () => {
    clearCachedGoogleAccessToken();
    setHasToken(false);
    setSpreadsheets([]);
    setSelectedMeta(null);
    setSelectedTabTitle('');
    setSuccessMsg(null);
    setErrorMsg(null);
  };

  const handleCreateSpreadsheet = async () => {
    const token = getCachedGoogleAccessToken();
    if (!token) {
      setErrorMsg('Hubungkan Google Sheets terlebih dahulu.');
      return;
    }
    setCreatingSheet(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const meta = await createSpreadsheet(token, newSpreadsheetTitle);
      setSelectedMeta(meta);
      setSelectedTabTitle(meta.sheets[0]?.title ?? '');
      if (meta.spreadsheetUrl) {
        setManualUrlOrId(meta.spreadsheetUrl);
        onSpreadsheetSelected?.(meta.spreadsheetUrl);
      }
      setSuccessMsg(`Spreadsheet baru "${meta.title}" berhasil dibuat.`);
      await loadFilesWithToken(token);
    } catch (err) {
      if (!handleAuthError(err)) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Gagal membuat Google Spreadsheet baru.'
        );
      }
    } finally {
      setCreatingSheet(false);
    }
  };

  const handleImportFromTab = async () => {
    const token = getCachedGoogleAccessToken();
    if (!token || !selectedMeta || !selectedTabTitle) return;
    setReadingSheet(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const rows = await readSheetRange(
        token,
        selectedMeta.spreadsheetId,
        selectedTabTitle
      );
      const parsed = parseScheduleRowsFromSheet(rows);
      if (!parsed) {
        setErrorMsg(
          `Tab "${selectedTabTitle}" tidak memiliki baris jadwal bel yang valid (kolom: Profil, Hari, Jam, Nama Sesi).`
        );
        return;
      }
      onApplyImportedSchedules(
        parsed,
        `${selectedMeta.title} (${selectedTabTitle})`
      );
      setSuccessMsg(
        `Jadwal berhasil dimuat dari tab "${selectedTabTitle}" pada "${selectedMeta.title}".`
      );
    } catch (err) {
      if (!handleAuthError(err)) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Gagal membaca data dari Google Sheets.'
        );
      }
    } finally {
      setReadingSheet(false);
    }
  };

  const handlePrepareExportModal = () => {
    if (!selectedMeta || !selectedTabTitle) return;
    const rows = buildScheduleSheetRows(schoolName, profileSchedules);
    setPendingRowsToWrite(rows);
    setConfirmOverwriteOpen(true);
  };

  const handleConfirmExportToSheet = async () => {
    const token = getCachedGoogleAccessToken();
    if (!token || !selectedMeta || !selectedTabTitle) {
      setConfirmOverwriteOpen(false);
      return;
    }
    setWritingSheet(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const result = await writeRowsToSheet(
        token,
        selectedMeta.spreadsheetId,
        selectedTabTitle,
        pendingRowsToWrite
      );
      setConfirmOverwriteOpen(false);
      setSuccessMsg(
        `${result.updatedRows} baris jadwal berhasil dikirim ke "${selectedMeta.title}" → tab "${selectedTabTitle}".`
      );
    } catch (err) {
      setConfirmOverwriteOpen(false);
      if (!handleAuthError(err)) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Gagal menulis jadwal ke Google Sheets.'
        );
      }
    } finally {
      setWritingSheet(false);
    }
  };

  return (
    <section
      aria-label="Integrasi Google Sheets Langsung (OAuth API)"
      data-testid="google-sheets-oauth-card"
      className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3.5">
        <div className="flex items-start gap-2.5">
          <FileSpreadsheet
            className="h-5 w-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Integrasi Google Sheets API (Baca &amp; Kirim Jadwal)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Pilih spreadsheet dan tab secara dinamis dari Google Drive Anda untuk ekspor/impor jadwal bel secara aman dengan konfirmasi eksplisit.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!hasToken ? (
            <button
              type="button"
              data-testid="connect-google-sheets-btn"
              disabled={connecting}
              onClick={() => void handleConnectGoogle()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-60"
            >
              <svg
                className="h-4 w-4 shrink-0"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              {connecting
                ? 'Menghubungkan...'
                : 'Hubungkan Google Sheets'}
            </button>
          ) : (
            <>
              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Google Sheets Aktif (Sesi Memori)
              </span>
              <button
                type="button"
                data-testid="disconnect-google-sheets-btn"
                onClick={handleDisconnect}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Putuskan Token Sheets
              </button>
            </>
          )}
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200 flex items-start gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      )}

      {!hasToken ? (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
          <p className="font-semibold text-slate-800 dark:text-slate-100">
            Token akses Google Sheets hanya disimpan aman di memori aktif tab ini.
          </p>
          <p>
            Klik tombol <strong>Hubungkan Google Sheets</strong> untuk memilih atau membuat Google Spreadsheet langsung dari akun Google Drive Anda, memuat daftar tab sheet yang tersedia, dan mengirim atau mengimpor jadwal pelajaran.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Drive picker + Manual URL + Create New */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="gsheets-drive-picker"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Pilih dari Google Drive Anda
                </label>
                <button
                  type="button"
                  disabled={loadingFiles}
                  onClick={() => {
                    const token = getCachedGoogleAccessToken();
                    if (token) void loadFilesWithToken(token);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 dark:text-sky-400 hover:underline cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${loadingFiles ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  Muat Daftar File
                </button>
              </div>
              <select
                id="gsheets-drive-picker"
                data-testid="gsheets-drive-picker"
                value={selectedMeta?.spreadsheetId ?? ''}
                onChange={(e) => {
                  const id = e.target.value;
                  const token = getCachedGoogleAccessToken();
                  if (id && token) {
                    void loadSpreadsheetMetaWithToken(token, id);
                  }
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              >
                <option value="">
                  {loadingFiles
                    ? 'Memuat spreadsheet dari Drive...'
                    : spreadsheets.length > 0
                    ? '-- Pilih Google Spreadsheet --'
                    : '-- Klik Muat Daftar File atau tempel URL di kanan --'}
                </option>
                {spreadsheets.map((file) => (
                  <option key={file.id} value={file.id}>
                    {file.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="gsheets-url-input"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Atau Tempel URL / ID Google Spreadsheet
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="gsheets-url-input"
                  data-testid="gsheets-url-input"
                  type="text"
                  value={manualUrlOrId}
                  onChange={(e) => setManualUrlOrId(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={loadingMeta}
                  onClick={() => {
                    const token = getCachedGoogleAccessToken();
                    const id = extractSpreadsheetIdFromUrl(manualUrlOrId);
                    if (token) void loadSpreadsheetMetaWithToken(token, id);
                  }}
                  className="rounded-lg bg-slate-900 dark:bg-sky-500 dark:text-slate-950 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-sky-400 whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  {loadingMeta ? 'Membuka...' : 'Buka Tab'}
                </button>
              </div>
            </div>
          </div>

          {/* Create New Spreadsheet Row */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 flex flex-col sm:flex-row sm:items-center gap-2.5">
            <input
              type="text"
              value={newSpreadsheetTitle}
              onChange={(e) => setNewSpreadsheetTitle(e.target.value)}
              placeholder="Judul Spreadsheet Baru..."
              aria-label="Judul Spreadsheet Baru"
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
            />
            <button
              type="button"
              data-testid="create-google-sheet-btn"
              disabled={creatingSheet}
              onClick={() => void handleCreateSpreadsheet()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
              {creatingSheet ? 'Membuat...' : 'Buat Spreadsheet Baru'}
            </button>
          </div>

          {/* Selected Spreadsheet Tab Selector + Actions */}
          {selectedMeta && (
            <div
              data-testid="gsheets-active-meta"
              className="rounded-lg border border-blue-200 dark:border-sky-900/60 bg-blue-50/50 dark:bg-sky-950/20 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    {selectedMeta.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {selectedMeta.sheets.length} tab terdeteksi dari metadata Sheets API
                  </div>
                </div>
                {selectedMeta.spreadsheetUrl && (
                  <a
                    href={selectedMeta.spreadsheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-sky-400 hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    Buka di Google Sheets
                  </a>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="flex-1">
                  <label
                    htmlFor="gsheets-tab-select"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Pilih Tab / Worksheet Target
                  </label>
                  <select
                    id="gsheets-tab-select"
                    data-testid="gsheets-tab-select"
                    value={selectedTabTitle}
                    onChange={(e) => setSelectedTabTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                  >
                    {selectedMeta.sheets.map((tab) => (
                      <option key={tab.sheetId} value={tab.title}>
                        {tab.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    data-testid="gsheets-import-btn"
                    disabled={!selectedTabTitle || readingSheet || writingSheet}
                    onClick={() => void handleImportFromTab()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    {readingSheet ? 'Membaca...' : 'Muat Jadwal dari Tab'}
                  </button>

                  <button
                    type="button"
                    data-testid="gsheets-export-btn"
                    disabled={!selectedTabTitle || writingSheet || readingSheet}
                    onClick={handlePrepareExportModal}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    Kirim Jadwal ke Tab
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Explicit Custom Confirmation Modal Before Modifying Any Google Sheet */}
      {confirmOverwriteOpen && selectedMeta && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-gsheets-export-title"
          data-testid="gsheets-confirm-export-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-5 space-y-4">
            <div className="space-y-1.5">
              <h4
                id="confirm-gsheets-export-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                Konfirmasi Pembaruan Google Sheets
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Aplikasi akan menghapus isi rentang <strong>A1:I600</strong> pada tab{' '}
                <strong className="text-slate-900 dark:text-white">
                  &ldquo;{selectedTabTitle}&rdquo;
                </strong>{' '}
                di spreadsheet{' '}
                <strong className="text-slate-900 dark:text-white">
                  &ldquo;{selectedMeta.title}&rdquo;
                </strong>{' '}
                dan menuliskan{' '}
                <strong>{pendingRowsToWrite.length} baris</strong> jadwal bel terbaru (Profil Reguler, Ujian &amp; Ramadhan).
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                data-testid="gsheets-cancel-export-btn"
                disabled={writingSheet}
                onClick={() => setConfirmOverwriteOpen(false)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-60"
              >
                Batal
              </button>
              <button
                type="button"
                data-testid="gsheets-confirm-export-btn"
                disabled={writingSheet}
                onClick={() => void handleConfirmExportToSheet()}
                className="rounded-lg bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
              >
                {writingSheet ? 'Mengirim ke Sheets...' : 'Ya, Perbarui Sheet'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
