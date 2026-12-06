import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDeveloperWhatsAppUrl,
  buildSchoolVerificationSearchUrl,
  checkDuplicateSchoolRegistration,
  computeRecoveryProofHash,
  evaluateSchoolLoginEligibility,
  findMatchingSchoolAccount,
  generateUsernameFromSchoolName,
  hashPassword,
  isMasterAdminEmail,
  normalizeSchoolNameForDupCheck,
  normalizeUsernameSlug,
  normalizeWhatsappNumberToE164,
  sha256Hex,
  validateForgotPasswordInput,
  validateRegistrationInput,
  verifyPassword,
  verifySchoolPasswordResetCredentials,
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

test('checkDuplicateSchoolRegistration detects duplicate normalized schoolName, NPSN, and email', () => {
  const existing: SchoolAccount[] = [
    {
      id: 'sch-1',
      username: 'smanegeri1bandung',
      schoolName: 'SMA Negeri 1 Bandung',
      npsn: '20219271',
      email: 'info@sman1bdg.sch.id',
      phone: '081234567890',
      passwordHash: 'h',
      status: 'approved',
      role: 'school_admin',
      createdAt: '2026-12-02T00:00:00.000Z',
      updatedAt: '2026-12-02T00:00:00.000Z',
    },
  ];

  assert.equal(
    normalizeSchoolNameForDupCheck('  SMA-Negeri  1  Bandung! '),
    'sma negeri 1 bandung'
  );

  const dupByName = checkDuplicateSchoolRegistration(existing, {
    schoolName: 'sma negeri  1  bandung',
    npsn: '99998888',
    email: 'baru@sekolah.sch.id',
  });
  assert.equal(dupByName.duplicateSchoolName?.id, 'sch-1');
  assert.equal(dupByName.duplicateNpsn, undefined);

  const dupByNpsn = checkDuplicateSchoolRegistration(existing, {
    schoolName: 'SMA Harapan Baru',
    npsn: '20219271',
    email: 'baru@sekolah.sch.id',
  });
  assert.equal(dupByNpsn.duplicateSchoolName, undefined);
  assert.equal(dupByNpsn.duplicateNpsn?.id, 'sch-1');

  const noDup = checkDuplicateSchoolRegistration(existing, {
    schoolName: 'SMA Negeri 2 Bandung',
    npsn: '20219272',
    email: 'info@sman2bdg.sch.id',
  });
  assert.equal(noDup.duplicateSchoolName, undefined);
  assert.equal(noDup.duplicateNpsn, undefined);
  assert.equal(noDup.duplicateEmail, undefined);
});

test('validateForgotPasswordInput and verifySchoolPasswordResetCredentials validate direct and hashed recovery proofs', async () => {
  const bad = validateForgotPasswordInput({
    username: 'ab',
    npsn: '123',
    email: 'bad-email',
    newPassword: '123',
    confirmPassword: '456',
  });
  assert.ok(bad.username);
  assert.ok(bad.npsn);
  assert.ok(bad.email);
  assert.ok(bad.newPassword);
  assert.ok(bad.confirmPassword);

  const proofHash = await computeRecoveryProofHash(
    'sman1demo',
    '12345678',
    'admin@sman1demo.sch.id'
  );
  const directAccount: SchoolAccount = {
    id: 'sch-1',
    username: 'sman1demo',
    schoolName: 'SMA Negeri 1 Demo',
    npsn: '12345678',
    email: 'admin@sman1demo.sch.id',
    phone: '081234567890',
    passwordHash: 'hash1',
    status: 'approved',
    role: 'school_admin',
    createdAt: '2026-12-02T00:00:00.000Z',
    updatedAt: '2026-12-02T00:00:00.000Z',
    recoveryProofHash: proofHash,
  };

  assert.equal(
    (
      await verifySchoolPasswordResetCredentials(directAccount, {
        username: 'sman1demo',
        npsn: '12345678',
        email: 'ADMIN@SMAN1DEMO.SCH.ID',
      })
    ).ok,
    true
  );

  assert.equal(
    (
      await verifySchoolPasswordResetCredentials(directAccount, {
        username: 'sman1demo',
        npsn: '99999999',
        email: 'admin@sman1demo.sch.id',
      })
    ).ok,
    false
  );

  // Zero-PII lookup account (missing raw email/npsn, verified via recoveryProofHash)
  const zeroPiiLookupAccount: SchoolAccount = {
    ...directAccount,
    email: '',
    npsn: '00000000',
    recoveryProofHash: proofHash,
  };
  assert.equal(
    (
      await verifySchoolPasswordResetCredentials(zeroPiiLookupAccount, {
        username: 'sman1demo',
        npsn: '12345678',
        email: 'admin@sman1demo.sch.id',
      })
    ).ok,
    true
  );
  assert.equal(
    (
      await verifySchoolPasswordResetCredentials(zeroPiiLookupAccount, {
        username: 'sman1demo',
        npsn: '12345678',
        email: 'wrong@sman1demo.sch.id',
      })
    ).ok,
    false
  );
});

test('buildSchoolVerificationSearchUrl and buildDeveloperWhatsAppUrl generate safe external URLs', () => {
  const searchUrl = buildSchoolVerificationSearchUrl(
    'SMA Negeri 1 Jakarta',
    '20100170'
  );
  assert.equal(
    searchUrl,
    'https://www.google.com/search?q=SMA%20Negeri%201%20Jakarta%20NPSN%2020100170%20Indonesia'
  );

  assert.equal(normalizeWhatsappNumberToE164('0812-3456-7890'), '6281234567890');
  assert.equal(normalizeWhatsappNumberToE164('+62 852 9100 7744'), '6285291007744');
  assert.equal(normalizeWhatsappNumberToE164('123'), '');

  const waUrl = buildDeveloperWhatsAppUrl('0812-3456-7890');
  assert.ok(waUrl?.startsWith('https://wa.me/6281234567890?text='));
  assert.equal(buildDeveloperWhatsAppUrl(''), null);
  assert.equal(buildDeveloperWhatsAppUrl(undefined), null);
});

