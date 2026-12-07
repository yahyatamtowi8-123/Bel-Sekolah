import type { PoolConfig } from 'pg';

export type PgEnvMap = Record<string, string | undefined>;

export interface ResolvedPgConfig {
  source: string;
  poolConfig: PoolConfig;
}

const CONNECTION_URL_KEYS = [
  'NETLIFY_DATABASE_URL',
  'DATABASE_URL',
  'NETLIFY_DATABASE_URL_UNPOOLED',
  'POSTGRES_URL',
  'POSTGRES_PRISMA_URL',
  'CLOUD_SQL_URL',
  'PG_CONNECTION_STRING',
] as const;

function cleanStr(value: string | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

function parsePort(raw: string | undefined, fallback = 5432): number {
  const num = Number(raw || String(fallback));
  return Number.isFinite(num) && num > 0 && num <= 65535 ? Math.round(num) : fallback;
}

function isLocalHostname(host: string): boolean {
  const lower = host.toLowerCase();
  return lower === 'localhost' || lower === '127.0.0.1' || lower === '::1';
}

function parsePostgresUrlToConfig(
  rawUrl: string,
  sourceKey: string
): ResolvedPgConfig | null {
  const trimmed = cleanStr(rawUrl);
  if (!trimmed) return null;
  if (!/^postgres(ql)?:\/\//i.test(trimmed)) return null;

  try {
    // Handle Unix socket shorthand URLs like postgresql://user:pass@/dbname?host=/cloudsql/proj:reg:inst
    const normalizedForUrl = trimmed.replace(
      /^(postgres(?:ql)?:\/\/[^/@]*@)\/([^?]*)/i,
      '$1localhost/$2'
    );
    const parsed = new URL(normalizedForUrl);
    const hadEmptyHostname = /^(postgres(?:ql)?:\/\/[^/@]*@)\//i.test(trimmed);

    const queryHost = cleanStr(parsed.searchParams.get('host') ?? undefined);
    const host = queryHost || (hadEmptyHostname ? '' : cleanStr(parsed.hostname));
    const database = cleanStr(decodeURIComponent(parsed.pathname.replace(/^\/+/, '')));
    const user = cleanStr(decodeURIComponent(parsed.username));
    const password = parsed.password ? decodeURIComponent(parsed.password) : '';

    if (!host || !database || !user) return null;

    const sslMode = cleanStr(parsed.searchParams.get('sslmode') ?? undefined).toLowerCase();
    const isUnixSocket = host.startsWith('/');
    const ssl =
      isUnixSocket || sslMode === 'disable' || isLocalHostname(host)
        ? undefined
        : { rejectUnauthorized: false };

    return {
      source: sourceKey,
      poolConfig: {
        host,
        port: isUnixSocket ? undefined : parsePort(parsed.port),
        user,
        password,
        database,
        ...(ssl ? { ssl } : {}),
        max: 5,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 8000,
      },
    };
  } catch {
    return null;
  }
}

export function resolvePgPoolConfig(
  env: PgEnvMap = process.env
): ResolvedPgConfig | null {
  // 1. Check standard URL environment variables (Netlify Neon/Postgres, Cloud SQL URL, etc.)
  for (const key of CONNECTION_URL_KEYS) {
    const candidate = env[key];
    if (candidate) {
      const resolved = parsePostgresUrlToConfig(candidate, key);
      if (resolved) return resolved;
    }
  }

  // 2. Check explicit DB_* discrete variables
  const dbHost = cleanStr(env.DB_HOST);
  const dbUser = cleanStr(env.DB_USER);
  const dbName = cleanStr(env.DB_NAME);
  if (dbHost && dbUser && dbName) {
    const isUnixSocket = dbHost.startsWith('/');
    return {
      source: 'DB_HOST',
      poolConfig: {
        host: dbHost,
        port: isUnixSocket ? undefined : parsePort(env.DB_PORT),
        user: dbUser,
        password: env.DB_PASSWORD ?? '',
        database: dbName,
        ...(!isUnixSocket && !isLocalHostname(dbHost)
          ? { ssl: { rejectUnauthorized: false } }
          : {}),
        max: 5,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 8000,
      },
    };
  }

  // 3. Check Cloud SQL / App Hosting SQL_* discrete variables
  const sqlHost = cleanStr(env.SQL_HOST);
  const sqlUser = cleanStr(env.SQL_USER || env.DB_USER);
  const sqlDb = cleanStr(env.SQL_DB_NAME || env.SQL_DATABASE || env.DB_NAME);
  if (sqlHost && sqlUser && sqlDb) {
    const isUnixSocket = sqlHost.startsWith('/');
    return {
      source: 'SQL_HOST',
      poolConfig: {
        host: sqlHost,
        port: isUnixSocket ? undefined : parsePort(env.SQL_PORT || env.DB_PORT),
        user: sqlUser,
        password: env.SQL_PASSWORD ?? env.DB_PASSWORD ?? '',
        database: sqlDb,
        ...(!isUnixSocket && !isLocalHostname(sqlHost)
          ? { ssl: { rejectUnauthorized: false } }
          : {}),
        max: 5,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 8000,
      },
    };
  }

  // 4. Check Cloud SQL Unix socket via CLOUD_SQL_CONNECTION_NAME / INSTANCE_CONNECTION_NAME
  const instanceName = cleanStr(
    env.CLOUD_SQL_CONNECTION_NAME || env.INSTANCE_CONNECTION_NAME
  );
  if (instanceName && (sqlUser || dbUser) && (sqlDb || dbName)) {
    return {
      source: 'CLOUD_SQL_CONNECTION_NAME',
      poolConfig: {
        host: instanceName.startsWith('/')
          ? instanceName
          : `/cloudsql/${instanceName}`,
        user: sqlUser || dbUser,
        password: env.SQL_PASSWORD ?? env.DB_PASSWORD ?? env.PGPASSWORD ?? '',
        database: sqlDb || dbName,
        max: 5,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 8000,
      },
    };
  }

  // 5. Check standard libpq PG* environment variables
  const pgHost = cleanStr(env.PGHOST);
  const pgUser = cleanStr(env.PGUSER);
  const pgDb = cleanStr(env.PGDATABASE);
  if (pgHost && pgUser && pgDb) {
    const isUnixSocket = pgHost.startsWith('/');
    return {
      source: 'PGHOST',
      poolConfig: {
        host: pgHost,
        port: isUnixSocket ? undefined : parsePort(env.PGPORT),
        user: pgUser,
        password: env.PGPASSWORD ?? '',
        database: pgDb,
        ...(!isUnixSocket && !isLocalHostname(pgHost)
          ? { ssl: { rejectUnauthorized: false } }
          : {}),
        max: 5,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 8000,
      },
    };
  }

  return null;
}

export function getDbConfigSource(env: PgEnvMap = process.env): string | null {
  return resolvePgPoolConfig(env)?.source ?? null;
}
