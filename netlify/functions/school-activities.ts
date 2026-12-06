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
  mapActivityRow,
  parseSinceParam,
  sanitizeDbId,
} from './_lib/syncHelpers';

const ALLOWED_ACTIONS = new Set([
  'login',
  'logout',
  'broadcast',
  'manual_bell',
  'live_paging',
  'schedule_edit',
  'audio_settings',
  'identity_update',
  'backup_json',
  'reset',
  'pro_payment',
  'pro_activation',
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
        error: 'Autentikasi diperlukan untuk mengakses log aktivitas.',
      });
    }

    if (event.httpMethod === 'GET') {
      const sinceDate = parseSinceParam(event.queryStringParameters?.since);
      const serverTime = await fetchServerNowIso();

      let res;
      if (authCtx.isMasterAdmin) {
        res = sinceDate
          ? await querySql(
              `SELECT * FROM school_activities WHERE updated_at > $1 ORDER BY event_timestamp DESC LIMIT 200`,
              [sinceDate.toISOString()]
            )
          : await querySql(
              `SELECT * FROM school_activities ORDER BY event_timestamp DESC LIMIT 200`
            );
      } else {
        const schoolId = authCtx.schoolSession!.schoolId;
        res = sinceDate
          ? await querySql(
              `SELECT * FROM school_activities WHERE school_id = $1 AND updated_at > $2 ORDER BY event_timestamp DESC LIMIT 120`,
              [schoolId, sinceDate.toISOString()]
            )
          : await querySql(
              `SELECT * FROM school_activities WHERE school_id = $1 ORDER BY event_timestamp DESC LIMIT 120`,
              [schoolId]
            );
      }

      return jsonResponse(event, 200, {
        ok: true,
        serverTime,
        activities: res.rows.map((r) => mapActivityRow(r)),
      });
    }

    if (event.httpMethod === 'POST') {
      const body = parseJsonBody<Record<string, unknown>>(event);
      if (!body) {
        return jsonResponse(event, 400, {
          ok: false,
          error: 'Payload JSON aktivitas tidak valid.',
        });
      }

      const id = sanitizeDbId(body.id) || `act-${Date.now()}`;
      const schoolId = authCtx.isMasterAdmin
        ? sanitizeDbId(body.schoolId) || 'master'
        : authCtx.schoolSession!.schoolId;
      const actionType = ALLOWED_ACTIONS.has(String(body.actionType ?? ''))
        ? String(body.actionType)
        : 'broadcast';

      const insertRes = await querySql(
        `INSERT INTO school_activities (
          id, school_id, school_name, username, action_type, description,
          time_label, event_timestamp, updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, NOW()
        )
        ON CONFLICT (id) DO NOTHING
        RETURNING *`,
        [
          id,
          schoolId,
          clampStr(body.schoolName || 'Sekolah', 140),
          clampStr(body.username || authCtx.schoolSession?.username || 'admin', 60),
          actionType,
          clampStr(body.description || '-', 500),
          clampStr(body.timeLabel || '00:00:00', 12),
          typeof body.timestamp === 'string' && !Number.isNaN(Date.parse(body.timestamp))
            ? new Date(body.timestamp).toISOString()
            : new Date().toISOString(),
        ]
      );

      const serverTime = await fetchServerNowIso();
      return jsonResponse(event, 201, {
        ok: true,
        serverTime,
        activity:
          insertRes.rows.length > 0 ? mapActivityRow(insertRes.rows[0]) : null,
      });
    }

    return jsonResponse(event, 405, { ok: false, error: 'Method not allowed' });
  } catch (err) {
    return handleDbUnavailableOrError(event, err, configured);
  }
};
