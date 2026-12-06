import type { Handler } from '@netlify/functions';
import type { SchoolAccount } from '../../src/types/bell';
import {
  authenticateRequest,
  handleDbUnavailableOrError,
  handlePreflight,
  issueSchoolSessionToken,
  jsonResponse,
  parseJsonBody,
} from './_lib/auth';
import { fetchServerNowIso, isDbConfigured, querySql } from './_lib/db';
import {
  clampStr,
  mapSchoolAccountRow,
  normalizeSchoolDupName,
  normalizeUsernameForDb,
  parseSinceParam,
  sanitizeDbId,
  verifyPbkdf2PasswordNode,
} from './_lib/syncHelpers';

export const handler: Handler = async (event) => {
  const preflight = handlePreflight(event);
  if (preflight) return preflight;

  const configured = isDbConfigured();
  if (!configured) {
    return handleDbUnavailableOrError(event, new Error('DB unconfigured'), false);
  }

  try {
    const authCtx = await authenticateRequest(event);

    if (event.httpMethod === 'GET') {
      if (!authCtx.isMasterAdmin && !authCtx.schoolSession) {
        return jsonResponse(event, 401, {
          ok: false,
          error: 'Autentikasi diperlukan untuk membaca data akun sekolah.',
        });
      }

      const sinceDate = parseSinceParam(event.queryStringParameters?.since);
      const serverTime = await fetchServerNowIso();

      if (authCtx.isMasterAdmin) {
        const requestedId = sanitizeDbId(event.queryStringParameters?.id ?? '');
        let res;
        if (requestedId) {
          res = await querySql(
            `SELECT * FROM school_accounts WHERE id = $1 LIMIT 1`,
            [requestedId]
          );
        } else if (sinceDate) {
          res = await querySql(
            `SELECT * FROM school_accounts WHERE updated_at > $1 ORDER BY created_at DESC LIMIT 300`,
            [sinceDate.toISOString()]
          );
        } else {
          res = await querySql(
            `SELECT * FROM school_accounts ORDER BY created_at DESC LIMIT 300`
          );
        }
        return jsonResponse(event, 200, {
          ok: true,
          serverTime,
          accounts: res.rows.map((r) => mapSchoolAccountRow(r)),
        });
      }

      const schoolId = authCtx.schoolSession!.schoolId;
      const res = sinceDate
        ? await querySql(
            `SELECT * FROM school_accounts WHERE id = $1 AND updated_at > $2 LIMIT 1`,
            [schoolId, sinceDate.toISOString()]
          )
        : await querySql(`SELECT * FROM school_accounts WHERE id = $1 LIMIT 1`, [
            schoolId,
          ]);

      return jsonResponse(event, 200, {
        ok: true,
        serverTime,
        accounts: res.rows.map((r) => mapSchoolAccountRow(r)),
      });
    }

    if (event.httpMethod === 'POST') {
      const body = parseJsonBody<Record<string, unknown>>(event);
      if (!body) {
        return jsonResponse(event, 400, {
          ok: false,
          error: 'Payload JSON tidak valid.',
        });
      }

      const action = String(body.action ?? '');

      if (action === 'check_duplicate') {
        const normName = normalizeSchoolDupName(String(body.schoolName ?? ''));
        const cleanNpsn = String(body.npsn ?? '').trim();
        const cleanEmail = String(body.email ?? '').trim().toLowerCase();

        const [nameCheck, npsnCheck, emailCheck] = await Promise.all([
          normName.length >= 2
            ? querySql(
                `SELECT 1 FROM school_accounts WHERE normalized_school_name = $1 LIMIT 1`,
                [normName]
              )
            : Promise.resolve({ rows: [] }),
          /^\d{8}$/.test(cleanNpsn)
            ? querySql(
                `SELECT 1 FROM school_accounts WHERE npsn = $1 LIMIT 1`,
                [cleanNpsn]
              )
            : Promise.resolve({ rows: [] }),
          cleanEmail.includes('@')
            ? querySql(
                `SELECT 1 FROM school_accounts WHERE LOWER(email) = $1 LIMIT 1`,
                [cleanEmail]
              )
            : Promise.resolve({ rows: [] }),
        ]);

        return jsonResponse(event, 200, {
          ok: true,
          schoolNameTaken: nameCheck.rows.length > 0,
          npsnTaken: npsnCheck.rows.length > 0,
          emailTaken: emailCheck.rows.length > 0,
        });
      }

      if (action === 'register') {
        const account = body.account as Partial<SchoolAccount> | undefined;
        if (
          !account ||
          !account.schoolName ||
          !account.npsn ||
          !account.email ||
          !account.passwordHash
        ) {
          return jsonResponse(event, 400, {
            ok: false,
            error: 'Data pendaftaran sekolah tidak lengkap.',
          });
        }

        const cleanName = clampStr(account.schoolName.trim(), 140);
        const normName = normalizeSchoolDupName(cleanName);
        const cleanNpsn = clampStr(account.npsn.trim(), 8);
        const cleanEmail = clampStr(account.email.trim().toLowerCase(), 160);
        const cleanPhone = clampStr((account.phone ?? '').trim(), 30);
        const cleanUsername =
          normalizeUsernameForDb(account.username || cleanName) ||
          `sekolah_${Date.now()}`;
        const safeId = sanitizeDbId(account.id) || `sch-${Date.now()}`;

        if (!/^\d{8}$/.test(cleanNpsn)) {
          return jsonResponse(event, 400, {
            ok: false,
            error: 'NPSN harus terdiri dari 8 digit angka.',
          });
        }

        const dupRes = await querySql(
          `SELECT normalized_school_name, npsn, LOWER(email) AS email_lower
           FROM school_accounts
           WHERE normalized_school_name = $1 OR npsn = $2 OR LOWER(email) = $3
           LIMIT 1`,
          [normName, cleanNpsn, cleanEmail]
        );
        if (dupRes.rows.length > 0) {
          return jsonResponse(event, 409, {
            ok: false,
            error:
              'Nama sekolah, NPSN, atau email sudah terdaftar. Satu sekolah tidak dapat mendaftar ganda.',
          });
        }

        let uniqueUsername = cleanUsername;
        const userExists = await querySql(
          `SELECT 1 FROM school_accounts WHERE username = $1 LIMIT 1`,
          [uniqueUsername]
        );
        if (userExists.rows.length > 0) {
          uniqueUsername = `${cleanUsername.slice(0, 32)}_${Math.floor(
            100 + Math.random() * 900
          )}`;
        }

        const insertRes = await querySql(
          `INSERT INTO school_accounts (
            id, username, school_name, normalized_school_name, npsn, email, phone,
            password_hash, recovery_proof_hash, status, role, pro_status,
            created_at, updated_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending', 'school_admin', 'none', NOW(), NOW()
          )
          RETURNING *`,
          [
            safeId,
            uniqueUsername,
            cleanName,
            normName,
            cleanNpsn,
            cleanEmail,
            cleanPhone,
            clampStr(account.passwordHash, 200),
            account.recoveryProofHash
              ? clampStr(account.recoveryProofHash, 64)
              : null,
          ]
        );

        const serverTime = await fetchServerNowIso();
        return jsonResponse(event, 201, {
          ok: true,
          serverTime,
          account: mapSchoolAccountRow(insertRes.rows[0]),
        });
      }

      if (action === 'login') {
        const rawIdent = String(body.identifier ?? '').trim().toLowerCase();
        const rawPassword = String(body.password ?? '');
        if (!rawIdent || !rawPassword) {
          return jsonResponse(event, 400, {
            ok: false,
            error: 'Masukkan username/email dan password Anda.',
          });
        }

        const slug = normalizeUsernameForDb(rawIdent);
        const lookupRes = await querySql(
          `SELECT * FROM school_accounts
           WHERE LOWER(username) = $1
              OR LOWER(email) = $1
              OR ($2 <> '' AND LOWER(username) = $2)
              OR npsn = $1
           LIMIT 5`,
          [rawIdent, slug]
        );

        if (lookupRes.rows.length === 0) {
          return jsonResponse(event, 404, {
            ok: false,
            reason: 'not_found',
            error: 'Username atau email sekolah tidak ditemukan.',
          });
        }

        const row = lookupRes.rows[0];
        const valid = await verifyPbkdf2PasswordNode(
          rawPassword,
          String(row.password_hash ?? '')
        );
        if (!valid) {
          return jsonResponse(event, 401, {
            ok: false,
            reason: 'wrong_password',
            error: 'Password yang Anda masukkan tidak sesuai.',
          });
        }

        if (row.status === 'pending') {
          return jsonResponse(event, 403, {
            ok: false,
            reason: 'pending',
            error: `Akun sekolah "${row.school_name}" (username: ${row.username}) masih menunggu konfirmasi pengelola aplikasi.`,
          });
        }
        if (row.status === 'rejected') {
          return jsonResponse(event, 403, {
            ok: false,
            reason: 'rejected',
            error: `Akses akun sekolah "${row.school_name}" saat ini dinonaktifkan atau ditolak.`,
          });
        }

        const mapped = mapSchoolAccountRow(row);
        const schoolToken = issueSchoolSessionToken({
          schoolId: mapped.id,
          username: mapped.username,
        });
        const serverTime = await fetchServerNowIso();

        return jsonResponse(event, 200, {
          ok: true,
          serverTime,
          account: mapped,
          schoolToken,
        });
      }

      if (action === 'reset_password') {
        const usernameSlug = normalizeUsernameForDb(String(body.username ?? ''));
        const cleanNpsn = String(body.npsn ?? '').trim();
        const cleanEmail = String(body.email ?? '').trim().toLowerCase();
        const newPasswordHash = clampStr(body.newPasswordHash, 200);

        if (!usernameSlug || !/^\d{8}$/.test(cleanNpsn) || !cleanEmail || !newPasswordHash) {
          return jsonResponse(event, 400, {
            ok: false,
            error: 'Data konfirmasi lupa password tidak lengkap.',
          });
        }

        const foundRes = await querySql(
          `SELECT * FROM school_accounts
           WHERE LOWER(username) = $1
             AND npsn = $2
             AND LOWER(email) = $3
           LIMIT 1`,
          [usernameSlug, cleanNpsn, cleanEmail]
        );

        if (foundRes.rows.length === 0) {
          return jsonResponse(event, 404, {
            ok: false,
            error:
              'Kombinasi Username, NPSN, dan Email tidak cocok dengan data pendaftaran sekolah.',
          });
        }

        const targetRow = foundRes.rows[0];
        if (targetRow.status === 'rejected') {
          return jsonResponse(event, 403, {
            ok: false,
            error: `Akun sekolah "${targetRow.school_name}" saat ini dinonaktifkan atau ditolak.`,
          });
        }

        const updatedRes = await querySql(
          `UPDATE school_accounts
           SET password_hash = $1, updated_at = NOW()
           WHERE id = $2
           RETURNING *`,
          [newPasswordHash, targetRow.id]
        );

        const serverTime = await fetchServerNowIso();
        return jsonResponse(event, 200, {
          ok: true,
          serverTime,
          account: mapSchoolAccountRow(updatedRes.rows[0]),
        });
      }

      if (action === 'claim_trial') {
        if (!authCtx.isMasterAdmin && !authCtx.schoolSession) {
          return jsonResponse(event, 401, {
            ok: false,
            error: 'Autentikasi sekolah diperlukan untuk mengklaim demo Mode Pro.',
          });
        }

        const targetSchoolId = authCtx.isMasterAdmin
          ? sanitizeDbId(body.schoolId)
          : authCtx.schoolSession!.schoolId;
        if (!targetSchoolId) {
          return jsonResponse(event, 400, {
            ok: false,
            error: 'ID sekolah tidak valid.',
          });
        }

        const existingRes = await querySql(
          `SELECT * FROM school_accounts WHERE id = $1 LIMIT 1`,
          [targetSchoolId]
        );
        if (existingRes.rows.length === 0) {
          return jsonResponse(event, 404, {
            ok: false,
            error: 'Akun sekolah tidak ditemukan.',
          });
        }
        const row = existingRes.rows[0];
        if (
          row.status !== 'approved' ||
          (row.pro_trial_status && row.pro_trial_status !== 'eligible')
        ) {
          return jsonResponse(event, 409, {
            ok: false,
            error: 'Demo gratis Mode Pro sudah pernah digunakan atau belum memenuhi syarat.',
          });
        }

        const nowDate = new Date();
        const expDate = new Date(nowDate.getTime() + 7 * 24 * 60 * 60 * 1000);
        const updRes = await querySql(
          `UPDATE school_accounts
           SET pro_status = 'active',
               pro_is_trial = TRUE,
               pro_trial_status = 'claimed',
               pro_trial_claimed_at = $1,
               pro_activated_at = $1,
               pro_expires_at = $2,
               updated_at = NOW()
           WHERE id = $3
           RETURNING *`,
          [nowDate.toISOString(), expDate.toISOString(), targetSchoolId]
        );

        const serverTime = await fetchServerNowIso();
        return jsonResponse(event, 200, {
          ok: true,
          serverTime,
          account: mapSchoolAccountRow(updRes.rows[0]),
        });
      }

      if (action === 'submit_pro_payment') {
        if (!authCtx.isMasterAdmin && !authCtx.schoolSession) {
          return jsonResponse(event, 401, {
            ok: false,
            error: 'Autentikasi sekolah diperlukan.',
          });
        }
        const targetSchoolId = authCtx.isMasterAdmin
          ? sanitizeDbId(body.schoolId)
          : authCtx.schoolSession!.schoolId;

        const proofDataUrl =
          typeof body.proofDataUrl === 'string' &&
          body.proofDataUrl.length <= 450000
            ? body.proofDataUrl
            : null;

        const updRes = await querySql(
          `UPDATE school_accounts
           SET pro_status = 'pending',
               pro_requested_at = NOW(),
               pro_payment_method = $1,
               pro_payment_note = $2,
               pro_payment_proof_data_url = $3,
               pro_payment_proof_name = $4,
               pro_payment_proof_mime = $5,
               pro_payment_proof_size_bytes = $6,
               updated_at = NOW()
           WHERE id = $7
           RETURNING *`,
          [
            clampStr(body.methodId, 48),
            clampStr(body.note || body.methodTitle, 240),
            proofDataUrl,
            clampStr(body.proofName, 160),
            clampStr(body.proofMime, 60),
            typeof body.proofSizeBytes === 'number'
              ? Math.max(0, Math.min(307200, Math.round(body.proofSizeBytes)))
              : null,
            targetSchoolId,
          ]
        );

        if (updRes.rows.length === 0) {
          return jsonResponse(event, 404, {
            ok: false,
            error: 'Akun sekolah tidak ditemukan.',
          });
        }

        const serverTime = await fetchServerNowIso();
        return jsonResponse(event, 200, {
          ok: true,
          serverTime,
          account: mapSchoolAccountRow(updRes.rows[0]),
        });
      }

      return jsonResponse(event, 400, {
        ok: false,
        error: 'Aksi POST school-accounts tidak dikenali.',
      });
    }

    if (event.httpMethod === 'PUT') {
      if (!authCtx.isMasterAdmin) {
        return jsonResponse(event, 403, {
          ok: false,
          error: 'Hanya Master Admin yang dapat memverifikasi akun atau Mode Pro.',
        });
      }

      const body = parseJsonBody<Record<string, unknown>>(event);
      if (!body) {
        return jsonResponse(event, 400, {
          ok: false,
          error: 'Payload JSON tidak valid.',
        });
      }

      const schoolId = sanitizeDbId(body.schoolId || body.id);
      if (!schoolId) {
        return jsonResponse(event, 400, {
          ok: false,
          error: 'ID sekolah diperlukan.',
        });
      }

      const action = String(body.action ?? 'upsert');

      if (action === 'update_status') {
        const nextStatus =
          body.status === 'approved' || body.status === 'rejected'
            ? body.status
            : 'pending';

        const currentRes = await querySql(
          `SELECT * FROM school_accounts WHERE id = $1 LIMIT 1`,
          [schoolId]
        );
        if (currentRes.rows.length === 0) {
          return jsonResponse(event, 404, {
            ok: false,
            error: 'Akun sekolah tidak ditemukan.',
          });
        }
        const cur = currentRes.rows[0];
        const nextTrialStatus =
          nextStatus === 'approved' && !cur.pro_trial_status
            ? 'eligible'
            : cur.pro_trial_status;

        const updRes = await querySql(
          `UPDATE school_accounts
           SET status = $1,
               approved_at = CASE WHEN $1 = 'approved' AND approved_at IS NULL THEN NOW() ELSE approved_at END,
               pro_trial_status = $2,
               updated_at = NOW()
           WHERE id = $3
           RETURNING *`,
          [nextStatus, nextTrialStatus ?? null, schoolId]
        );

        const serverTime = await fetchServerNowIso();
        return jsonResponse(event, 200, {
          ok: true,
          serverTime,
          account: mapSchoolAccountRow(updRes.rows[0]),
        });
      }

      if (action === 'update_pro') {
        const nextProStatus =
          body.proStatus === 'active' ||
          body.proStatus === 'pending' ||
          body.proStatus === 'expired'
            ? body.proStatus
            : 'none';
        const proActivatedAt =
          nextProStatus === 'active'
            ? String(body.proActivatedAt || new Date().toISOString())
            : null;
        const proExpiresAt =
          nextProStatus === 'active'
            ? String(
                body.proExpiresAt ||
                  new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
              )
            : null;

        const updRes = await querySql(
          `UPDATE school_accounts
           SET pro_status = $1,
               pro_activated_at = $2,
               pro_expires_at = $3,
               pro_is_trial = FALSE,
               pro_trial_status = CASE
                 WHEN pro_trial_status IN ('eligible', 'claimed') THEN 'consumed'
                 ELSE pro_trial_status
               END,
               updated_at = NOW()
           WHERE id = $4
           RETURNING *`,
          [nextProStatus, proActivatedAt, proExpiresAt, schoolId]
        );

        if (updRes.rows.length === 0) {
          return jsonResponse(event, 404, {
            ok: false,
            error: 'Akun sekolah tidak ditemukan.',
          });
        }

        const serverTime = await fetchServerNowIso();
        return jsonResponse(event, 200, {
          ok: true,
          serverTime,
          account: mapSchoolAccountRow(updRes.rows[0]),
        });
      }

      // General Master Admin upsert sync for a SchoolAccount record
      const acc = (body.account as Partial<SchoolAccount> | undefined) ?? (body as Partial<SchoolAccount>);
      const cleanName = clampStr(acc.schoolName || 'Sekolah', 140);
      const updRes = await querySql(
        `INSERT INTO school_accounts (
          id, username, school_name, normalized_school_name, npsn, email, phone,
          password_hash, recovery_proof_hash, status, role, approved_at,
          pro_status, pro_activated_at, pro_expires_at, pro_requested_at,
          pro_payment_method, pro_payment_note, pro_payment_proof_data_url,
          pro_payment_proof_name, pro_payment_proof_mime, pro_payment_proof_size_bytes,
          pro_trial_status, pro_trial_claimed_at, pro_is_trial, updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'school_admin', $11,
          $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
          school_name = EXCLUDED.school_name,
          normalized_school_name = EXCLUDED.normalized_school_name,
          status = EXCLUDED.status,
          approved_at = COALESCE(EXCLUDED.approved_at, school_accounts.approved_at),
          pro_status = EXCLUDED.pro_status,
          pro_activated_at = EXCLUDED.pro_activated_at,
          pro_expires_at = EXCLUDED.pro_expires_at,
          pro_trial_status = COALESCE(EXCLUDED.pro_trial_status, school_accounts.pro_trial_status),
          pro_trial_claimed_at = COALESCE(EXCLUDED.pro_trial_claimed_at, school_accounts.pro_trial_claimed_at),
          pro_is_trial = EXCLUDED.pro_is_trial,
          updated_at = NOW()
        RETURNING *`,
        [
          schoolId,
          normalizeUsernameForDb(acc.username || schoolId) || schoolId,
          cleanName,
          normalizeSchoolDupName(cleanName),
          clampStr(acc.npsn || '00000000', 8),
          clampStr(acc.email || '', 160),
          clampStr(acc.phone || '', 30),
          clampStr(acc.passwordHash || '', 200),
          acc.recoveryProofHash ? clampStr(acc.recoveryProofHash, 64) : null,
          acc.status === 'approved' || acc.status === 'rejected'
            ? acc.status
            : 'pending',
          acc.approvedAt ?? null,
          acc.proStatus ?? 'none',
          acc.proActivatedAt ?? null,
          acc.proExpiresAt ?? null,
          acc.proRequestedAt ?? null,
          acc.proPaymentMethod ?? null,
          acc.proPaymentNote ?? null,
          acc.proPaymentProofDataUrl ?? null,
          acc.proPaymentProofName ?? null,
          acc.proPaymentProofMime ?? null,
          acc.proPaymentProofSizeBytes ?? null,
          acc.proTrialStatus ?? null,
          acc.proTrialClaimedAt ?? null,
          Boolean(acc.proIsTrial),
        ]
      );

      const serverTime = await fetchServerNowIso();
      return jsonResponse(event, 200, {
        ok: true,
        serverTime,
        account: mapSchoolAccountRow(updRes.rows[0]),
      });
    }

    if (event.httpMethod === 'DELETE') {
      if (!authCtx.isMasterAdmin) {
        return jsonResponse(event, 403, {
          ok: false,
          error: 'Hanya Master Admin yang dapat menghapus akun sekolah.',
        });
      }

      const schoolId = sanitizeDbId(event.queryStringParameters?.id);
      if (!schoolId) {
        return jsonResponse(event, 400, {
          ok: false,
          error: 'Parameter query ?id= diperlukan.',
        });
      }

      await querySql(`DELETE FROM school_accounts WHERE id = $1`, [schoolId]);
      const serverTime = await fetchServerNowIso();
      return jsonResponse(event, 200, {
        ok: true,
        deletedId: schoolId,
        serverTime,
      });
    }

    return jsonResponse(event, 405, { ok: false, error: 'Method not allowed' });
  } catch (err) {
    return handleDbUnavailableOrError(event, err, configured);
  }
};
