import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCheck,
  Crown,
  MessageSquare,
  RefreshCw,
  School,
  Search,
  Send,
  ShieldCheck,
} from 'lucide-react';
import type {
  AuthSession,
  SchoolAccount,
  SupportChatCategory,
  SupportChatMessage,
} from '../types/bell';
import {
  MAX_CHAT_MESSAGE_LENGTH,
  SUPPORT_CATEGORY_LABELS,
  buildSupportThreads,
  sanitizeSupportId,
} from '../utils/supportChatLogic';

interface SupportChatPanelProps {
  isMasterAdmin: boolean;
  session: AuthSession;
  schoolAccounts: SchoolAccount[];
  messages: SupportChatMessage[];
  selectedSchoolId: string;
  onSelectSchoolId: (schoolId: string) => void;
  onSendMessage: (input: {
    schoolId: string;
    schoolName: string;
    schoolUsername: string;
    category: SupportChatCategory;
    text: string;
  }) => Promise<void> | void;
  onMarkThreadRead: (schoolId: string) => void;
  isSyncing: boolean;
  onManualSync: () => Promise<void> | void;
  onGoToSchoolRegistry?: () => void;
  onGoToProVerification?: () => void;
}

const QUICK_PROMPTS: { category: SupportChatCategory; label: string; text: string }[] = [
  {
    category: 'akun',
    label: 'Konfirmasi Akun Sekolah',
    text: 'Halo Master Admin, mohon bantuan konfirmasi aktivasi akun sekolah kami agar dapat segera digunakan.',
  },
  {
    category: 'pro',
    label: 'Verifikasi Mode Pro',
    text: 'Halo Master Admin, kami sudah mengirim bukti pembayaran Mode Pro. Mohon dicek dan diaktifkan.',
  },
  {
    category: 'kendala',
    label: 'Konsultasi Teknis Bel',
    text: 'Halo Master Admin, kami ingin menanyakan kendala teknis terkait jadwal dan audio bel sekolah.',
  },
];

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--';
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatCompactTime(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) {
    return date.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
  });
}

export function SupportChatPanel({
  isMasterAdmin,
  session,
  schoolAccounts,
  messages,
  selectedSchoolId,
  onSelectSchoolId,
  onSendMessage,
  onMarkThreadRead,
  isSyncing,
  onManualSync,
  onGoToSchoolRegistry,
  onGoToProVerification,
}: SupportChatPanelProps) {
  const [draftText, setDraftText] = useState('');
  const [category, setCategory] = useState<SupportChatCategory>('umum');
  const [searchQuery, setSearchQuery] = useState('');
  const [unreadOnlyFilter, setUnreadOnlyFilter] = useState(false);
  const [sending, setSending] = useState(false);
  const [mobileShowChat, setMobileShowChat] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const threads = useMemo(
    () => buildSupportThreads(schoolAccounts, messages),
    [schoolAccounts, messages]
  );

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return threads.filter((t) => {
      if (unreadOnlyFilter && t.unreadForMaster === 0) return false;
      if (!q) return true;
      return (
        t.schoolName.toLowerCase().includes(q) ||
        t.schoolUsername.toLowerCase().includes(q) ||
        (t.npsn || '').toLowerCase().includes(q)
      );
    });
  }, [threads, searchQuery, unreadOnlyFilter]);

  const ownSchoolId = sanitizeSupportId(
    session.schoolId || session.userId || session.username
  );

  const activeThread = useMemo(() => {
    if (!isMasterAdmin) {
      return (
        threads.find((t) => t.schoolId === ownSchoolId) ?? {
          schoolId: ownSchoolId,
          schoolName: session.schoolName || 'Sekolah Anda',
          schoolUsername: session.username,
          messages: messages.filter((m) => m.schoolId === ownSchoolId),
          lastMessage: null,
          unreadForMaster: 0,
          unreadForSchool: 0,
          lastActivityAt: '',
        }
      );
    }
    if (selectedSchoolId) {
      const exact = threads.find((t) => t.schoolId === selectedSchoolId);
      if (exact) return exact;
    }
    return filteredThreads[0] ?? threads[0] ?? null;
  }, [
    isMasterAdmin,
    threads,
    filteredThreads,
    selectedSchoolId,
    ownSchoolId,
    session.schoolName,
    session.username,
    messages,
  ]);

  // Keep selectedSchoolId aligned for Master Admin
  useEffect(() => {
    if (isMasterAdmin && activeThread && selectedSchoolId !== activeThread.schoolId) {
      onSelectSchoolId(activeThread.schoolId);
    }
  }, [isMasterAdmin, activeThread, selectedSchoolId, onSelectSchoolId]);

  // Mark incoming unread messages as read automatically when actively viewing thread
  useEffect(() => {
    if (!activeThread) return;
    if (!isMasterAdmin && activeThread.unreadForSchool > 0) {
      onMarkThreadRead(activeThread.schoolId);
      return;
    }
    if (isMasterAdmin && activeThread.unreadForMaster > 0) {
      const isDesktop =
        typeof window !== 'undefined' ? window.innerWidth >= 768 : true;
      if (isDesktop || mobileShowChat) {
        onMarkThreadRead(activeThread.schoolId);
      }
    }
  }, [
    isMasterAdmin,
    activeThread,
    mobileShowChat,
    onMarkThreadRead,
  ]);

  // Scroll smoothly to latest message
  const activeMessageCount = activeThread?.messages.length ?? 0;
  useEffect(() => {
    if (activeMessageCount === 0) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeThread?.schoolId, activeMessageCount]);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeThread || sending) return;
    const trimmed = draftText.trim();
    if (!trimmed) return;

    setSending(true);
    try {
      await onSendMessage({
        schoolId: activeThread.schoolId,
        schoolName: activeThread.schoolName,
        schoolUsername: activeThread.schoolUsername,
        category,
        text: trimmed,
      });
      setDraftText('');
    } finally {
      setSending(false);
    }
  };

  const renderMessageList = () => {
    if (!activeThread) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
          <MessageSquare
            className="h-8 w-8 text-slate-300 dark:text-slate-600 mb-2"
            aria-hidden="true"
          />
          <div className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            Belum ada sekolah terpilih
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
            Pilih sekolah di panel kiri untuk melihat laporan pelanggan atau membalas pesan secara realtime.
          </p>
        </div>
      );
    }

    if (activeThread.messages.length === 0) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-8 text-center space-y-4">
          <div className="h-11 w-11 rounded-xl bg-blue-50 dark:bg-sky-950/60 border border-blue-200 dark:border-sky-800 flex items-center justify-center text-blue-700 dark:text-sky-300">
            <MessageSquare className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1 max-w-md">
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              {isMasterAdmin
                ? `Belum ada pesan dari ${activeThread.schoolName}`
                : 'Mulai Percakapan dengan Master Admin'}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isMasterAdmin
                ? 'Anda dapat mengirim sapaan atau pemberitahuan langsung ke Admin Sekolah ini.'
                : 'Pesan terkirim secara realtime. Pilih topik cepat di bawah atau ketik pertanyaan Anda.'}
            </p>
          </div>

          {!isMasterAdmin && (
            <div className="flex flex-wrap justify-center gap-2 max-w-xl">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt.label}
                  type="button"
                  onClick={() => {
                    setCategory(prompt.category);
                    setDraftText(prompt.text);
                  }}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:border-blue-400 dark:hover:border-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  {prompt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      );
    }

    return (
      <div
        data-testid="support-chat-messages"
        className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-slate-50/60 dark:bg-slate-950/35"
      >
        {activeThread.messages.map((msg) => {
          const isOwn = isMasterAdmin
            ? msg.senderRole === 'master_admin'
            : msg.senderRole === 'school_admin';
          const isReadByCounterparty = isMasterAdmin
            ? msg.readBySchool
            : msg.readByMaster;

          return (
            <div
              key={msg.id}
              data-testid={`chat-msg-${msg.id}`}
              className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] sm:max-w-[75%] rounded-xl px-3.5 py-2.5 shadow-xs ${
                  isOwn
                    ? 'bg-blue-700 dark:bg-sky-600 text-white rounded-br-xs'
                    : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-bl-xs'
                }`}
              >
                <div
                  className={`flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold mb-1 ${
                    isOwn
                      ? 'text-blue-100 dark:text-sky-100'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <span>
                    {msg.senderRole === 'master_admin'
                      ? 'Master Admin'
                      : msg.senderName}
                  </span>
                  <span>·</span>
                  <span>{SUPPORT_CATEGORY_LABELS[msg.category] || 'Umum'}</span>
                </div>

                <p className="text-xs sm:text-sm whitespace-pre-wrap break-words leading-relaxed">
                  {msg.text}
                </p>

                <div
                  className={`mt-1.5 flex items-center justify-end gap-1.5 text-[10px] font-mono tabular-nums ${
                    isOwn
                      ? 'text-blue-100/90 dark:text-sky-100/90'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  <span>{formatMessageTime(msg.createdAt)}</span>
                  {isOwn && (
                    <span className="inline-flex items-center gap-0.5">
                      <CheckCheck className="h-3 w-3" aria-hidden="true" />
                      {isReadByCounterparty ? 'Dibaca' : 'Terkirim'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>
    );
  };

  const renderComposer = () => (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="shrink-0 p-3 sm:p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <label
            htmlFor="support-category-select"
            className="text-[11px] font-semibold text-slate-500 dark:text-slate-400"
          >
            Topik:
          </label>
          <select
            id="support-category-select"
            data-testid="support-category-select"
            value={category}
            onChange={(e) => setCategory(e.target.value as SupportChatCategory)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {Object.entries(SUPPORT_CATEGORY_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
          {draftText.length}/{MAX_CHAT_MESSAGE_LENGTH}
        </span>
      </div>

      <div className="flex items-end gap-2">
        <textarea
          data-testid="support-chat-input"
          rows={2}
          maxLength={MAX_CHAT_MESSAGE_LENGTH}
          value={draftText}
          onChange={(e) => setDraftText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void handleSubmit();
            }
          }}
          placeholder={
            isMasterAdmin
              ? `Balas ${activeThread?.schoolName || 'Admin Sekolah'}...`
              : 'Tulis pesan atau konfirmasi ke Master Admin...'
          }
          className="flex-1 min-h-[54px] resize-none rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 dark:focus:ring-sky-500"
        />
        <button
          type="submit"
          data-testid="support-send-btn"
          disabled={sending || !draftText.trim() || !activeThread}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-700 dark:bg-sky-500 dark:text-slate-950 px-4 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-blue-800 dark:hover:bg-sky-400 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          <span>{isMasterAdmin ? 'Kirim Balasan' : 'Kirim Pesan'}</span>
        </button>
      </div>
    </form>
  );

  // SCHOOL ADMIN SINGLE-THREAD VIEW ("Hubungi Master Admin")
  if (!isMasterAdmin) {
    return (
      <section
        data-testid="school-support-chat-panel"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden flex flex-col h-[calc(100dvh-14.5rem)] md:h-[calc(100dvh-12rem)] min-h-[440px]"
      >
        <div className="shrink-0 px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-950/50">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-blue-700 dark:bg-sky-500 text-white dark:text-slate-950 flex items-center justify-center shrink-0">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                Hubungi Master Admin
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Chat langsung realtime · {session.schoolName || session.username}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="support-sync-btn"
            onClick={() => void onManualSync()}
            disabled={isSyncing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Segarkan Chat
          </button>
        </div>

        {renderMessageList()}
        {renderComposer()}
      </section>
    );
  }

  // MASTER ADMIN TWO-PANE INBOX ("Laporan Pelanggan")
  const totalUnreadForMaster = threads.reduce(
    (sum, t) => sum + t.unreadForMaster,
    0
  );

  return (
    <section
      data-testid="master-support-inbox-panel"
      className="grid grid-cols-1 md:grid-cols-[310px_1fr] lg:grid-cols-[350px_1fr] gap-4 h-[calc(100dvh-13.5rem)] min-h-[500px]"
    >
      {/* Left Thread List Pane */}
      <div
        className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex flex-col overflow-hidden ${
          mobileShowChat ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5 bg-slate-50/70 dark:bg-slate-950/50">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Laporan Pelanggan
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {threads.length} Sekolah · {totalUnreadForMaster} Belum Dibaca
              </p>
            </div>
            <button
              type="button"
              data-testid="support-sync-btn"
              onClick={() => void onManualSync()}
              disabled={isSyncing}
              aria-label="Segarkan Pesan Pelanggan"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>

          <div className="relative">
            <Search
              className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              data-testid="support-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama sekolah / username..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setUnreadOnlyFilter(false)}
              className={`flex-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                !unreadOnlyFilter
                  ? 'bg-blue-700 dark:bg-sky-500 text-white dark:text-slate-950'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              Semua ({threads.length})
            </button>
            <button
              type="button"
              onClick={() => setUnreadOnlyFilter(true)}
              className={`flex-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                unreadOnlyFilter
                  ? 'bg-amber-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              Belum Dibaca ({threads.filter((t) => t.unreadForMaster > 0).length})
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {filteredThreads.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Tidak ada percakapan sekolah yang cocok dengan filter.
            </div>
          ) : (
            filteredThreads.map((thread) => {
              const selected = activeThread?.schoolId === thread.schoolId;
              return (
                <button
                  key={thread.schoolId}
                  type="button"
                  data-testid={`support-thread-${thread.schoolId}`}
                  onClick={() => {
                    onSelectSchoolId(thread.schoolId);
                    setMobileShowChat(true);
                  }}
                  className={`w-full text-left px-3.5 py-3 transition-colors cursor-pointer flex items-start justify-between gap-2.5 ${
                    selected
                      ? 'bg-blue-50/90 dark:bg-sky-950/40 border-l-2 border-l-blue-700 dark:border-l-sky-400'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {thread.schoolName}
                      </span>
                      {thread.proStatus === 'active' && (
                        <Crown
                          className="h-3 w-3 shrink-0 text-amber-500"
                          aria-label="Mode Pro Aktif"
                        />
                      )}
                    </div>

                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      @{thread.schoolUsername}
                      {thread.proStatus === 'pending' && ' · Menunggu Verifikasi Pro'}
                      {thread.schoolStatus === 'pending' && ' · Akun Pending'}
                    </div>

                    <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate pt-0.5">
                      {thread.lastMessage
                        ? `${thread.lastMessage.senderRole === 'master_admin' ? 'Anda: ' : ''}${thread.lastMessage.text}`
                        : 'Belum ada riwayat pesan'}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className="text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                      {formatCompactTime(thread.lastActivityAt)}
                    </span>
                    {thread.unreadForMaster > 0 && (
                      <span
                        data-testid={`thread-unread-${thread.schoolId}`}
                        className="inline-flex items-center justify-center min-w-[20px] px-1.5 py-0.5 rounded-md bg-amber-600 text-white font-mono tabular-nums text-[10px] font-bold"
                      >
                        {thread.unreadForMaster}
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Active Conversation Pane */}
      <div
        className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex flex-col overflow-hidden ${
          mobileShowChat ? 'flex' : 'hidden md:flex'
        }`}
      >
        {activeThread && (
          <div className="shrink-0 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileShowChat(false)}
                aria-label="Kembali ke Daftar Sekolah"
                className="md:hidden rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-1.5 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0">
                <School className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                  {activeThread.schoolName}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  @{activeThread.schoolUsername}
                  {activeThread.npsn ? ` · NPSN ${activeThread.npsn}` : ''}
                  {activeThread.phone ? ` · ${activeThread.phone}` : ''}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {activeThread.schoolStatus === 'pending' && onGoToSchoolRegistry && (
                <button
                  type="button"
                  onClick={onGoToSchoolRegistry}
                  className="rounded-lg border border-blue-300 dark:border-sky-800 bg-blue-50 dark:bg-sky-950/50 px-2.5 py-1 text-[11px] font-semibold text-blue-800 dark:text-sky-300 hover:bg-blue-100 cursor-pointer"
                >
                  Konfirmasi Akun
                </button>
              )}
              {activeThread.proStatus === 'pending' && onGoToProVerification && (
                <button
                  type="button"
                  onClick={onGoToProVerification}
                  className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 cursor-pointer"
                >
                  Verifikasi Mode Pro
                </button>
              )}
            </div>
          </div>
        )}

        {renderMessageList()}
        {renderComposer()}
      </div>
    </section>
  );
}
