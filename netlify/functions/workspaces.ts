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
  mapWorkspaceRow,
  parseSinceParam,
  sanitizeDbId,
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
    if (!authCtx.isMasterAdmin && !authCtx.schoolSession) {
      return jsonResponse(event, 401, {
        ok: false,
        error: 'Autentikasi diperlukan untuk mengakses workspace sekolah.',
      });
    }

    if (event.httpMethod === 'GET') {
      const requestedId = sanitizeDbId(event.queryStringParameters?.schoolId);
      const targetSchoolId = authCtx.isMasterAdmin
        ? requestedId || 'master'
        : authCtx.schoolSession!.schoolId;
      const sinceDate = parseSinceParam(event.queryStringParameters?.since);
      const serverTime = await fetchServerNowIso();

      const res = sinceDate
        ? await querySql(
            `SELECT * FROM school_workspaces WHERE school_id = $1 AND updated_at > $2 LIMIT 1`,
            [targetSchoolId, sinceDate.toISOString()]
          )
        : await querySql(
            `SELECT * FROM school_workspaces WHERE school_id = $1 LIMIT 1`,
            [targetSchoolId]
          );

      return jsonResponse(event, 200, {
        ok: true,
        serverTime,
        workspace: res.rows.length > 0 ? mapWorkspaceRow(res.rows[0]) : null,
      });
    }

    if (event.httpMethod === 'POST' || event.httpMethod === 'PUT') {
      const body = parseJsonBody<Record<string, unknown>>(event);
      if (!body) {
        return jsonResponse(event, 400, {
          ok: false,
          error: 'Payload JSON workspace tidak valid.',
        });
      }

      const targetSchoolId = authCtx.isMasterAdmin
        ? sanitizeDbId(body.schoolId) || 'master'
        : authCtx.schoolSession!.schoolId;

      const identity =
        body.schoolIdentity && typeof body.schoolIdentity === 'object'
          ? (body.schoolIdentity as Record<string, unknown>)
          : {};
      const activeProfile =
        body.activeProfile === 'ujian' ||
        body.activeProfile === 'ramadhan' ||
        body.activeProfile === 'libur'
          ? body.activeProfile
          : 'reguler';
      const logoDataUrl =
        typeof identity.logoDataUrl === 'string' &&
        identity.logoDataUrl.length <= 200000
          ? identity.logoDataUrl
          : null;

      const upsertRes = await querySql(
        `INSERT INTO school_workspaces (
          school_id,
          owner_uid,
          school_name,
          school_subtitle,
          logo_data_url,
          active_profile,
          master_enabled,
          audio_settings,
          profile_schedules,
          custom_presets,
          broadcast_log,
          appearance_settings,
          sync_config,
          updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          $8::jsonb, $9::jsonb, $10::jsonb, $11::jsonb, $12::jsonb, $13::jsonb, NOW()
        )
        ON CONFLICT (school_id) DO UPDATE SET
          owner_uid = COALESCE(EXCLUDED.owner_uid, school_workspaces.owner_uid),
          school_name = EXCLUDED.school_name,
          school_subtitle = EXCLUDED.school_subtitle,
          logo_data_url = EXCLUDED.logo_data_url,
          active_profile = EXCLUDED.active_profile,
          master_enabled = EXCLUDED.master_enabled,
          audio_settings = EXCLUDED.audio_settings,
          profile_schedules = EXCLUDED.profile_schedules,
          custom_presets = EXCLUDED.custom_presets,
          broadcast_log = EXCLUDED.broadcast_log,
          appearance_settings = EXCLUDED.appearance_settings,
          sync_config = EXCLUDED.sync_config,
          updated_at = NOW()
        RETURNING *`,
        [
          targetSchoolId,
          authCtx.firebaseUid ?? null,
          clampStr(identity.name || 'Sekolah', 140) || 'Sekolah',
          clampStr(
            identity.subtitle ?? 'Sistem Audio Sekolah Otomatis',
            160
          ),
          logoDataUrl,
          activeProfile,
          typeof body.masterEnabled === 'boolean' ? body.masterEnabled : true,
          JSON.stringify(body.audioSettings ?? {}),
          JSON.stringify(body.profileSchedules ?? {}),
          JSON.stringify(
            Array.isArray(body.customPresets) ? body.customPresets.slice(0, 60) : []
          ),
          JSON.stringify(
            Array.isArray(body.broadcastLog) ? body.broadcastLog.slice(0, 60) : []
          ),
          JSON.stringify(body.appearanceSettings ?? {}),
          JSON.stringify(body.syncConfig ?? {}),
        ]
      );

      const serverTime = await fetchServerNowIso();
      return jsonResponse(event, 200, {
        ok: true,
        serverTime,
        workspace: mapWorkspaceRow(upsertRes.rows[0]),
      });
    }

    return jsonResponse(event, 405, { ok: false, error: 'Method not allowed' });
  } catch (err) {
    return handleDbUnavailableOrError(event, err, configured);
  }
};
