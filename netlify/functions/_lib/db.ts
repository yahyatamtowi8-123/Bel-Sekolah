import { Pool, type QueryResult, type QueryResultRow } from 'pg';
import { resolvePgPoolConfig } from './dbConfig';
import { INIT_SCHEMA_STATEMENTS } from './schema';

let poolInstance: Pool | null = null;
let schemaInitialized = false;
let schemaInitPromise: Promise<void> | null = null;

export function isDbConfigured(): boolean {
  return resolvePgPoolConfig(process.env) !== null;
}

export function getPool(): Pool {
  const resolved = resolvePgPoolConfig(process.env);
  if (!resolved) {
    throw new Error(
      'PostgreSQL/Cloud SQL belum dikonfigurasi pada environment variables (NETLIFY_DATABASE_URL / DATABASE_URL / DB_HOST).'
    );
  }
  if (!poolInstance) {
    poolInstance = new Pool(resolved.poolConfig);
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
