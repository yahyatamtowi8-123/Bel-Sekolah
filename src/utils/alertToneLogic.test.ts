import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ALERT_SOUND_PREFERENCES,
  detectNewIncomingMessageAlert,
  detectNewNotificationAlert,
  normalizeAlertSoundPreferences,
  resolvePlayableAlertPreset,
} from './alertToneLogic';
import type { SchoolAccount, SupportChatMessage } from '../types/bell';

function makeMessage(overrides: Partial<SupportChatMessage>): SupportChatMessage {
  return {
    id: 'msg-1',
    schoolId: 'school-1',
    schoolName: 'SMA Negeri 1',
    schoolUsername: 'sman1',
    senderRole: 'school_admin',
    senderName: 'Admin SMA 1',
    category: 'umum',
    text: 'Halo',
    createdAt: '2026-12-10T01:00:00.000Z',
    readByMaster: false,
    readBySchool: true,
    ...overrides,
  };
}

function makeAccount(overrides: Partial<SchoolAccount>): SchoolAccount {
  return {
    id: 'school-1',
    username: 'sman1',
    schoolName: 'SMA Negeri 1',
    npsn: '12345678',
    email: 'admin@sman1.sch.id',
    phone: '08123456789',
    passwordHash: 'hash',
    status: 'approved',
    role: 'school_admin',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

test('normalizeAlertSoundPreferences returns safe defaults and falls back when custom audio missing', () => {
  const defaults = normalizeAlertSoundPreferences(undefined);
  assert.deepEqual(defaults, DEFAULT_ALERT_SOUND_PREFERENCES);

  const invalidCustom = normalizeAlertSoundPreferences({
    notification: {
      enabled: false,
      preset: 'custom',
      volume: 4.5,
      customDataUrl: null,
      customName: 'missing.mp3',
    },
    incomingMessage: {
      enabled: true,
      preset: 'custom',
      volume: 0.65,
      customDataUrl: 'data:audio/wav;base64,UklGRg==',
      customName: 'ding.wav',
    },
  });

  assert.equal(invalidCustom.notification.enabled, false);
  assert.equal(invalidCustom.notification.preset, 'notif_chime');
  assert.equal(invalidCustom.notification.volume, 1);
  assert.equal(invalidCustom.notification.customName, null);

  assert.equal(invalidCustom.incomingMessage.preset, 'custom');
  assert.equal(invalidCustom.incomingMessage.volume, 0.65);
  assert.equal(invalidCustom.incomingMessage.customName, 'ding.wav');
});

test('resolvePlayableAlertPreset exposes custom audio when selected and falls back cleanly', () => {
  const custom = resolvePlayableAlertPreset(
    {
      enabled: true,
      preset: 'custom',
      volume: 0.9,
      customDataUrl: 'data:audio/mp3;base64,AAAA',
      customName: 'chat.mp3',
    },
    'incoming_message'
  );
  assert.equal(custom.customDataUrl, 'data:audio/mp3;base64,AAAA');
  assert.equal(custom.volume, 0.9);

  const builtIn = resolvePlayableAlertPreset(
    {
      enabled: true,
      preset: 'notif_sparkle',
      volume: 0.7,
      customDataUrl: 'data:audio/mp3;base64,AAAA',
      customName: 'old.mp3',
    },
    'notification'
  );
  assert.equal(builtIn.preset, 'notif_sparkle');
  assert.equal(builtIn.customDataUrl, null);
});

test('detectNewIncomingMessageAlert ignores initial hydration and triggers only on new opposite-role unread messages', () => {
  const initialMsg = makeMessage({ id: 'm1', senderRole: 'school_admin', readByMaster: false });
  const boot = detectNewIncomingMessageAlert({
    messages: [initialMsg],
    knownIds: null,
    currentRole: 'master_admin',
  });
  assert.equal(boot.newestIncoming, null);
  assert.ok(boot.nextKnownIds.has('m1'));

  // Own message sent by master should not alert master
  const masterReply = makeMessage({
    id: 'm2',
    senderRole: 'master_admin',
    readByMaster: true,
    readBySchool: false,
    createdAt: '2026-12-10T01:05:00.000Z',
  });
  const afterMasterReply = detectNewIncomingMessageAlert({
    messages: [initialMsg, masterReply],
    knownIds: boot.nextKnownIds,
    currentRole: 'master_admin',
  });
  assert.equal(afterMasterReply.newestIncoming, null);

  // New incoming message from school alerts master
  const incomingForMaster = makeMessage({
    id: 'm3',
    senderRole: 'school_admin',
    readByMaster: false,
    createdAt: '2026-12-10T01:06:00.000Z',
  });
  const afterIncoming = detectNewIncomingMessageAlert({
    messages: [initialMsg, masterReply, incomingForMaster],
    knownIds: afterMasterReply.nextKnownIds,
    currentRole: 'master_admin',
  });
  assert.equal(afterIncoming.newestIncoming?.id, 'm3');

  // For school_admin, only messages for ownSchoolId from master_admin trigger
  const schoolBoot = detectNewIncomingMessageAlert({
    messages: [initialMsg],
    knownIds: null,
    currentRole: 'school_admin',
    ownSchoolId: 'school-1',
  });
  assert.equal(schoolBoot.newestIncoming, null);

  const otherSchoolMsg = makeMessage({
    id: 'm4',
    schoolId: 'school-99',
    senderRole: 'master_admin',
    readBySchool: false,
  });
  const ownSchoolMsg = makeMessage({
    id: 'm5',
    schoolId: 'school-1',
    senderRole: 'master_admin',
    readBySchool: false,
    createdAt: '2026-12-10T01:07:00.000Z',
  });
  const schoolPoll = detectNewIncomingMessageAlert({
    messages: [initialMsg, otherSchoolMsg, ownSchoolMsg],
    knownIds: schoolBoot.nextKnownIds,
    currentRole: 'school_admin',
    ownSchoolId: 'school-1',
  });
  assert.equal(schoolPoll.newestIncoming?.id, 'm5');
});

test('detectNewNotificationAlert detects new pending accounts & Pro requests for Master Admin and status changes for School Admin', () => {
  const existingPending = makeAccount({ id: 's1', status: 'pending' });
  const approvedSchool = makeAccount({ id: 's2', status: 'approved', proStatus: 'none' });

  const masterBoot = detectNewNotificationAlert({
    accounts: [existingPending, approvedSchool],
    previousSnapshot: null,
    currentRole: 'master_admin',
    nowMs: Date.parse('2026-12-10T02:00:00.000Z'),
  });
  assert.equal(masterBoot.shouldPlay, false);

  const newReg = makeAccount({ id: 's3', status: 'pending' });
  const afterNewReg = detectNewNotificationAlert({
    accounts: [existingPending, approvedSchool, newReg],
    previousSnapshot: masterBoot.nextSnapshot,
    currentRole: 'master_admin',
    nowMs: Date.parse('2026-12-10T02:01:00.000Z'),
  });
  assert.equal(afterNewReg.shouldPlay, true);
  assert.equal(afterNewReg.reason, 'new_registration');

  const proRequested = makeAccount({
    id: 's2',
    status: 'approved',
    proStatus: 'pending',
  });
  const afterProReq = detectNewNotificationAlert({
    accounts: [existingPending, proRequested, newReg],
    previousSnapshot: afterNewReg.nextSnapshot,
    currentRole: 'master_admin',
    nowMs: Date.parse('2026-12-10T02:02:00.000Z'),
  });
  assert.equal(afterProReq.shouldPlay, true);
  assert.equal(afterProReq.reason, 'new_pro_request');

  // School Admin: approval & Pro activation triggers notification tone
  const schoolBoot = detectNewNotificationAlert({
    accounts: [makeAccount({ id: 's2', status: 'approved', proStatus: 'pending' })],
    previousSnapshot: null,
    currentRole: 'school_admin',
    ownSchoolId: 's2',
    nowMs: Date.parse('2026-12-10T02:00:00.000Z'),
  });
  assert.equal(schoolBoot.shouldPlay, false);

  const schoolProActivated = detectNewNotificationAlert({
    accounts: [
      makeAccount({
        id: 's2',
        status: 'approved',
        proStatus: 'active',
        proExpiresAt: '2027-01-10T02:00:00.000Z',
      }),
    ],
    previousSnapshot: schoolBoot.nextSnapshot,
    currentRole: 'school_admin',
    ownSchoolId: 's2',
    nowMs: Date.parse('2026-12-10T02:05:00.000Z'),
  });
  assert.equal(schoolProActivated.shouldPlay, true);
  assert.equal(schoolProActivated.reason, 'account_update');
});
