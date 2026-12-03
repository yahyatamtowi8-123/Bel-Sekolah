import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateSchoolLoginEligibility,
  findMatchingSchoolAccount,
  generateUsernameFromSchoolName,
  hashPassword,
  isMasterAdminEmail,
  normalizeUsernameSlug,
  sha256Hex,
  validateRegistrationInput,
  verifyPassword,
} from './authLogic';
import type { SchoolAccount } from '../types/bell';

test('generateUsernameFromSchoolName generates clean slug and resolves collisions', () => {
  assert.equal(
    generateUsernameFromSchoolName('SMA Negeri 1 Nusantara'),
    'smanegeri1nusantara'
  );
  assert.equal(
    generateUsernameFromSchoolName('SMA Negeri 1 Nusantara', ['smanegeri1nusantara']),
    'smanegeri1nusantara2'
  );
  assert.equal(
    generateUsernameFromSchoolName('SMK Telkom', ['smktelkom', 'smktelkom2']),
    'smktelkom3'
  );
});

test('validateRegistrationInput validates NPSN, phone, email, and password confirmation', () => {
  const bad = validateRegistrationInput({
    schoolName: 'SD',
    npsn: '123',
    email: 'invalid',
    phone: '123',
    password: '123',
    confirmPassword: '456',
  });
  assert.ok(bad.schoolName);
  assert.ok(bad.npsn);
  assert.ok(bad.email);
  assert.ok(bad.phone);
  assert.ok(bad.password);
  assert.ok(bad.confirmPassword);

  const good = validateRegistrationInput({
    schoolName: 'SMP Negeri 2 Harapan',
    npsn: '20101234',
    email: 'admin@smpn2.sch.id',
    phone: '081234567890',
    password: 'rahasia123',
    confirmPassword: 'rahasia123',
  });
  assert.deepEqual(good, {});
});

test('hashPassword and verifyPassword securely validate credentials with PBKDF2', async () => {
  const hash = await hashPassword('SekolahHebat2026');
  assert.ok(hash.startsWith('pbkdf2_v1$'));
  assert.equal(await verifyPassword('SekolahHebat2026', hash), true);
  assert.equal(await verifyPassword('SalahPassword', hash), false);
});

test('evaluateSchoolLoginEligibility blocks pending and rejected accounts even with valid password', () => {
  const baseAccount: SchoolAccount = {
    id: 'sch-1',
    username: 'sman1demo',
    schoolName: 'SMA Negeri 1 Demo',
    npsn: '12345678',
    email: 'info@sman1demo.sch.id',
    phone: '081234567890',
    passwordHash: 'pbkdf2_v1$100000$aa$bb',
    status: 'pending',
    role: 'school_admin',
    createdAt: '2026-12-02T00:00:00.000Z',
    updatedAt: '2026-12-02T00:00:00.000Z',
  };

  assert.equal(evaluateSchoolLoginEligibility(baseAccount, true).reason, 'pending');
  assert.equal(
    evaluateSchoolLoginEligibility({ ...baseAccount, status: 'rejected' }, true).reason,
    'rejected'
  );
  assert.equal(
    evaluateSchoolLoginEligibility({ ...baseAccount, status: 'approved' }, false).reason,
    'wrong_password'
  );
  assert.equal(
    evaluateSchoolLoginEligibility({ ...baseAccount, status: 'approved' }, true).ok,
    true
  );
});

test('isMasterAdminEmail strictly recognizes registered master admin email', () => {
  assert.equal(isMasterAdminEmail('yahya.tamtowi@gmail.com'), true);
  assert.equal(isMasterAdminEmail('  YAHYA.TAMTOWI@GMAIL.COM '), true);
  assert.equal(isMasterAdminEmail('other@gmail.com'), false);
  assert.equal(isMasterAdminEmail(null), false);
});

test('findMatchingSchoolAccount matches username with spaces, case, email, and unique school name', () => {
  const accounts: SchoolAccount[] = [
    {
      id: 'sch-a',
      username: 'smanegeri1nusantara',
      schoolName: 'SMA Negeri 1 Nusantara',
      npsn: '11112222',
      email: 'operator@sman1nusantara.sch.id',
      phone: '0811111111',
      passwordHash: 'hashA',
      status: 'approved',
      role: 'school_admin',
      createdAt: '2026-12-02T00:00:00.000Z',
      updatedAt: '2026-12-02T00:00:00.000Z',
    },
    {
      id: 'sch-b',
      username: 'smkn2merdeka',
      schoolName: 'SMK Negeri 2 Merdeka',
      npsn: '33334444',
      email: 'info@smkn2merdeka.sch.id',
      phone: '0822222222',
      passwordHash: 'hashB',
      status: 'pending',
      role: 'school_admin',
      createdAt: '2026-12-02T00:00:00.000Z',
      updatedAt: '2026-12-02T00:00:00.000Z',
    },
  ];

  assert.equal(normalizeUsernameSlug('  SMA Negeri 1 Nusantara '), 'smanegeri1nusantara');
  assert.equal(findMatchingSchoolAccount(accounts, 'smanegeri1nusantara')?.id, 'sch-a');
  assert.equal(findMatchingSchoolAccount(accounts, ' SMA Negeri 1 Nusantara ')?.id, 'sch-a');
  assert.equal(findMatchingSchoolAccount(accounts, 'OPERATOR@SMAN1NUSANTARA.SCH.ID ')?.id, 'sch-a');
  assert.equal(findMatchingSchoolAccount(accounts, 'SMK Negeri 2 Merdeka')?.id, 'sch-b');
  assert.equal(findMatchingSchoolAccount(accounts, 'tidakada'), undefined);
});

test('sha256Hex produces consistent deterministic 64-char hex digest', async () => {
  const h1 = await sha256Hex('operator@sman1nusantara.sch.id');
  const h2 = await sha256Hex('operator@sman1nusantara.sch.id');
  assert.equal(h1.length, 64);
  assert.equal(h1, h2);
  assert.match(h1, /^[0-9a-f]{64}$/);
});
