import test from 'node:test';
import assert from 'node:assert/strict';
import { getDbConfigSource, resolvePgPoolConfig } from './dbConfig';

test('resolvePgPoolConfig auto-detects NETLIFY_DATABASE_URL and DATABASE_URL without DB_HOST', () => {
  const netlifyResolved = resolvePgPoolConfig({
    NETLIFY_DATABASE_URL:
      'postgresql://neondb_owner:secret%231@ep-cool-leaf.ap-southeast-1.aws.neon.tech:5432/neondb?sslmode=require',
  });
  assert.ok(netlifyResolved);
  assert.equal(netlifyResolved.source, 'NETLIFY_DATABASE_URL');
  assert.equal(
    netlifyResolved.poolConfig.host,
    'ep-cool-leaf.ap-southeast-1.aws.neon.tech'
  );
  assert.equal(netlifyResolved.poolConfig.port, 5432);
  assert.equal(netlifyResolved.poolConfig.user, 'neondb_owner');
  assert.equal(netlifyResolved.poolConfig.password, 'secret#1');
  assert.equal(netlifyResolved.poolConfig.database, 'neondb');
  assert.deepEqual(netlifyResolved.poolConfig.ssl, {
    rejectUnauthorized: false,
  });

  const dbUrlResolved = resolvePgPoolConfig({
    DATABASE_URL: 'postgres://pguser:pgpass@34.80.10.5/school_bell',
  });
  assert.ok(dbUrlResolved);
  assert.equal(dbUrlResolved.source, 'DATABASE_URL');
  assert.equal(dbUrlResolved.poolConfig.host, '34.80.10.5');
  assert.equal(dbUrlResolved.poolConfig.database, 'school_bell');
  assert.equal(dbUrlResolved.poolConfig.port, 5432);
});

test('resolvePgPoolConfig supports Cloud SQL Unix sockets and discrete SQL_/PG/DB_ vars', () => {
  const unixUrl = resolvePgPoolConfig({
    DATABASE_URL:
      'postgresql://bell_admin:pw@/bell_db?host=/cloudsql/vital-oasis-xg33w:asia-east1:bel-sekolah',
  });
  assert.ok(unixUrl);
  assert.equal(
    unixUrl.poolConfig.host,
    '/cloudsql/vital-oasis-xg33w:asia-east1:bel-sekolah'
  );
  assert.equal(unixUrl.poolConfig.database, 'bell_db');
  assert.equal(unixUrl.poolConfig.ssl, undefined);

  const sqlDiscrete = resolvePgPoolConfig({
    SQL_HOST: '35.194.10.2',
    SQL_PORT: '5433',
    SQL_USER: 'app_user',
    SQL_PASSWORD: 'pw',
    SQL_DB_NAME: 'school_db',
  });
  assert.ok(sqlDiscrete);
  assert.equal(sqlDiscrete.source, 'SQL_HOST');
  assert.equal(sqlDiscrete.poolConfig.port, 5433);
  assert.equal(sqlDiscrete.poolConfig.database, 'school_db');

  const pgDiscrete = resolvePgPoolConfig({
    PGHOST: '10.0.0.5',
    PGUSER: 'postgres',
    PGDATABASE: 'appdb',
  });
  assert.ok(pgDiscrete);
  assert.equal(pgDiscrete.source, 'PGHOST');
  assert.equal(pgDiscrete.poolConfig.user, 'postgres');

  assert.equal(resolvePgPoolConfig({}), null);
  assert.equal(getDbConfigSource({}), null);
});
