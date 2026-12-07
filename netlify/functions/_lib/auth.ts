import crypto from 'node:crypto';
import type { HandlerEvent, HandlerResponse } from '@netlify/functions';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from '../../../firebase-applet-config.json';

const MASTER_ADMIN_EMAIL = 'yahya.tamtowi@gmail.com';
const EPHEMERAL_SESSION_KEY = crypto.randomBytes(32);

function ensureAdminApp() {
  if (getApps().length > 0) return getApp();
  return initializeApp({
    projectId: firebaseConfig.projectId,
  });
}

function getSigningSecret(): Buffer {
  const envSecret =
    process.env.SESSION_SIGNING_SECRET?.trim() ||
    process.env.DB_PASSWORD?.trim() ||
    process.env.NETLIFY_DATABASE_URL?.trim() ||
    process.env.DATABASE_URL?.trim();
  if (envSecret) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  return EPHEMERAL_SESSION_KEY;
}

export interface SchoolSessionClaims {
  schoolId: string;
  username: string;
  role: 'school_admin';
  exp: number;
}

export function issueSchoolSessionToken(claims: {
  schoolId: string;
  username: string;
}): string {
  const payload: SchoolSessionClaims = {
    schoolId: claims.schoolId,
    username: claims.username,
    role: 'school_admin',
    exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const sigB64 = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

export function verifySchoolSessionToken(
  token: string | null | undefined
): SchoolSessionClaims | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  try {
    const expectedSig = crypto
      .createHmac('sha256', getSigningSecret())
      .update(payloadB64)
      .digest();
    const actualSig = Buffer.from(sigB64, 'base64url');
    if (actualSig.length !== expectedSig.length) return null;
    if (!crypto.timingSafeEqual(actualSig, expectedSig)) return null;

    const decoded = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as SchoolSessionClaims;
    if (
      decoded.role !== 'school_admin' ||
      typeof decoded.schoolId !== 'string' ||
      !decoded.schoolId ||
      typeof decoded.exp !== 'number' ||
      decoded.exp < Date.now()
    ) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export interface RequestAuthContext {
  isMasterAdmin: boolean;
  firebaseUid: string | null;
  firebaseEmail: string | null;
  schoolSession: SchoolSessionClaims | null;
}

export async function authenticateRequest(
  event: HandlerEvent
): Promise<RequestAuthContext> {
  const ctx: RequestAuthContext = {
    isMasterAdmin: false,
    firebaseUid: null,
    firebaseEmail: null,
    schoolSession: null,
  };

  const authHeader =
    event.headers.authorization || event.headers.Authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const idToken = authHeader.slice(7).trim();
    if (idToken) {
      try {
        const app = ensureAdminApp();
        const decoded = await getAuth(app).verifyIdToken(idToken);
        ctx.firebaseUid = decoded.uid;
        ctx.firebaseEmail = decoded.email ?? null;
        if (
          decoded.email_verified === true &&
          decoded.email?.trim().toLowerCase() === MASTER_ADMIN_EMAIL
        ) {
          ctx.isMasterAdmin = true;
        }
      } catch {
        // Invalid or expired Firebase token
      }
    }
  }

  const schoolHeader =
    event.headers['x-school-token'] || event.headers['X-School-Token'] || '';
  if (schoolHeader) {
    ctx.schoolSession = verifySchoolSessionToken(String(schoolHeader).trim());
  }

  return ctx;
}

function isAllowedOrigin(origin: string): boolean {
  if (!origin) return false;
  try {
    const u = new URL(origin);
    const h = u.hostname.toLowerCase();
    return (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h.endsWith('.netlify.app') ||
      h.endsWith('.run.app') ||
      h.endsWith('.web.app') ||
      h.endsWith('.firebaseapp.com')
    );
  } catch {
    return false;
  }
}

export function buildCorsHeaders(event: HandlerEvent): Record<string, string> {
  const origin = event.headers.origin || event.headers.Origin || '';
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
      'Content-Type, Authorization, X-School-Token',
  };
  if (origin && isAllowedOrigin(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

export function jsonResponse(
  event: HandlerEvent,
  statusCode: number,
  body: Record<string, unknown>
): HandlerResponse {
  return {
    statusCode,
    headers: buildCorsHeaders(event),
    body: JSON.stringify(body),
  };
}

export function parseJsonBody<T = Record<string, unknown>>(
  event: HandlerEvent
): T | null {
  if (!event.body) return null;
  try {
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body, 'base64').toString('utf8')
      : event.body;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function handlePreflight(event: HandlerEvent): HandlerResponse | null {
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: buildCorsHeaders(event),
      body: '',
    };
  }
  return null;
}

export function handleDbUnavailableOrError(
  event: HandlerEvent,
  err: unknown,
  isConfigured: boolean
): HandlerResponse {
  if (!isConfigured) {
    return jsonResponse(event, 200, {
      ok: false,
      configured: false,
      unconfigured: true,
      fallbackMode: 'firestore_cloud',
      error:
        'PostgreSQL/Cloud SQL belum ditautkan pada Netlify Environment Variables. Sinkronisasi tetap berjalan normal via Firebase Firestore.',
    });
  }
  console.error('Cloud SQL API error:', err instanceof Error ? err.message : err);
  return jsonResponse(event, 500, {
    ok: false,
    configured: true,
    error: 'Terjadi kesalahan saat memproses permintaan Cloud SQL.',
  });
}
