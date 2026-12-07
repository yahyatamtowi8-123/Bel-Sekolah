import type { Handler } from '@netlify/functions';
import {
  fetchUpstreamTtsMpeg,
  sanitizeCloudTtsParams,
} from './_lib/ttsProxy';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export const handler: Handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: CORS_HEADERS,
      body: '',
    };
  }

  if (event.httpMethod !== 'GET') {
    return {
      statusCode: 405,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ ok: false, error: 'Method not allowed' }),
    };
  }

  const parsed = sanitizeCloudTtsParams(
    event.queryStringParameters?.tl,
    event.queryStringParameters?.q
  );
  if (!parsed) {
    return {
      statusCode: 400,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ ok: false, error: 'Parameter q tidak boleh kosong.' }),
    };
  }

  const audio = await fetchUpstreamTtsMpeg(parsed.tl, parsed.q);
  if (!audio) {
    return {
      statusCode: 502,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ ok: false, error: 'Layanan suara cloud sementara tidak tersedia.' }),
    };
  }

  return {
    statusCode: 200,
    isBase64Encoded: true,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': audio.contentType,
      'Cache-Control': 'public, max-age=86400',
    },
    body: Buffer.from(audio.bytes).toString('base64'),
  };
};
