import test from 'node:test';
import assert from 'node:assert/strict';
import type { SchoolAccount } from '../types/bell';
import {
  MAX_CHAT_MESSAGE_LENGTH,
  buildMasterNotificationDigest,
  buildSupportThreadMeta,
  buildSupportThreads,
  clearThreadSupportMessages,
  computeThreadSummaryAfterDelete,
  createSupportChatMessage,
  filterOutDeletedSupportMessages,
  filterReadableMessageIdsForRole,
  getUnreadCountForMaster,
  getUnreadCountForSchool,
  markThreadMessagesRead,
  mergeSupportMessages,
  removeSupportMessagesByIds,
  resolveOwnSupportSchoolId,
  sanitizeSupportMessage,
  threadSummaryToFallbackMessage,
} from './supportChatLogic';

function makeAccount(overrides: Partial<SchoolAccount> = {}): SchoolAccount {
  return {
    id: 'school_1',
    username: 'sman1nusantara',
    schoolName: 'SMA Negeri 1 Nusantara',
    npsn: '12345678',
    email: 'admin@sman1.sch.id',
    phone: '081234567890',
    passwordHash: 'pbkdf2_v1$100000$00112233$44556677',
    status: 'approved',
    role: 'school_admin',
    createdAt: '2026-12-01T01:00:00.000Z',
    updatedAt: '2026-12-01T01:00:00.000Z',
    ...overrides,
  };
}

test('createSupportChatMessage validates text, clamps length, and sets role read receipts', () => {
  const empty = createSupportChatMessage({
    id: 'm1',
    schoolId: 'school_1',
    schoolName: 'SMAN 1',
    schoolUsername: 'sman1',
    senderRole: 'school_admin',
    senderName: 'Admin SMAN 1',
    text: '   ',
  });
  assert.equal(empty, null);

  const longText = 'A'.repeat(MAX_CHAT_MESSAGE_LENGTH + 250);
  const schoolMsg = createSupportChatMessage({
    id: 'msg-01',
    schoolId: 'school_1',
    schoolName: 'SMA Negeri 1',
    schoolUsername: 'sman1',
    senderRole: 'school_admin',
    senderName: 'Admin SMAN 1',
    category: 'pro',
    text: longText,
    createdAt: '2026-12-05T02:00:00.000Z',
  });

  assert.ok(schoolMsg);
  assert.equal(schoolMsg.text.length, MAX_CHAT_MESSAGE_LENGTH);
  assert.equal(schoolMsg.readBySchool, true);
  assert.equal(schoolMsg.readByMaster, false);
  assert.equal(schoolMsg.category, 'pro');

  const masterMsg = createSupportChatMessage({
    id: 'msg-02',
    schoolId: 'school_1',
    schoolName: 'SMA Negeri 1',
    schoolUsername: 'sman1',
    senderRole: 'master_admin',
    senderName: 'Master Admin',
    text: 'Siap, sedang kami cek.',
    createdAt: '2026-12-05T02:01:00.000Z',
  });

  assert.ok(masterMsg);
  assert.equal(masterMsg.readByMaster, true);
  assert.equal(masterMsg.readBySchool, false);
});

test('mergeSupportMessages deduplicates idempotently and OR-merges read receipts chronologically', () => {
  const m1Local = sanitizeSupportMessage({
    id: 'm1',
    schoolId: 'school_1',
    schoolName: 'SMAN 1',
    schoolUsername: 'sman1',
    senderRole: 'school_admin',
    senderName: 'SMAN 1',
    category: 'kendala',
    text: 'Halo Master Admin',
    createdAt: '2026-12-05T02:00:00.000Z',
    readByMaster: true,
    readBySchool: true,
  })!;

  const m1RemoteStale = sanitizeSupportMessage({
    id: 'm1',
    schoolId: 'school_1',
    schoolName: 'SMAN 1',
    schoolUsername: 'sman1',
    senderRole: 'school_admin',
    senderName: 'SMAN 1',
    category: 'kendala',
    text: 'Halo Master Admin',
    createdAt: '2026-12-05T02:00:00.000Z',
    readByMaster: false,
    readBySchool: true,
  })!;

  const m2Earlier = sanitizeSupportMessage({
    id: 'm0',
    schoolId: 'school_1',
    schoolName: 'SMAN 1',
    schoolUsername: 'sman1',
    senderRole: 'master_admin',
    senderName: 'Master Admin',
    category: 'umum',
    text: 'Pesan pembuka',
    createdAt: '2026-12-05T01:55:00.000Z',
    readByMaster: true,
    readBySchool: false,
  })!;

  const merged = mergeSupportMessages([m1Local], [m1RemoteStale, m2Earlier]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'm0');
  assert.equal(merged[1].id, 'm1');
  assert.equal(merged[1].readByMaster, true);
});

test('markThreadMessagesRead and unread counters behave accurately per role', () => {
  const m1 = createSupportChatMessage({
    id: 'm1',
    schoolId: 'school_1',
    schoolName: 'SMAN 1',
    schoolUsername: 'sman1',
    senderRole: 'school_admin',
    senderName: 'SMAN 1',
    text: 'Pesan sekolah 1',
    createdAt: '2026-12-05T02:00:00.000Z',
  })!;
  const m2 = createSupportChatMessage({
    id: 'm2',
    schoolId: 'school_2',
    schoolName: 'SMAN 2',
    schoolUsername: 'sman2',
    senderRole: 'school_admin',
    senderName: 'SMAN 2',
    text: 'Pesan sekolah 2',
    createdAt: '2026-12-05T02:01:00.000Z',
  })!;
  const m3 = createSupportChatMessage({
    id: 'm3',
    schoolId: 'school_1',
    schoolName: 'SMAN 1',
    schoolUsername: 'sman1',
    senderRole: 'master_admin',
    senderName: 'Master Admin',
    text: 'Balasan untuk SMAN 1',
    createdAt: '2026-12-05T02:02:00.000Z',
  })!;

  const list = [m1, m2, m3];
  assert.equal(getUnreadCountForMaster(list), 2);
  assert.equal(getUnreadCountForSchool(list, 'school_1'), 1);
  assert.equal(getUnreadCountForSchool(list, 'school_2'), 0);

  const masterRead = markThreadMessagesRead(list, 'school_1', 'master_admin');
  assert.deepEqual(masterRead.changedIds, ['m1']);
  assert.equal(getUnreadCountForMaster(masterRead.next), 1);

  const schoolRead = markThreadMessagesRead(
    masterRead.next,
    'school_1',
    'school_admin'
  );
  assert.deepEqual(schoolRead.changedIds, ['m3']);
  assert.equal(getUnreadCountForSchool(schoolRead.next, 'school_1'), 0);
});

test('buildSupportThreads prioritizes unread threads and active conversations', () => {
  const acc1 = makeAccount({ id: 'school_1', schoolName: 'SMAN 1' });
  const acc2 = makeAccount({
    id: 'school_2',
    username: 'sman2',
    schoolName: 'SMAN 2',
  });
  const acc3 = makeAccount({
    id: 'school_3',
    username: 'sman3',
    schoolName: 'SMAN 3',
  });

  const msgFromS2 = createSupportChatMessage({
    id: 'msg2',
    schoolId: 'school_2',
    schoolName: 'SMAN 2',
    schoolUsername: 'sman2',
    senderRole: 'school_admin',
    senderName: 'Admin SMAN 2',
    text: 'Belum dibaca Master',
    createdAt: '2026-12-05T02:05:00.000Z',
  })!;

  const msgFromS3Read = sanitizeSupportMessage({
    id: 'msg3',
    schoolId: 'school_3',
    schoolName: 'SMAN 3',
    schoolUsername: 'sman3',
    senderRole: 'school_admin',
    senderName: 'Admin SMAN 3',
    category: 'umum',
    text: 'Sudah dibaca Master',
    createdAt: '2026-12-05T02:10:00.000Z',
    readByMaster: true,
    readBySchool: true,
  })!;

  const threads = buildSupportThreads(
    [acc1, acc2, acc3],
    [msgFromS2, msgFromS3Read]
  );

  assert.equal(threads.length, 3);
  assert.equal(threads[0].schoolId, 'school_2'); // unread first
  assert.equal(threads[0].unreadForMaster, 1);
  assert.equal(threads[1].schoolId, 'school_3'); // active conversation before empty
  assert.equal(threads[2].schoolId, 'school_1'); // no messages yet
});

test('buildMasterNotificationDigest separates pending account confirmations and pending Pro verifications', () => {
  const nowMs = Date.parse('2026-12-05T03:00:00.000Z');
  const pendingAcc = makeAccount({
    id: 'pending_1',
    schoolName: 'SMA Harapan',
    status: 'pending',
    proStatus: 'none',
    createdAt: '2026-12-05T02:30:00.000Z',
  });
  const pendingPro = makeAccount({
    id: 'pro_1',
    schoolName: 'SMK Karya',
    status: 'approved',
    proStatus: 'pending',
    proRequestedAt: '2026-12-05T02:45:00.000Z',
  });
  const expiredPro = makeAccount({
    id: 'pro_exp',
    schoolName: 'SMP Lama',
    status: 'approved',
    proStatus: 'active',
    proExpiresAt: '2026-12-01T00:00:00.000Z',
  });

  const digest = buildMasterNotificationDigest(
    [pendingAcc, pendingPro, expiredPro],
    nowMs
  );

  assert.equal(digest.pendingRegistrations.length, 1);
  assert.equal(digest.pendingRegistrations[0].id, 'pending_1');
  assert.equal(digest.pendingProVerifications.length, 1);
  assert.equal(digest.pendingProVerifications[0].id, 'pro_1');
  assert.equal(digest.totalPendingCount, 2);
});

test('threadSummaryToFallbackMessage synthesizes valid unread preview and resolves canonical schoolId', () => {
  assert.equal(
    resolveOwnSupportSchoolId({ schoolId: 'sch.01/alpha', userId: 'u1', username: 'user1' }),
    'sch_01_alpha'
  );
  assert.equal(resolveOwnSupportSchoolId(null), '');

  const summary = threadSummaryToFallbackMessage({
    schoolId: 'sch_01',
    schoolName: 'SMK Merdeka',
    schoolUsername: 'smkmerdeka',
    lastMessageId: 'msg_99',
    lastMessageText: 'Mohon aktivasi akun sekolah kami',
    lastSenderRole: 'school_admin',
    lastCategory: 'akun',
    lastCreatedAt: '2026-12-06T08:00:00.000Z',
    unreadForMaster: 2,
    unreadForSchool: 0,
  });

  assert.ok(summary);
  assert.equal(summary.id, 'msg_99');
  assert.equal(summary.senderRole, 'school_admin');
  assert.equal(summary.readByMaster, false);
  assert.equal(summary.readBySchool, true);

  const meta = buildSupportThreadMeta(summary);
  assert.equal(meta.lastMessageId, 'msg_99');
  assert.equal(meta.lastSenderRole, 'school_admin');
  assert.equal(meta.lastCategory, 'akun');

  assert.equal(threadSummaryToFallbackMessage({ schoolId: 'sch_01' }), null);
});

test('filterReadableMessageIdsForRole only collects unread counterparty message IDs', () => {
  const fromSchoolUnread = createSupportChatMessage({
    id: 'm_s1',
    schoolId: 'sch_1',
    schoolName: 'SMAN 1',
    schoolUsername: 'sman1',
    senderRole: 'school_admin',
    senderName: 'SMAN 1',
    text: 'Butuh bantuan',
    createdAt: '2026-12-06T08:01:00.000Z',
  })!;
  const fromMasterUnread = createSupportChatMessage({
    id: 'm_m1',
    schoolId: 'sch_1',
    schoolName: 'SMAN 1',
    schoolUsername: 'sman1',
    senderRole: 'master_admin',
    senderName: 'Master Admin',
    text: 'Baik, kami bantu.',
    createdAt: '2026-12-06T08:02:00.000Z',
  })!;
  const otherSchoolMsg = createSupportChatMessage({
    id: 'm_s2',
    schoolId: 'sch_2',
    schoolName: 'SMAN 2',
    schoolUsername: 'sman2',
    senderRole: 'school_admin',
    senderName: 'SMAN 2',
    text: 'Halo',
    createdAt: '2026-12-06T08:03:00.000Z',
  })!;

  const list = [fromSchoolUnread, fromMasterUnread, otherSchoolMsg];
  assert.deepEqual(
    filterReadableMessageIdsForRole(list, 'sch_1', 'master_admin'),
    ['m_s1']
  );
  assert.deepEqual(
    filterReadableMessageIdsForRole(list, 'sch_1', 'school_admin'),
    ['m_m1']
  );
});

test('removeSupportMessagesByIds, clearThreadSupportMessages, filterOutDeletedSupportMessages, and computeThreadSummaryAfterDelete handle scoped deletions cleanly', () => {
  const s1a = createSupportChatMessage({
    id: 'msg_1',
    schoolId: 'sch_1',
    schoolName: 'SMAN 1',
    schoolUsername: 'sman1',
    senderRole: 'school_admin',
    senderName: 'Admin SMAN 1',
    category: 'akun',
    text: 'Pesan pertama',
    createdAt: '2026-12-06T08:00:00.000Z',
  })!;
  const s1b = createSupportChatMessage({
    id: 'msg_2',
    schoolId: 'sch_1',
    schoolName: 'SMAN 1',
    schoolUsername: 'sman1',
    senderRole: 'master_admin',
    senderName: 'Master Admin',
    category: 'umum',
    text: 'Balasan Master',
    createdAt: '2026-12-06T08:01:00.000Z',
  })!;
  const s1c = createSupportChatMessage({
    id: 'msg_3',
    schoolId: 'sch_1',
    schoolName: 'SMAN 1',
    schoolUsername: 'sman1',
    senderRole: 'school_admin',
    senderName: 'Admin SMAN 1',
    category: 'pro',
    text: 'Pesan terakhir',
    createdAt: '2026-12-06T08:02:00.000Z',
  })!;
  const s2a = createSupportChatMessage({
    id: 'msg_other',
    schoolId: 'sch_2',
    schoolName: 'SMAN 2',
    schoolUsername: 'sman2',
    senderRole: 'school_admin',
    senderName: 'Admin SMAN 2',
    category: 'umum',
    text: 'Sekolah lain',
    createdAt: '2026-12-06T08:03:00.000Z',
  })!;

  const all = [s1a, s1b, s1c, s2a];
  const delOne = removeSupportMessagesByIds(all, 'sch_1', ['msg_3', 'msg_other']);
  assert.deepEqual(delOne.deletedIds, ['msg_3']);
  assert.equal(delOne.remainingForSchool.length, 2);
  assert.equal(delOne.next.length, 3);
  assert.ok(delOne.next.some((m) => m.id === 'msg_other'));

  const summary = computeThreadSummaryAfterDelete(delOne.remainingForSchool);
  assert.ok(summary);
  assert.equal(summary.lastMessageId, 'msg_2');
  assert.equal(summary.lastSenderRole, 'master_admin');
  assert.equal(summary.unreadForMaster, 1);
  assert.equal(summary.unreadForSchool, 1);

  const cleared = clearThreadSupportMessages(delOne.next, 'sch_1');
  assert.deepEqual(cleared.deletedIds, ['msg_1', 'msg_2']);
  assert.equal(cleared.next.length, 1);
  assert.equal(cleared.next[0].id, 'msg_other');
  assert.equal(computeThreadSummaryAfterDelete([]), null);

  const filtered = filterOutDeletedSupportMessages(all, ['msg_2', 'msg_other']);
  assert.deepEqual(
    filtered.map((m) => m.id),
    ['msg_1', 'msg_3']
  );
});

