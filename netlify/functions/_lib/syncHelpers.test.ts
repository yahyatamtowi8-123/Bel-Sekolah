import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  issueSchoolSessionToken,
  verifySchoolSessionToken,
} from './auth';
import {
  mapActivityRow,
  mapGlobalSettingsRow,
  mapSchoolAccountRow,
  mapSupportMessageRow,
  mapWorkspaceRow,
  normalizeSchoolDupName,
  normalizeUsernameForDb,
  parseSinceParam,
  sanitizeDbId,
  verifyPbkdf2PasswordNode,
} from './syncHelpers';

test('parseSinceParam handles ISO strings, epoch ms, epoch sec, and invalid inputs cleanly', () => {
  assert.equal(parseSinceParam(undefined), null);
  assert.equal(parseSinceParam(''), null);
  assert.equal(parseSinceParam('not-a-date'), null);

  const iso = '2026-12-06T04:30:00.000Z';
  const parsedIso = parseSinceParam(iso);
  assert.ok(parsedIso instanceof Date);
  assert.equal(parsedIso?.toISOString(), iso);

  const epochMs = Date.parse(iso);
  const parsedMs = parseSinceParam(String(epochMs));
  assert.equal(parsedMs?.toISOString(), iso);

  const epochSec = Math.floor(epochMs / 1000);
  const parsedSec = parseSinceParam(String(epochSec));
  assert.equal(parsedSec?.toISOString(), iso);
});

test('normalizeSchoolDupName, normalizeUsernameForDb, and sanitizeDbId enforce strict sanitization', () => {
  assert.equal(
    normalizeSchoolDupName('  SMA Negeri 1 — Nusantara! '),
    'sma negeri 1 nusantara'
  );
  assert.equal(
    normalizeUsernameForDb('SMA Negeri 1 Nusantara!'),
    'smanegeri1nusantara'
  );
  assert.equal(sanitizeDbId('sch-01/../../admin'), 'sch-01_______admin');
});

test('verifyPbkdf2PasswordNode validates browser-compatible pbkdf2_v1 hashes', async () => {
  const password = 'SecretSchoolPass!2026';
  const saltHex = crypto.randomBytes(16).toString('hex');
  const saltBuf = Buffer.from(saltHex, 'hex');
  const derived = crypto
    .pbkdf2Sync(password, saltBuf, 100000, 32, 'sha256')
    .toString('hex');
  const stored = `pbkdf2_v1$100000$${saltHex}$${derived}`;

  assert.equal(await verifyPbkdf2PasswordNode(password, stored), true);
  assert.equal(await verifyPbkdf2PasswordNode('WrongPass', stored), false);
  assert.equal(await verifyPbkdf2PasswordNode(password, 'bad-format'), false);
});

test('issueSchoolSessionToken & verifySchoolSessionToken issue and validate HMAC tokens', () => {
  const token = issueSchoolSessionToken({
    schoolId: 'sch-abc123',
    username: 'sman1nusantara',
  });
  const claims = verifySchoolSessionToken(token);
  assert.ok(claims);
  assert.equal(claims?.schoolId, 'sch-abc123');
  assert.equal(claims?.username, 'sman1nusantara');
  assert.equal(claims?.role, 'school_admin');

  // Tampered signature rejected
  const [payloadPart, sigPart] = token.split('.');
  const flipped = `${payloadPart}.${sigPart.slice(0, -2)}zz`;
  assert.equal(verifySchoolSessionToken(flipped), null);
  assert.equal(verifySchoolSessionToken('invalid'), null);
});

test('SQL row mappers normalize columns and hide sensitive passwordHash unless requested', () => {
  const account = mapSchoolAccountRow({
    id: 'sch-1',
    username: 'smp1',
    school_name: 'SMP Negeri 1',
    npsn: '12345678',
    email: 'smp1@sch.id',
    phone: '08123456789',
    password_hash: 'pbkdf2_v1$100000$abcd$efgh',
    status: 'approved',
    pro_status: 'active',
    pro_is_trial: true,
    pro_trial_status: 'claimed',
  });
  assert.equal(account.id, 'sch-1');
  assert.equal(account.schoolName, 'SMP Negeri 1');
  assert.equal(account.passwordHash, '');
  assert.equal(account.proStatus, 'active');
  assert.equal(account.proIsTrial, true);

  const global = mapGlobalSettingsRow({
    show_author_credit: false,
    master_logo_data_url: null,
    opening_sound_preset: 'big_ben_full',
    apps_script_url: 'https://script.google.com/macros/s/demo/exec',
    spreadsheet_url: 'https://docs.google.com/spreadsheets/d/123',
    developer_whatsapp_number: '08123456789',
  });
  assert.equal(global.showAuthorCredit, false);
  assert.equal(global.openingSoundPreset, 'big_ben_full');
  assert.equal(global.developerWhatsappNumber, '08123456789');

  const ws = mapWorkspaceRow({
    school_id: 'sch-1',
    school_name: 'SMP Negeri 1',
    active_profile: 'ujian',
    master_enabled: false,
  });
  assert.equal(ws.schoolId, 'sch-1');
  assert.equal(ws.activeProfile, 'ujian');
  assert.equal(ws.masterEnabled, false);

  const act = mapActivityRow({
    id: 'act-1',
    school_id: 'sch-1',
    school_name: 'SMP Negeri 1',
    username: 'smp1',
    action_type: 'login',
    description: 'Masuk ke sistem',
    time_label: '07:00:00',
  });
  assert.equal(act.actionType, 'login');

  const msg = mapSupportMessageRow({
    id: 'msg-1',
    school_id: 'sch-1',
    school_name: 'SMP Negeri 1',
    school_username: 'smp1',
    sender_role: 'school_admin',
    sender_name: 'Operator',
    category: 'kendala',
    text: 'Mohon bantuan jadwal',
    read_by_master: false,
    read_by_school: true,
  });
  assert.equal(msg.senderRole, 'school_admin');
  assert.equal(msg.readBySchool, true);
});
