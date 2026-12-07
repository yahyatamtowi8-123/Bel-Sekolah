import type { Handler } from '@netlify/functions';
import {
  authenticateRequest,
  handleDbUnavailableOrError,
  handlePreflight,
  jsonResponse,
  parseJsonBody,
} from './_lib/auth';
import { fetchServerNowIso, isDbConfigured, querySql } from './_lib/db';
import {
  clampStr,
  mapSupportMessageRow,
  parseSinceParam,
  sanitizeDbId,
} from './_lib/syncHelpers';

const ALLOWED_CATEGORIES = new Set([
  'umum',
  'kendala',
  'akun',
  'pro',
  'masukan',
]);

export const handler: Handler = async (event) => {
  const preflight = handlePreflight(event);
  if (preflight) return preflight;

  const configured = isDbConfigured();
  if (!configured) {
    return handleDbUnavailableOrError(event, new Error('DB unconfigured'), false);
  }

  try {
    const authCtx = await authenticateRequest(event);
    if (!authCtx.isMasterAdmin && !authCtx.schoolSession) {
      return jsonResponse(event, 401, {
        ok: false,
        error: 'Autentikasi diperlukan untuk layanan pesan dukungan.',
      });
    }

    if (event.httpMethod === 'GET') {
      const sinceDate = parseSinceParam(event.queryStringParameters?.since);
      const requestedSchool = sanitizeDbId(event.queryStringParameters?.schoolId);
      const serverTime = await fetchServerNowIso();

      let res;
      if (authCtx.isMasterAdmin) {
        if (requestedSchool && sinceDate) {
          res = await querySql(
            `SELECT * FROM support_messages WHERE school_id = $1 AND updated_at > $2 ORDER BY created_at ASC LIMIT 300`,
            [requestedSchool, sinceDate.toISOString()]
          );
        } else if (requestedSchool) {
          res = await querySql(
            `SELECT * FROM support_messages WHERE school_id = $1 ORDER BY created_at ASC LIMIT 300`,
            [requestedSchool]
          );
        } else if (sinceDate) {
          res = await querySql(
            `SELECT * FROM support_messages WHERE updated_at > $1 ORDER BY created_at ASC LIMIT 400`,
            [sinceDate.toISOString()]
          );
        } else {
          res = await querySql(
            `SELECT * FROM support_messages ORDER BY created_at ASC LIMIT 400`
          );
        }
      } else {
        const ownSchoolId = authCtx.schoolSession!.schoolId;
        res = sinceDate
          ? await querySql(
              `SELECT * FROM support_messages WHERE school_id = $1 AND updated_at > $2 ORDER BY created_at ASC LIMIT 200`,
              [ownSchoolId, sinceDate.toISOString()]
            )
          : await querySql(
              `SELECT * FROM support_messages WHERE school_id = $1 ORDER BY created_at ASC LIMIT 200`,
              [ownSchoolId]
            );
      }

      return jsonResponse(event, 200, {
        ok: true,
        serverTime,
        messages: res.rows.map((r) => mapSupportMessageRow(r)),
      });
    }

    if (event.httpMethod === 'POST') {
      const body = parseJsonBody<Record<string, unknown>>(event);
      if (!body) {
        return jsonResponse(event, 400, {
          ok: false,
          error: 'Payload JSON pesan tidak valid.',
        });
      }

      const id = sanitizeDbId(body.id) || `msg-${Date.now()}`;
      const schoolId = authCtx.isMasterAdmin
        ? sanitizeDbId(body.schoolId)
        : authCtx.schoolSession!.schoolId;
      const text = clampStr(String(body.text ?? '').trim(), 1500);
      if (!schoolId || !text) {
        return jsonResponse(event, 400, {
          ok: false,
          error: 'ID sekolah dan isi pesan diperlukan.',
        });
      }

      const senderRole = authCtx.isMasterAdmin ? 'master_admin' : 'school_admin';
      const category = ALLOWED_CATEGORIES.has(String(body.category ?? ''))
        ? String(body.category)
        : 'umum';

      const insertRes = await querySql(
        `INSERT INTO support_messages (
          id, school_id, school_name, school_username, sender_role, sender_name,
          category, text, read_by_master, read_by_school, created_at, updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
          updated_at = NOW()
        RETURNING *`,
        [
          id,
          schoolId,
          clampStr(body.schoolName || 'Sekolah', 140),
          clampStr(
            body.schoolUsername || authCtx.schoolSession?.username || 'admin',
            60
          ),
          senderRole,
          clampStr(
            body.senderName ||
              (senderRole === 'master_admin' ? 'Master Admin' : 'Admin Sekolah'),
            140
          ),
          category,
          text,
          senderRole === 'master_admin',
          senderRole === 'school_admin',
          typeof body.createdAt === 'string' && !Number.isNaN(Date.parse(body.createdAt))
            ? new Date(body.createdAt).toISOString()
            : new Date().toISOString(),
        ]
      );

      const serverTime = await fetchServerNowIso();
      return jsonResponse(event, 201, {
        ok: true,
        serverTime,
        message: mapSupportMessageRow(insertRes.rows[0]),
      });
    }

    if (event.httpMethod === 'PUT') {
      const body = parseJsonBody<Record<string, unknown>>(event);
      if (!body) {
        return jsonResponse(event, 400, {
          ok: false,
          error: 'Payload JSON tidak valid.',
        });
      }

      const schoolId = authCtx.isMasterAdmin
        ? sanitizeDbId(body.schoolId)
        : authCtx.schoolSession!.schoolId;
      if (!schoolId) {
        return jsonResponse(event, 400, {
          ok: false,
          error: 'schoolId diperlukan.',
        });
      }

      if (authCtx.isMasterAdmin) {
        await querySql(
          `UPDATE support_messages
           SET read_by_master = TRUE, updated_at = NOW()
           WHERE school_id = $1 AND read_by_master = FALSE`,
          [schoolId]
        );
      } else {
        await querySql(
          `UPDATE support_messages
           SET read_by_school = TRUE, updated_at = NOW()
           WHERE school_id = $1 AND read_by_school = FALSE`,
          [schoolId]
        );
      }

      const serverTime = await fetchServerNowIso();
      return jsonResponse(event, 200, {
        ok: true,
        serverTime,
      });
    }

    if (event.httpMethod === 'DELETE') {
      const body = parseJsonBody<Record<string, unknown>>(event) ?? {};
      const querySchoolId = event.queryStringParameters?.schoolId;
      const schoolId = authCtx.isMasterAdmin
        ? sanitizeDbId(body.schoolId || querySchoolId)
        : authCtx.schoolSession!.schoolId;
      if (!schoolId) {
        return jsonResponse(event, 400, {
          ok: false,
          error: 'schoolId diperlukan untuk menghapus pesan.',
        });
      }

      const clearAll =
        Boolean(body.clearAll) ||
        event.queryStringParameters?.clearAll === '1';
      const rawIds = Array.isArray(body.messageIds)
        ? body.messageIds
        : event.queryStringParameters?.id
        ? [event.queryStringParameters.id]
        : [];
      const messageIds = rawIds
        .map((id) => sanitizeDbId(id))
        .filter((id) => Boolean(id));

      if (clearAll) {
        await querySql(`DELETE FROM support_messages WHERE school_id = $1`, [
          schoolId,
        ]);
      } else if (messageIds.length > 0) {
        await querySql(
          `DELETE FROM support_messages WHERE school_id = $1 AND id = ANY($2::text[])`,
          [schoolId, messageIds]
        );
      }

      const serverTime = await fetchServerNowIso();
      return jsonResponse(event, 200, {
        ok: true,
        deletedIds: messageIds,
        clearAll,
        serverTime,
      });
    }

    return jsonResponse(event, 405, { ok: false, error: 'Method not allowed' });
  } catch (err) {
    return handleDbUnavailableOrError(event, err, configured);
  }
};
