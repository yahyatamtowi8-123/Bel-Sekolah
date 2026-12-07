import type { Handler } from '@netlify/functions';
import {
  authenticateRequest,
  handleDbUnavailableOrError,
  handlePreflight,
  jsonResponse,
} from './_lib/auth';
import { fetchServerNowIso, isDbConfigured, querySql } from './_lib/db';
import {
  mapActivityRow,
  mapGlobalSettingsRow,
  mapSchoolAccountRow,
  mapSupportMessageRow,
  mapWorkspaceRow,
  parseSinceParam,
} from './_lib/syncHelpers';

export const handler: Handler = async (event) => {
  const preflight = handlePreflight(event);
  if (preflight) return preflight;

  if (event.httpMethod !== 'GET') {
    return jsonResponse(event, 405, {
      ok: false,
      error: 'Method not allowed. Gunakan GET untuk menarik data sinkronisasi.',
    });
  }

  const configured = isDbConfigured();
  if (!configured) {
    return jsonResponse(event, 200, {
      ok: false,
      configured: false,
      unconfigured: true,
      fallbackMode: 'firestore_cloud',
      incremental: false,
      serverTime: null,
      globalSettings: null,
      accounts: [],
      activities: [],
      supportMessages: [],
      workspace: null,
    });
  }

  try {
    const authCtx = await authenticateRequest(event);
    const sinceDate = parseSinceParam(event.queryStringParameters?.since);
    const serverTime = await fetchServerNowIso();

    const globalRes = sinceDate
      ? await querySql(
          `SELECT * FROM app_global_settings WHERE id = 'global' AND updated_at > $1 LIMIT 1`,
          [sinceDate.toISOString()]
        )
      : await querySql(
          `SELECT * FROM app_global_settings WHERE id = 'global' LIMIT 1`
        );

    const globalSettings =
      globalRes.rows.length > 0
        ? mapGlobalSettingsRow(globalRes.rows[0])
        : null;

    if (authCtx.isMasterAdmin) {
      const [accountsRes, activitiesRes, supportRes, workspacesRes] =
        await Promise.all([
          sinceDate
            ? querySql(
                `SELECT * FROM school_accounts WHERE updated_at > $1 ORDER BY created_at DESC LIMIT 300`,
                [sinceDate.toISOString()]
              )
            : querySql(
                `SELECT * FROM school_accounts ORDER BY created_at DESC LIMIT 300`
              ),
          sinceDate
            ? querySql(
                `SELECT * FROM school_activities WHERE updated_at > $1 ORDER BY event_timestamp DESC LIMIT 200`,
                [sinceDate.toISOString()]
              )
            : querySql(
                `SELECT * FROM school_activities ORDER BY event_timestamp DESC LIMIT 200`
              ),
          sinceDate
            ? querySql(
                `SELECT * FROM support_messages WHERE updated_at > $1 ORDER BY created_at ASC LIMIT 400`,
                [sinceDate.toISOString()]
              )
            : querySql(
                `SELECT * FROM support_messages ORDER BY created_at ASC LIMIT 400`
              ),
          sinceDate
            ? querySql(
                `SELECT * FROM school_workspaces WHERE school_id = 'master' AND updated_at > $1 LIMIT 1`,
                [sinceDate.toISOString()]
              )
            : querySql(
                `SELECT * FROM school_workspaces WHERE school_id = 'master' LIMIT 1`
              ),
        ]);

      return jsonResponse(event, 200, {
        ok: true,
        scope: 'master_admin',
        incremental: Boolean(sinceDate),
        serverTime,
        globalSettings,
        accounts: accountsRes.rows.map((r) => mapSchoolAccountRow(r)),
        activities: activitiesRes.rows.map((r) => mapActivityRow(r)),
        supportMessages: supportRes.rows.map((r) => mapSupportMessageRow(r)),
        workspace:
          workspacesRes.rows.length > 0
            ? mapWorkspaceRow(workspacesRes.rows[0])
            : null,
      });
    }

    if (authCtx.schoolSession) {
      const schoolId = authCtx.schoolSession.schoolId;
      const [accountRes, activitiesRes, supportRes, workspaceRes] =
        await Promise.all([
          sinceDate
            ? querySql(
                `SELECT * FROM school_accounts WHERE id = $1 AND updated_at > $2 LIMIT 1`,
                [schoolId, sinceDate.toISOString()]
              )
            : querySql(`SELECT * FROM school_accounts WHERE id = $1 LIMIT 1`, [
                schoolId,
              ]),
          sinceDate
            ? querySql(
                `SELECT * FROM school_activities WHERE school_id = $1 AND updated_at > $2 ORDER BY event_timestamp DESC LIMIT 120`,
                [schoolId, sinceDate.toISOString()]
              )
            : querySql(
                `SELECT * FROM school_activities WHERE school_id = $1 ORDER BY event_timestamp DESC LIMIT 120`,
                [schoolId]
              ),
          sinceDate
            ? querySql(
                `SELECT * FROM support_messages WHERE school_id = $1 AND updated_at > $2 ORDER BY created_at ASC LIMIT 200`,
                [schoolId, sinceDate.toISOString()]
              )
            : querySql(
                `SELECT * FROM support_messages WHERE school_id = $1 ORDER BY created_at ASC LIMIT 200`,
                [schoolId]
              ),
          sinceDate
            ? querySql(
                `SELECT * FROM school_workspaces WHERE school_id = $1 AND updated_at > $2 LIMIT 1`,
                [schoolId, sinceDate.toISOString()]
              )
            : querySql(
                `SELECT * FROM school_workspaces WHERE school_id = $1 LIMIT 1`,
                [schoolId]
              ),
        ]);

      return jsonResponse(event, 200, {
        ok: true,
        scope: 'school_admin',
        incremental: Boolean(sinceDate),
        serverTime,
        globalSettings,
        accounts: accountRes.rows.map((r) => mapSchoolAccountRow(r)),
        activities: activitiesRes.rows.map((r) => mapActivityRow(r)),
        supportMessages: supportRes.rows.map((r) => mapSupportMessageRow(r)),
        workspace:
          workspaceRes.rows.length > 0
            ? mapWorkspaceRow(workspaceRes.rows[0])
            : null,
      });
    }

    return jsonResponse(event, 200, {
      ok: true,
      scope: 'public',
      incremental: Boolean(sinceDate),
      serverTime,
      globalSettings,
      accounts: [],
      activities: [],
      supportMessages: [],
      workspace: null,
    });
  } catch (err) {
    return handleDbUnavailableOrError(event, err, configured);
  }
};
