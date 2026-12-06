import { Pool, type QueryResult, type QueryResultRow } from 'pg';
import { INIT_SCHEMA_STATEMENTS } from './schema';

let poolInstance: Pool | null = null;
let schemaInitialized = false;
let schemaInitPromise: Promise<void> | null = null;

export function isDbConfigured(): boolean {
  return Boolean(
    process.env.DB_HOST?.trim() &&
      process.env.DB_USER?.trim() &&
      process.env.DB_NAME?.trim()
  );
}

export function getPool(): Pool {
  if (!isDbConfigured()) {
    throw new Error(
      'Cloud SQL database environment variables (DB_HOST, DB_USER, DB_PASSWORD, DB_NAME) are not configured.'
    );
  }
  if (!poolInstance) {
    const portNum = Number(process.env.DB_PORT || '5432');
    poolInstance = new Pool({
      host: process.env.DB_HOST?.trim(),
      port: Number.isFinite(portNum) && portNum > 0 ? portNum : 5432,
      user: process.env.DB_USER?.trim(),
      password: process.env.DB_PASSWORD ?? '',
      database: process.env.DB_NAME?.trim(),
      ssl: {
        rejectUnauthorized: false,
      },
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 8000,
    });
  }
  return poolInstance;
}

export async function ensureSchema(): Promise<void> {
  if (schemaInitialized) return;
  if (!schemaInitPromise) {
    schemaInitPromise = (async () => {
      const pool = getPool();
      const client = await pool.connect();
      try {
        for (const ddl of INIT_SCHEMA_STATEMENTS) {
          await client.query(ddl);
        }
        schemaInitialized = true;
      } finally {
        client.release();
      }
    })().catch((err) => {
      schemaInitPromise = null;
      throw err;
    });
  }
  return schemaInitPromise;
}

export async function querySql<T extends QueryResultRow = Record<string, unknown>>(
  text: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  await ensureSchema();
  const pool = getPool();
  return pool.query<T>(text, params);
}

export async function fetchServerNowIso(): Promise<string> {
  const res = await querySql<{ now: Date }>('SELECT NOW() AS now');
  const val = res.rows[0]?.now;
  return val instanceof Date ? val.toISOString() : new Date().toISOString();
}
