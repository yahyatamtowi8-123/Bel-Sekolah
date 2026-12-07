import type {
  SchoolAccount,
  SupportChatCategory,
  SupportChatMessage,
  SupportChatThreadSummary,
  UserRole,
} from '../types/bell';
import { resolveAccountProStatus } from './proTierLogic';

export const MAX_CHAT_MESSAGE_LENGTH = 1500;
export const MAX_STORED_CHAT_MESSAGES = 400;

export const SUPPORT_CATEGORY_LABELS: Record<SupportChatCategory, string> = {
  umum: 'Pertanyaan Umum',
  kendala: 'Kendala Teknis',
  akun: 'Konfirmasi Akun',
  pro: 'Mode Pro & Pembayaran',
  masukan: 'Laporan & Masukan',
};

export interface MasterNotificationDigest {
  pendingRegistrations: SchoolAccount[];
  pendingProVerifications: SchoolAccount[];
  totalPendingCount: number;
}

export function normalizeSupportCategory(raw: unknown): SupportChatCategory {
  if (
    raw === 'kendala' ||
    raw === 'akun' ||
    raw === 'pro' ||
    raw === 'masukan'
  ) {
    return raw;
  }
  return 'umum';
}

export function sanitizeSupportId(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  return cleaned || `msg_${Date.now()}`;
}

export function sanitizeSupportMessage(
  raw: Partial<SupportChatMessage> | null | undefined
): SupportChatMessage | null {
  if (!raw || typeof raw !== 'object') return null;
  const text = typeof raw.text === 'string' ? raw.text.trim() : '';
  const schoolId = typeof raw.schoolId === 'string' ? raw.schoolId.trim() : '';
  if (!text || !schoolId) return null;

  const senderRole: UserRole =
    raw.senderRole === 'master_admin' ? 'master_admin' : 'school_admin';
  const createdMs = raw.createdAt ? Date.parse(raw.createdAt) : Number.NaN;
  const createdAt = Number.isNaN(createdMs)
    ? new Date().toISOString()
    : new Date(createdMs).toISOString();

  return {
    id: sanitizeSupportId(raw.id || `msg_${Date.now()}`),
    schoolId: sanitizeSupportId(schoolId),
    schoolName:
      typeof raw.schoolName === 'string' && raw.schoolName.trim()
        ? raw.schoolName.trim().slice(0, 140)
        : 'Sekolah',
    schoolUsername:
      typeof raw.schoolUsername === 'string' && raw.schoolUsername.trim()
        ? raw.schoolUsername.trim().slice(0, 60)
        : 'admin',
    senderRole,
    senderName:
      typeof raw.senderName === 'string' && raw.senderName.trim()
        ? raw.senderName.trim().slice(0, 140)
        : senderRole === 'master_admin'
        ? 'Master Admin'
        : 'Admin Sekolah',
    category: normalizeSupportCategory(raw.category),
    text: text.slice(0, MAX_CHAT_MESSAGE_LENGTH),
    createdAt,
    readByMaster:
      senderRole === 'master_admin' ? true : Boolean(raw.readByMaster),
    readBySchool:
      senderRole === 'school_admin' ? true : Boolean(raw.readBySchool),
  };
}

export function createSupportChatMessage(input: {
  id: string;
  schoolId: string;
  schoolName: string;
  schoolUsername: string;
  senderRole: UserRole;
  senderName: string;
  category?: SupportChatCategory;
  text: string;
  createdAt?: string;
}): SupportChatMessage | null {
  return sanitizeSupportMessage({
    id: input.id,
    schoolId: input.schoolId,
    schoolName: input.schoolName,
    schoolUsername: input.schoolUsername,
    senderRole: input.senderRole,
    senderName: input.senderName,
    category: input.category ?? 'umum',
    text: input.text,
    createdAt: input.createdAt ?? new Date().toISOString(),
    readByMaster: input.senderRole === 'master_admin',
    readBySchool: input.senderRole === 'school_admin',
  });
}

export function mergeSupportMessages(
  local: SupportChatMessage[],
  remote: SupportChatMessage[]
): SupportChatMessage[] {
  const byId = new Map<string, SupportChatMessage>();

  for (const raw of [...local, ...remote]) {
    const clean = sanitizeSupportMessage(raw);
    if (!clean) continue;
    const prev = byId.get(clean.id);
    if (!prev) {
      byId.set(clean.id, clean);
    } else {
      byId.set(clean.id, {
        ...prev,
        ...clean,
        readByMaster: prev.readByMaster || clean.readByMaster,
        readBySchool: prev.readBySchool || clean.readBySchool,
      });
    }
  }

  return Array.from(byId.values())
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(-MAX_STORED_CHAT_MESSAGES);
}

export function markThreadMessagesRead(
  messages: SupportChatMessage[],
  schoolId: string,
  readerRole: UserRole
): { next: SupportChatMessage[]; changedIds: string[] } {
  const targetId = sanitizeSupportId(schoolId);
  const changedIds: string[] = [];

  const next = messages.map((msg) => {
    if (msg.schoolId !== targetId) return msg;
    if (readerRole === 'master_admin' && msg.senderRole === 'school_admin' && !msg.readByMaster) {
      changedIds.push(msg.id);
      return { ...msg, readByMaster: true };
    }
    if (readerRole === 'school_admin' && msg.senderRole === 'master_admin' && !msg.readBySchool) {
      changedIds.push(msg.id);
      return { ...msg, readBySchool: true };
    }
    return msg;
  });

  return { next, changedIds };
}

export function getUnreadCountForMaster(messages: SupportChatMessage[]): number {
  let count = 0;
  for (const msg of messages) {
    if (msg.senderRole === 'school_admin' && !msg.readByMaster) {
      count += 1;
    }
  }
  return count;
}

export function getUnreadCountForSchool(
  messages: SupportChatMessage[],
  schoolId: string | undefined
): number {
  if (!schoolId) return 0;
  const targetId = sanitizeSupportId(schoolId);
  let count = 0;
  for (const msg of messages) {
    if (
      msg.schoolId === targetId &&
      msg.senderRole === 'master_admin' &&
      !msg.readBySchool
    ) {
      count += 1;
    }
  }
  return count;
}

export function buildSupportThreads(
  accounts: SchoolAccount[],
  messages: SupportChatMessage[],
  nowMs: number = Date.now()
): SupportChatThreadSummary[] {
  const accountById = new Map<string, SchoolAccount>();
  for (const acc of accounts) {
    accountById.set(sanitizeSupportId(acc.id), acc);
  }

  const msgsBySchool = new Map<string, SupportChatMessage[]>();
  for (const raw of messages) {
    const clean = sanitizeSupportMessage(raw);
    if (!clean) continue;
    const list = msgsBySchool.get(clean.schoolId) ?? [];
    list.push(clean);
    msgsBySchool.set(clean.schoolId, list);
  }

  const allSchoolIds = new Set<string>([
    ...accountById.keys(),
    ...msgsBySchool.keys(),
  ]);

  const threads: SupportChatThreadSummary[] = [];

  for (const sid of allSchoolIds) {
    const acc = accountById.get(sid);
    const list = (msgsBySchool.get(sid) ?? []).sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt)
    );
    const lastMessage = list.length > 0 ? list[list.length - 1] : null;

    let unreadForMaster = 0;
    let unreadForSchool = 0;
    for (const m of list) {
      if (m.senderRole === 'school_admin' && !m.readByMaster) {
        unreadForMaster += 1;
      }
      if (m.senderRole === 'master_admin' && !m.readBySchool) {
        unreadForSchool += 1;
      }
    }

    const schoolName =
      acc?.schoolName || lastMessage?.schoolName || 'Sekolah Terdaftar';
    const schoolUsername =
      acc?.username || lastMessage?.schoolUsername || 'admin';

    threads.push({
      schoolId: sid,
      schoolName,
      schoolUsername,
      schoolStatus: acc?.status,
      proStatus: acc ? resolveAccountProStatus(acc, nowMs) : undefined,
      npsn: acc?.npsn,
      email: acc?.email,
      phone: acc?.phone,
      messages: list,
      lastMessage,
      unreadForMaster,
      unreadForSchool,
      lastActivityAt:
        lastMessage?.createdAt || acc?.updatedAt || acc?.createdAt || '',
    });
  }

  return threads.sort((a, b) => {
    // Unread threads first
    if (a.unreadForMaster !== b.unreadForMaster) {
      return b.unreadForMaster - a.unreadForMaster;
    }
    // Threads with actual messages before empty threads
    const aHasMsg = a.messages.length > 0 ? 1 : 0;
    const bHasMsg = b.messages.length > 0 ? 1 : 0;
    if (aHasMsg !== bHasMsg) {
      return bHasMsg - aHasMsg;
    }
    // Most recent activity first
    return b.lastActivityAt.localeCompare(a.lastActivityAt);
  });
}

export function buildMasterNotificationDigest(
  accounts: SchoolAccount[],
  nowMs: number = Date.now()
): MasterNotificationDigest {
  const pendingRegistrations = accounts
    .filter((acc) => acc.status === 'pending')
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  const pendingProVerifications = accounts
    .filter((acc) => resolveAccountProStatus(acc, nowMs) === 'pending')
    .sort((a, b) =>
      (b.proRequestedAt || b.updatedAt || '').localeCompare(
        a.proRequestedAt || a.updatedAt || ''
      )
    );

  return {
    pendingRegistrations,
    pendingProVerifications,
    totalPendingCount:
      pendingRegistrations.length + pendingProVerifications.length,
  };
}

export interface SupportThreadSummaryDoc {
  schoolId: string;
  schoolName: string;
  schoolUsername: string;
  lastMessageId: string;
  lastMessageText: string;
  lastSenderRole: UserRole;
  lastCategory: SupportChatCategory;
  lastCreatedAt: string;
  unreadForMaster: number;
  unreadForSchool: number;
}

export function resolveOwnSupportSchoolId(
  session:
    | { schoolId?: string; userId?: string; username?: string }
    | null
    | undefined
): string {
  if (!session) return '';
  const raw = session.schoolId || session.userId || session.username || '';
  if (!raw.trim()) return '';
  return sanitizeSupportId(raw);
}

export function buildSupportThreadMeta(msg: SupportChatMessage): {
  schoolId: string;
  schoolName: string;
  schoolUsername: string;
  lastMessageId: string;
  lastMessageText: string;
  lastSenderRole: UserRole;
  lastCategory: SupportChatCategory;
  lastCreatedAt: string;
} {
  return {
    schoolId: sanitizeSupportId(msg.schoolId),
    schoolName: (msg.schoolName || 'Sekolah').trim().slice(0, 140) || 'Sekolah',
    schoolUsername:
      (msg.schoolUsername || 'admin').trim().slice(0, 60) || 'admin',
    lastMessageId: sanitizeSupportId(msg.id),
    lastMessageText: msg.text.trim().slice(0, MAX_CHAT_MESSAGE_LENGTH) || '-',
    lastSenderRole:
      msg.senderRole === 'master_admin' ? 'master_admin' : 'school_admin',
    lastCategory: normalizeSupportCategory(msg.category),
    lastCreatedAt: msg.createdAt.slice(0, 40),
  };
}

export function threadSummaryToFallbackMessage(
  raw: Partial<SupportThreadSummaryDoc> | null | undefined
): SupportChatMessage | null {
  if (!raw || typeof raw !== 'object') return null;
  const schoolId = typeof raw.schoolId === 'string' ? raw.schoolId.trim() : '';
  const lastMessageId =
    typeof raw.lastMessageId === 'string' ? raw.lastMessageId.trim() : '';
  const lastMessageText =
    typeof raw.lastMessageText === 'string' ? raw.lastMessageText.trim() : '';
  if (!schoolId || !lastMessageId || !lastMessageText) return null;

  const senderRole: UserRole =
    raw.lastSenderRole === 'master_admin' ? 'master_admin' : 'school_admin';
  const schoolName =
    typeof raw.schoolName === 'string' && raw.schoolName.trim()
      ? raw.schoolName.trim().slice(0, 140)
      : 'Sekolah Terdaftar';
  const unreadForMaster =
    typeof raw.unreadForMaster === 'number' && Number.isFinite(raw.unreadForMaster)
      ? Math.max(0, Math.round(raw.unreadForMaster))
      : 0;
  const unreadForSchool =
    typeof raw.unreadForSchool === 'number' && Number.isFinite(raw.unreadForSchool)
      ? Math.max(0, Math.round(raw.unreadForSchool))
      : 0;

  return sanitizeSupportMessage({
    id: lastMessageId,
    schoolId,
    schoolName,
    schoolUsername: raw.schoolUsername,
    senderRole,
    senderName: senderRole === 'master_admin' ? 'Master Admin' : schoolName,
    category: raw.lastCategory,
    text: lastMessageText,
    createdAt: raw.lastCreatedAt,
    readByMaster: senderRole === 'master_admin' ? true : unreadForMaster === 0,
    readBySchool: senderRole === 'school_admin' ? true : unreadForSchool === 0,
  });
}

export function filterReadableMessageIdsForRole(
  messages: SupportChatMessage[],
  schoolId: string,
  readerRole: UserRole,
  maxCount: number = 50
): string[] {
  const targetId = sanitizeSupportId(schoolId);
  const expectedSenderRole: UserRole =
    readerRole === 'master_admin' ? 'school_admin' : 'master_admin';
  const ids: string[] = [];
  for (const msg of messages) {
    if (msg.schoolId !== targetId) continue;
    if (msg.senderRole !== expectedSenderRole) continue;
    if (readerRole === 'master_admin' && !msg.readByMaster) {
      ids.push(msg.id);
    } else if (readerRole === 'school_admin' && !msg.readBySchool) {
      ids.push(msg.id);
    }
    if (ids.length >= maxCount) break;
  }
  return ids;
}

export function filterOutDeletedSupportMessages(
  messages: SupportChatMessage[],
  deletedIds: Iterable<string>
): SupportChatMessage[] {
  const blocked = new Set<string>();
  for (const id of deletedIds) {
    const safe = sanitizeSupportId(id);
    if (safe) blocked.add(safe);
  }
  if (blocked.size === 0) return messages;
  return messages.filter((m) => !blocked.has(sanitizeSupportId(m.id)));
}

export function removeSupportMessagesByIds(
  messages: SupportChatMessage[],
  schoolId: string,
  messageIds: string[]
): {
  next: SupportChatMessage[];
  remainingForSchool: SupportChatMessage[];
  deletedIds: string[];
} {
  const targetSchoolId = sanitizeSupportId(schoolId);
  const requestedSet = new Set(
    messageIds.map((id) => sanitizeSupportId(id)).filter((id) => Boolean(id))
  );
  if (!targetSchoolId || requestedSet.size === 0) {
    return {
      next: messages,
      remainingForSchool: messages.filter((m) => m.schoolId === targetSchoolId),
      deletedIds: [],
    };
  }

  const deletedIds: string[] = [];
  const next: SupportChatMessage[] = [];
  const remainingForSchool: SupportChatMessage[] = [];

  for (const msg of messages) {
    if (msg.schoolId === targetSchoolId && requestedSet.has(sanitizeSupportId(msg.id))) {
      deletedIds.push(msg.id);
      continue;
    }
    next.push(msg);
    if (msg.schoolId === targetSchoolId) {
      remainingForSchool.push(msg);
    }
  }

  remainingForSchool.sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return {
    next,
    remainingForSchool,
    deletedIds,
  };
}

export function clearThreadSupportMessages(
  messages: SupportChatMessage[],
  schoolId: string
): {
  next: SupportChatMessage[];
  deletedIds: string[];
} {
  const targetSchoolId = sanitizeSupportId(schoolId);
  if (!targetSchoolId) {
    return { next: messages, deletedIds: [] };
  }
  const deletedIds: string[] = [];
  const next: SupportChatMessage[] = [];
  for (const msg of messages) {
    if (msg.schoolId === targetSchoolId) {
      deletedIds.push(msg.id);
    } else {
      next.push(msg);
    }
  }
  return { next, deletedIds };
}

export function computeThreadSummaryAfterDelete(
  remainingForSchool: SupportChatMessage[]
): {
  lastMessageId: string;
  lastMessageText: string;
  lastSenderRole: UserRole;
  lastCategory: SupportChatCategory;
  lastCreatedAt: string;
  unreadForMaster: number;
  unreadForSchool: number;
} | null {
  if (remainingForSchool.length === 0) return null;
  const sorted = [...remainingForSchool].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt)
  );
  const last = sorted[sorted.length - 1];
  let unreadForMaster = 0;
  let unreadForSchool = 0;
  for (const msg of sorted) {
    if (msg.senderRole === 'school_admin' && !msg.readByMaster) {
      unreadForMaster += 1;
    }
    if (msg.senderRole === 'master_admin' && !msg.readBySchool) {
      unreadForSchool += 1;
    }
  }
  return {
    lastMessageId: sanitizeSupportId(last.id),
    lastMessageText: last.text.trim().slice(0, MAX_CHAT_MESSAGE_LENGTH) || '-',
    lastSenderRole:
      last.senderRole === 'master_admin' ? 'master_admin' : 'school_admin',
    lastCategory: normalizeSupportCategory(last.category),
    lastCreatedAt: last.createdAt.slice(0, 40),
    unreadForMaster,
    unreadForSchool,
  };
}

