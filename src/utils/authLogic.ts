import type { SchoolAccount } from '../types/bell';

export const MASTER_ADMIN_EMAIL = 'yahya.tamtowi@gmail.com';

export function isMasterAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === MASTER_ADMIN_EMAIL;
}

/**
 * Generates an automatic lowercase alphanumeric username from the school name.
 * Example: "SMA Negeri 1 Nusantara" -> "smanegeri1nusantara"
 */
export function generateUsernameFromSchoolName(
  schoolName: string,
  existingUsernames: string[] = []
): string {
  const normalizedBase = schoolName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 28);

  const base = normalizedBase.length >= 3 ? normalizedBase : 'sekolah';
  const taken = new Set(existingUsernames.map((u) => u.trim().toLowerCase()));

  if (!taken.has(base)) {
    return base;
  }

  let counter = 2;
  while (taken.has(`${base}${counter}`)) {
    counter += 1;
  }
  return `${base}${counter}`;
}

export interface RegistrationFormInput {
  schoolName: string;
  npsn: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
}

export function validateRegistrationInput(
  input: RegistrationFormInput
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (input.schoolName.trim().length < 4) {
    errors.schoolName = 'Nama sekolah minimal 4 karakter.';
  }

  const cleanNpsn = input.npsn.trim();
  if (!/^\d{8}$/.test(cleanNpsn)) {
    errors.npsn = 'NPSN harus terdiri dari 8 digit angka.';
  }

  const cleanEmail = input.email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    errors.email = 'Masukkan alamat email yang valid.';
  }

  const cleanPhone = input.phone.replace(/[\s\-()]/g, '').trim();
  if (!/^(\+?62|0)[0-9]{8,13}$/.test(cleanPhone)) {
    errors.phone = 'Masukkan nomor HP aktif (misal: 081234567890).';
  }

  if (input.password.length < 6) {
    errors.password = 'Password minimal 6 karakter.';
  }

  if (input.confirmPassword !== input.password) {
    errors.confirmPassword = 'Konfirmasi password tidak cocok.';
  }

  return errors;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

const PBKDF2_ITERATIONS = 100000;

export async function hashPassword(
  password: string,
  providedSaltHex?: string
): Promise<string> {
  const saltBytes = providedSaltHex
    ? hexToBytes(providedSaltHex)
    : globalThis.crypto.getRandomValues(new Uint8Array(16));
  const saltHex = bytesToHex(saltBytes);
  const enc = new TextEncoder().encode(password);

  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    enc,
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );

  const derivedBits = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );

  const derivedHex = bytesToHex(new Uint8Array(derivedBits));
  return `pbkdf2_v1$${PBKDF2_ITERATIONS}$${saltHex}$${derivedHex}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  if (!storedHash || !password) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_v1') {
    return false;
  }
  const saltHex = parts[2];
  const expectedHex = parts[3];
  const recomputed = await hashPassword(password, saltHex);
  const actualHex = recomputed.split('$')[3] ?? '';

  if (actualHex.length !== expectedHex.length) return false;
  let diff = 0;
  for (let i = 0; i < actualHex.length; i++) {
    diff |= actualHex.charCodeAt(i) ^ expectedHex.charCodeAt(i);
  }
  return diff === 0;
}

export async function sha256Hex(input: string): Promise<string> {
  const enc = new TextEncoder().encode(input.trim().toLowerCase());
  const digest = await globalThis.crypto.subtle.digest('SHA-256', enc);
  return bytesToHex(new Uint8Array(digest));
}

export function normalizeLoginIdentifier(raw: string): string {
  return raw.trim().toLowerCase();
}

export function normalizeUsernameSlug(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '');
}

export function findMatchingSchoolAccount(
  accounts: SchoolAccount[],
  rawIdentifier: string
): SchoolAccount | undefined {
  const cleanIdent = normalizeLoginIdentifier(rawIdentifier);
  if (!cleanIdent) return undefined;

  const exact = accounts.find(
    (acc) =>
      acc.username.trim().toLowerCase() === cleanIdent ||
      acc.email.trim().toLowerCase() === cleanIdent
  );
  if (exact) return exact;

  if (!cleanIdent.includes('@')) {
    const slug = normalizeUsernameSlug(rawIdentifier);
    if (slug.length >= 3) {
      const bySlug = accounts.find(
        (acc) => normalizeUsernameSlug(acc.username) === slug
      );
      if (bySlug) return bySlug;
    }

    const bySchoolName = accounts.filter(
      (acc) => acc.schoolName.trim().toLowerCase() === cleanIdent
    );
    if (bySchoolName.length === 1) {
      return bySchoolName[0];
    }

    if (/^\d{8}$/.test(cleanIdent)) {
      const byNpsn = accounts.filter((acc) => acc.npsn.trim() === cleanIdent);
      if (byNpsn.length === 1) {
        return byNpsn[0];
      }
    }
  }

  return undefined;
}

export function evaluateSchoolLoginEligibility(
  account: SchoolAccount | undefined,
  passwordValid: boolean
): {
  ok: boolean;
  reason?: 'not_found' | 'wrong_password' | 'pending' | 'rejected';
  message?: string;
} {
  if (!account) {
    return {
      ok: false,
      reason: 'not_found',
      message: 'Username atau email sekolah tidak ditemukan.',
    };
  }
  if (!passwordValid) {
    return {
      ok: false,
      reason: 'wrong_password',
      message: 'Password yang Anda masukkan tidak sesuai.',
    };
  }
  if (account.status === 'pending') {
    return {
      ok: false,
      reason: 'pending',
      message: `Akun sekolah "${account.schoolName}" (username: ${account.username}) masih menunggu konfirmasi pengelola aplikasi.`,
    };
  }
  if (account.status === 'rejected') {
    return {
      ok: false,
      reason: 'rejected',
      message: `Akses akun sekolah "${account.schoolName}" saat ini dinonaktifkan atau ditolak.`,
    };
  }
  return { ok: true };
}
