/**
 * Shared local-SQL target resolution for the regression helpers.
 *
 * Credentials come only from REGRESSION_SQL_ADMIN_URL or the existing local
 * TEST_*_ADMIN_URL variables in .env at this repository's root. No credential
 * is hardcoded and no value is logged by the helpers that import this module.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';

const SCRIPTS_DIR = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_DIR = path.resolve(SCRIPTS_DIR, '..');

config({ path: path.join(BACKEND_DIR, '.env') });

export const REGRESSION_DATABASE =
  process.env.REGRESSION_DB_NAME ?? 'redefine_regression';

const ADMIN_URL_VARS = [
  'REGRESSION_SQL_ADMIN_URL',
  'TEST_DATABASE_ADMIN_URL',
  'TEST_MARIADB_1011_ADMIN_URL',
  'TEST_MARIADB_114_ADMIN_URL',
];

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const SAFE_IDENTIFIER = /^[A-Za-z0-9_]+$/;
const TEST_DATABASE_NAME = /(^|[-_])test($|[-_])|regression/i;

export function backendDir() {
  return BACKEND_DIR;
}

export function prismaCliPath() {
  return path.join(BACKEND_DIR, 'node_modules', 'prisma', 'build', 'index.js');
}

export function parseAdminUrl(value, source) {
  const parsed = new URL(value);
  if (parsed.protocol !== 'mysql:') {
    throw new Error(`${source} must be a mysql:// URL`);
  }
  if (!LOCAL_HOSTS.has(parsed.hostname)) {
    throw new Error(`${source} must point to a local database host`);
  }
  if (!parsed.username || !parsed.password) {
    throw new Error(`${source} must include local admin credentials`);
  }
  return parsed;
}

export function findRegressionAdminUrl() {
  for (const name of ADMIN_URL_VARS) {
    const value = process.env[name];
    if (value) {
      return { value, source: name };
    }
  }

  throw new Error(
    `Set one of ${ADMIN_URL_VARS.join(', ')} to a local SQL admin URL`,
  );
}

export function buildRegressionDatabaseUrl(adminUrl, database = REGRESSION_DATABASE) {
  if (!SAFE_IDENTIFIER.test(database) || !TEST_DATABASE_NAME.test(database)) {
    throw new Error(
      'Regression database name must be a safe identifier containing "test" or "regression"',
    );
  }

  const parsed = parseAdminUrl(adminUrl, 'SQL admin URL');
  parsed.pathname = `/${database}`;
  parsed.hash = '';
  return parsed.toString();
}

/**
 * Resolves the disposable regression database target. Every destructive helper
 * calls this with `requireConfirmation: true`; that check happens before any
 * connection is opened.
 */
export function resolveRegressionSqlTarget({
  requireConfirmation = false,
  argv = process.argv.slice(2),
} = {}) {
  if (requireConfirmation && !argv.includes('--yes')) {
    throw new Error('Regression SQL helpers require explicit --yes confirmation');
  }

  const { value: adminUrl, source } = findRegressionAdminUrl();
  const admin = parseAdminUrl(adminUrl, source);
  const database = REGRESSION_DATABASE;

  if (!SAFE_IDENTIFIER.test(database) || !TEST_DATABASE_NAME.test(database)) {
    throw new Error(
      'Regression database name must be a safe identifier containing "test" or "regression"',
    );
  }

  return {
    adminUrl,
    source,
    host: admin.hostname,
    port: Number.parseInt(admin.port || '3306', 10),
    user: decodeURIComponent(admin.username),
    password: decodeURIComponent(admin.password),
    database,
    databaseUrl: buildRegressionDatabaseUrl(adminUrl, database),
  };
}
