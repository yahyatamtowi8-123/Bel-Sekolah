import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateSchoolLoginEligibility,
  generateUsernameFromSchoolName,
  hashPassword,
  isMasterAdminEmail,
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
