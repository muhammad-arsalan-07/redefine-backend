/**
 * Thin wrapper that owns the local regression stack for the external frontend's
 * E2E suite. It delegates database setup, build, seed and server startup to the
 * existing regression helpers, generates per-run credentials, prints the four
 * fixed E2E_* values, and drops the disposable database on exit.
 *
 * All targets come from TEST_DATABASE_ADMIN_URL and are checked by the shared
 * local-only/test-database guards before any destructive operation.
 */
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mariadb from 'mariadb';

const BACKEND_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FRONTEND_URL = 'http://localhost:3100';
const ADMIN_EMAIL = 'e2e-admin@redefine.test';
const ADMIN_NAME = 'E2E Admin';

function parsePort(value) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`REGRESSION_BACKEND_PORT must be an integer from 1 to 65535`);
  }
  return port;
}

async function main() {
  const port = parsePort(process.env.REGRESSION_BACKEND_PORT ?? '4100');
  const database = `redefine_regression_${randomBytes(4).toString('hex')}`;
  const adminPassword = `E2e-${randomBytes(18).toString('base64url')}`;
  const jwtSecret = `admin-${randomBytes(48).toString('base64url')}`;
  const instituteJwtSecret = `institute-${randomBytes(48).toString('base64url')}`;

  // The application and the existing helpers read everything from process.env.
  Object.assign(process.env, {
    NODE_ENV: 'development',
    PORT: String(port),
    FRONTEND_ORIGINS: FRONTEND_URL,
    // The frontend regression suite sends unique X-Forwarded-For values to keep
    // rate-limit buckets isolated; trust the single Next.js proxy hop.
    TRUST_PROXY_HOPS: process.env.TRUST_PROXY_HOPS ?? '1',
    COOKIE_SECURE: 'false',
    DATABASE_URL: '',
    SHADOW_DATABASE_URL: '',
    JWT_SECRET: jwtSecret,
    INSTITUTE_JWT_SECRET: instituteJwtSecret,
    SEED_ADMIN_EMAIL: ADMIN_EMAIL,
    SEED_ADMIN_NAME: ADMIN_NAME,
    SEED_ADMIN_PASSWORD: adminPassword,
    REGRESSION_DB_NAME: database,
    REGRESSION_SQL_ADMIN_URL: process.env.TEST_DATABASE_ADMIN_URL ?? '',
  });

  // Import after REGRESSION_DB_NAME is set: regression-sql-env reads it once.
  const { parseAdminUrl, resolveRegressionSqlTarget } = await import(
    './regression-sql-env.mjs'
  );
  const adminUrl = process.env.TEST_DATABASE_ADMIN_URL;
  if (!adminUrl) {
    throw new Error('TEST_DATABASE_ADMIN_URL is required for regression:stack');
  }
  parseAdminUrl(adminUrl, 'TEST_DATABASE_ADMIN_URL');
  const target = resolveRegressionSqlTarget();

  console.log(`[regression] disposable database ${target.database} on ${target.host}:${target.port}`);
  console.log('[regression] frontend E2E values for this run:');
  console.log(`E2E_BACKEND_URL=http://localhost:${port}`);
  console.log(`E2E_FRONTEND_URL=${FRONTEND_URL}`);
  console.log(`E2E_ADMIN_EMAIL=${ADMIN_EMAIL}`);
  console.log(`E2E_ADMIN_PASSWORD=${adminPassword}`);
  console.log('[regression] press Ctrl+C to stop the stack and drop the database');

  const child = spawn(
    process.execPath,
    [path.join(BACKEND_DIR, 'scripts', 'start-regression-backend.mjs'), '--yes'],
    {
      cwd: BACKEND_DIR,
      stdio: 'inherit',
      env: process.env,
    },
  );

  let shuttingDown = false;

  async function cleanup() {
    const result = spawnSync(
      process.execPath,
      [path.join(BACKEND_DIR, 'scripts', 'regression-cleanup.mjs'), '--yes'],
      {
        cwd: BACKEND_DIR,
        stdio: 'inherit',
        env: process.env,
      },
    );
    if (result.status !== 0) {
      console.warn('[regression] row-level cleanup was skipped or failed; dropping the database anyway');
    }

    const connection = await mariadb.createConnection({
      host: target.host,
      port: target.port,
      user: target.user,
      password: target.password,
      allowPublicKeyRetrieval: true,
    });
    try {
      // The identifier was validated by resolveRegressionSqlTarget.
      await connection.execute(`DROP DATABASE IF EXISTS \`${target.database}\``);
      console.log(`[regression] dropped disposable database ${target.database}`);
    } finally {
      await connection.end();
    }
  }

  async function shutdown(code) {
    if (shuttingDown) return;
    shuttingDown = true;
    try {
      await cleanup();
    } catch (error) {
      console.error(
        `[regression] cleanup failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    process.exit(code);
  }

  function onSignal(signal) {
    if (child.exitCode === null) child.kill(signal);
    void shutdown(signal === 'SIGINT' ? 130 : 143);
  }

  child.on('error', (error) => {
    console.error(`[regression] failed to start backend helper: ${error.message}`);
    void shutdown(1);
  });
  child.on('exit', (code) => {
    void shutdown(code ?? 0);
  });

  process.once('SIGINT', () => onSignal('SIGINT'));
  process.once('SIGTERM', () => onSignal('SIGTERM'));
}

try {
  await main();
} catch (error) {
  console.error(
    `[regression] stack refused: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
