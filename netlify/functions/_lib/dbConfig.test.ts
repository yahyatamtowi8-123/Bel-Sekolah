import { randomUUID } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { getDbConfigSource, resolvePgPoolConfig } from './dbConfig';

test('resolvePgPoolConfig auto-detects NETLIFY_DATABASE_URL and DATABASE_URL without DB_HOST', () => {
  const remoteUrl = new URL('postgresql://db.example.test:6543/fixture_db');
  const fixturePassword = `${randomUUID()}@`;
  remoteUrl.username = 'fixture_user';
  remoteUrl.password = fixturePassword;
  const netlifyResolved = resolvePgPoolConfig({
    NETLIFY_DATABASE_URL: remoteUrl.href,
  });
  assert.ok(netlifyResolved);
  assert.equal(netlifyResolved.source, 'NETLIFY_DATABASE_URL');
  assert.equal(netlifyResolved.poolConfig.host, 'db.example.test');
  assert.equal(netlifyResolved.poolConfig.port, 6543);
  assert.equal(netlifyResolved.poolConfig.user, 'fixture_user');
  assert.equal(netlifyResolved.poolConfig.password === fixturePassword, true);
  assert.equal(netlifyResolved.poolConfig.database, 'fixture_db');
  assert.deepEqual(netlifyResolved.poolConfig.ssl, {
    rejectUnauthorized: false,
  });

  const dbUrlResolved = resolvePgPoolConfig({
    DATABASE_URL: 'postgresql://fixture_user@localhost/fixture_db',
  });
  assert.ok(dbUrlResolved);
  assert.equal(dbUrlResolved.source, 'DATABASE_URL');
  assert.equal(dbUrlResolved.poolConfig.host, 'localhost');
  assert.equal(dbUrlResolved.poolConfig.database, 'fixture_db');
  assert.equal(dbUrlResolved.poolConfig.port, 5432);
});

test('resolvePgPoolConfig supports Cloud SQL Unix sockets and discrete SQL_/PG/DB_ vars', () => {
  const unixUrl = resolvePgPoolConfig({
    DATABASE_URL:
      'postgresql://fixture_user@/fixture_db?host=/cloudsql/fixture-project:fixture-region:fixture-instance',
  });
  assert.ok(unixUrl);
  assert.equal(
    unixUrl.poolConfig.host,
    '/cloudsql/fixture-project:fixture-region:fixture-instance'
  );
  assert.equal(unixUrl.poolConfig.database, 'fixture_db');
  assert.equal(unixUrl.poolConfig.ssl, undefined);

  const sqlDiscrete = resolvePgPoolConfig({
    SQL_HOST: 'db.example.test',
    SQL_PORT: '5433',
    SQL_USER: 'fixture_user',
    SQL_DB_NAME: 'fixture_db',
  });
  assert.ok(sqlDiscrete);
  assert.equal(sqlDiscrete.source, 'SQL_HOST');
  assert.equal(sqlDiscrete.poolConfig.port, 5433);
  assert.equal(sqlDiscrete.poolConfig.database, 'fixture_db');

  const pgDiscrete = resolvePgPoolConfig({
    PGHOST: 'db.example.test',
    PGUSER: 'fixture_user',
    PGDATABASE: 'fixture_db',
  });
  assert.ok(pgDiscrete);
  assert.equal(pgDiscrete.source, 'PGHOST');
  assert.equal(pgDiscrete.poolConfig.user, 'fixture_user');

  assert.equal(resolvePgPoolConfig({}), null);
  assert.equal(getDbConfigSource({}), null);
});
