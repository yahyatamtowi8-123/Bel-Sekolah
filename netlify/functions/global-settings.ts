import type { Handler } from '@netlify/functions';
import type { GlobalAppSettings } from '../../src/types/bell';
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
  mapGlobalSettingsRow,
  parseSinceParam,
} from './_lib/syncHelpers';

export const handler: Handler = async (event) => {
  const preflight = handlePreflight(event);
  if (preflight) return preflight;

  const configured = isDbConfigured();
  if (!configured) {
    return handleDbUnavailableOrError(event, new Error('DB unconfigured'), false);
  }

  try {
    if (event.httpMethod === 'GET') {
      const sinceDate = parseSinceParam(event.queryStringParameters?.since);
      const serverTime = await fetchServerNowIso();
      const res = sinceDate
        ? await querySql(
            `SELECT * FROM app_global_settings WHERE id = 'global' AND updated_at > $1 LIMIT 1`,
            [sinceDate.toISOString()]
          )
        : await querySql(
            `SELECT * FROM app_global_settings WHERE id = 'global' LIMIT 1`
          );

      return jsonResponse(event, 200, {
        ok: true,
        serverTime,
        settings: res.rows.length > 0 ? mapGlobalSettingsRow(res.rows[0]) : null,
      });
    }

    if (event.httpMethod === 'POST' || event.httpMethod === 'PUT') {
      const authCtx = await authenticateRequest(event);
      if (!authCtx.isMasterAdmin) {
        return jsonResponse(event, 403, {
          ok: false,
          error: 'Hanya Master Admin terverifikasi yang dapat mengubah pengaturan global.',
        });
      }

      const body = parseJsonBody<Partial<GlobalAppSettings>>(event);
      if (!body) {
        return jsonResponse(event, 400, {
          ok: false,
          error: 'Payload JSON tidak valid.',
        });
      }

      const safeLogo =
        typeof body.masterLogoDataUrl === 'string' &&
        body.masterLogoDataUrl.length <= 200000
          ? body.masterLogoDataUrl
          : null;
      const safeOpeningPreset = clampStr(
        body.openingSoundPreset || 'westminster',
        40
      ) || 'westminster';
      const safeOpeningData =
        typeof body.openingSoundDataUrl === 'string' &&
        body.openingSoundDataUrl.length <= 700000
          ? body.openingSoundDataUrl
          : null;
      const safeOpeningName =
        typeof body.openingSoundName === 'string'
          ? clampStr(body.openingSoundName, 160)
          : null;
      const safeBilling =
        body.proBillingSettings && typeof body.proBillingSettings === 'object'
          ? body.proBillingSettings
          : {};

      const upsertRes = await querySql(
        `INSERT INTO app_global_settings (
          id,
          show_author_credit,
          master_logo_data_url,
          opening_sound_preset,
          opening_sound_data_url,
          opening_sound_name,
          apps_script_url,
          spreadsheet_url,
          pro_billing_settings,
          developer_whatsapp_number,
          updated_by,
          updated_at
        ) VALUES (
          'global', $1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
          show_author_credit = EXCLUDED.show_author_credit,
          master_logo_data_url = EXCLUDED.master_logo_data_url,
          opening_sound_preset = EXCLUDED.opening_sound_preset,
          opening_sound_data_url = EXCLUDED.opening_sound_data_url,
          opening_sound_name = EXCLUDED.opening_sound_name,
          apps_script_url = EXCLUDED.apps_script_url,
          spreadsheet_url = EXCLUDED.spreadsheet_url,
          pro_billing_settings = EXCLUDED.pro_billing_settings,
          developer_whatsapp_number = EXCLUDED.developer_whatsapp_number,
          updated_by = EXCLUDED.updated_by,
          updated_at = NOW()
        RETURNING *`,
        [
          typeof body.showAuthorCredit === 'boolean'
            ? body.showAuthorCredit
            : true,
          safeLogo,
          safeOpeningPreset,
          safeOpeningData,
          safeOpeningName,
          clampStr(body.appsScriptUrl ?? '', 400),
          clampStr(body.spreadsheetUrl ?? '', 400),
          JSON.stringify(safeBilling),
          clampStr(body.developerWhatsappNumber ?? '', 32),
          clampStr(authCtx.firebaseEmail || 'master_admin', 160),
        ]
      );

      const serverTime = await fetchServerNowIso();
      return jsonResponse(event, 200, {
        ok: true,
        serverTime,
        settings: mapGlobalSettingsRow(upsertRes.rows[0]),
      });
    }

    return jsonResponse(event, 405, { ok: false, error: 'Method not allowed' });
  } catch (err) {
    return handleDbUnavailableOrError(event, err, configured);
  }
};
