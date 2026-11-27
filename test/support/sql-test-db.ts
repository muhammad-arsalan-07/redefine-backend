import 'dotenv/config';
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
import mariadb from 'mariadb';

const execFileAsync = promisify(execFile);

export interface SqlAdminTarget {
  label: string;
  url: string;
}

export interface SqlTestDatabase {
  name: string;
  url: string;
  cleanup(): Promise<void>;
}

/**
 * Returns only local test-admin URLs. Values are never printed by the tests.
 * An explicit environment is accepted so target mapping can be regression-tested
 * without opening a database connection.
 */
export function sqlAdminTargets(
  env: NodeJS.ProcessEnv = process.env,
): SqlAdminTarget[] {
  const target = env.SQL_TEST_TARGET ?? 'mysql';
  const candidates: Record<string, SqlAdminTarget[]> = {
    mysql: [{ label: 'mysql-8.0', url: env.TEST_DATABASE_ADMIN_URL ?? '' }],
    'mysql-8.0': [
      { label: 'mysql-8.0', url: env.TEST_DATABASE_ADMIN_URL ?? '' },
    ],
    'mysql-8.4': [
      { label: 'mysql-8.4', url: env.TEST_MYSQL_84_ADMIN_URL ?? '' },
    ],
    mariadb: [
      {
        label: 'mariadb-10.11',
        url: env.TEST_MARIADB_1011_ADMIN_URL ?? '',
      },
      {
        label: 'mariadb-11.4',
        url: env.TEST_MARIADB_114_ADMIN_URL ?? '',
      },
    ],
    'mariadb-10.11': [
      {
        label: 'mariadb-10.11',
        url: env.TEST_MARIADB_1011_ADMIN_URL ?? '',
      },
    ],
    'mariadb-11.4': [
      {
        label: 'mariadb-11.4',
        url: env.TEST_MARIADB_114_ADMIN_URL ?? '',
      },
    ],
  };

  const selected = candidates[target];
  if (!selected) {
    throw new Error(
      `Unknown SQL_TEST_TARGET "${target}". Expected one of ${Object.keys(candidates).join(', ')}`,
    );
  }

  const configured = selected.filter((candidate) => candidate.url.length > 0);
  if (configured.length === 0) {
    throw new Error(
      `No SQL test-admin URL configured for target "${target}" (see .env.example)`,
    );
  }

  return configured;
}

function connectAdmin(adminUrl: string) {
  const parsed = new URL(adminUrl);
  return mariadb.createConnection({
    host: parsed.hostname,
    port: Number.parseInt(parsed.port || '3306', 10),
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: decodeURIComponent(parsed.pathname.slice(1)),
    allowPublicKeyRetrieval: true,
  });
}

export function testDatabaseUrl(adminUrl: string, databaseName: string): string {
  const url = new URL(adminUrl);
  url.pathname = `/${databaseName}`;
  url.search = '';
  url.hash = '';
  return url.toString();
}

/**
 * Creates a uniquely named redefine_test_% database, deploys the reviewed
 * migrations to it, and returns a cleanup handle. Database names are generated
 * locally, so the only interpolated identifiers are not user input.
 */
export async function createSqlTestDatabase(
  adminUrl: string,
  label: string,
): Promise<SqlTestDatabase> {
  const suffix = randomBytes(6).toString('hex');
  const name = `redefine_test_${label.replace(/[^a-z0-9.]/gi, '_')}_${suffix}`.replace(
    /\./g,
    '_',
  );
  const url = testDatabaseUrl(adminUrl, name);

  const createConnection = await connectAdmin(adminUrl);
  try {
    await createConnection.query(
      `CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
  } finally {
    await createConnection.end();
  }

  try {
    await execFileAsync(
      process.execPath,
      ['./node_modules/prisma/build/index.js', 'migrate', 'deploy'],
      {
        cwd: process.cwd(),
        env: {
          ...process.env,
          DATABASE_URL: url,
          SHADOW_DATABASE_URL: '',
        },
      },
    );
  } catch (error) {
    await dropDatabase(adminUrl, name);
    throw error;
  }

  return {
    name,
    url,
    cleanup: () => dropDatabase(adminUrl, name),
  };
}

async function dropDatabase(adminUrl: string, name: string): Promise<void> {
  const connection = await connectAdmin(adminUrl);
  try {
    await connection.query(`DROP DATABASE IF EXISTS \`${name}\``);
  } finally {
    await connection.end();
  }
}
