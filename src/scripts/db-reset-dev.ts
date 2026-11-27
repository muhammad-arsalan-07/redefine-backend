import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const SAFE_IDENTIFIER = /^[A-Za-z0-9_]+$/;
const LOCAL_DATABASE_NAME = /(^|[-_])(dev|development|test|regression)($|[-_])/i;

export interface ResetTarget {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  url: string;
}

export interface ResetConnection {
  execute(sql: string): Promise<unknown>;
  end(): Promise<void>;
}

export interface ResetOptions {
  databaseUrl?: string;
  nodeEnv?: string;
  argv?: string[];
  connect?: (options: Record<string, unknown>) => Promise<ResetConnection>;
  runMigrations?: (target: ResetTarget) => Promise<void>;
  log?: (message: string) => void;
}

export function isDirectRun(metaUrl: string, argv1: string | undefined): boolean {
  return Boolean(argv1) && pathToFileURL(path.resolve(argv1!)).href === metaUrl;
}

/** Validates the local dev URL; raw credentials are never logged. */
export function parseResetTarget(
  value: string | undefined,
  nodeEnv = process.env.NODE_ENV ?? 'development',
): ResetTarget {
  if (!value) {
    throw new Error('DATABASE_URL is required to reset the local database');
  }
  if (nodeEnv === 'production') {
    throw new Error('db-reset-dev refuses to run in production');
  }

  const parsed = new URL(value);
  if (parsed.protocol !== 'mysql:') {
    throw new Error('DATABASE_URL must use the mysql:// protocol');
  }
  if (!LOCAL_HOSTS.has(parsed.hostname)) {
    throw new Error('db-reset-dev only accepts a local database host');
  }

  const database = decodeURIComponent(parsed.pathname.slice(1));
  if (!SAFE_IDENTIFIER.test(database)) {
    throw new Error('Database name contains unsupported characters');
  }
  if (!LOCAL_DATABASE_NAME.test(database)) {
    throw new Error('Database name must look like a development/test database');
  }

  return {
    host: parsed.hostname,
    port: Number.parseInt(parsed.port || '3306', 10),
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database,
    url: value,
  };
}

function connectionOptions(target: ResetTarget): Record<string, unknown> {
  return {
    host: target.host,
    port: target.port,
    user: target.user,
    password: target.password,
    allowPublicKeyRetrieval: true,
  };
}

async function defaultConnect(
  options: Record<string, unknown>,
): Promise<ResetConnection> {
  const mariadb = (await import('mariadb')).default;
  return (await mariadb.createConnection(options)) as unknown as ResetConnection;
}

async function defaultRunMigrations(target: ResetTarget): Promise<void> {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const backendDir = path.resolve(currentDir, '..', '..');
  const prismaCli = path.join(
    backendDir,
    'node_modules',
    'prisma',
    'build',
    'index.js',
  );

  const result = spawnSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
    cwd: backendDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      DATABASE_URL: target.url,
      SHADOW_DATABASE_URL: '',
    },
  });

  if (result.status !== 0) {
    throw new Error(
      `Prisma migrations failed with exit code ${result.status ?? 'unknown'}`,
    );
  }
}

/**
 * Drops and recreates one local development database, then re-applies every
 * reviewed Prisma migration. `--yes` and a local host are mandatory; no
 * production database can be reached through this script.
 */
export async function resetDevDatabase(options: ResetOptions = {}): Promise<ResetTarget> {
  const argv = options.argv ?? process.argv.slice(2);
  if (!argv.includes('--yes')) {
    throw new Error('db-reset-dev requires explicit confirmation via --yes');
  }

  const target = parseResetTarget(
    options.databaseUrl ?? process.env.DATABASE_URL,
    options.nodeEnv,
  );
  const log = options.log ?? console.log;
  const connect = options.connect ?? defaultConnect;
  const runMigrations = options.runMigrations ?? defaultRunMigrations;

  log(
    `[db-reset-dev] recreating local database ${target.database} on ${target.host}:${target.port}`,
  );

  const connection = await connect(connectionOptions(target));
  try {
    // The identifier is validated above; DDL cannot be parameterized.
    await connection.execute(`DROP DATABASE IF EXISTS \`${target.database}\``);
    await connection.execute(
      `CREATE DATABASE \`${target.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
  } finally {
    await connection.end();
  }

  await runMigrations(target);
  log(`[db-reset-dev] migrations applied to ${target.database}`);

  return target;
}

if (isDirectRun(import.meta.url, process.argv[1])) {
  try {
    await resetDevDatabase();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[db-reset-dev] refused: ${message}`);
    process.exitCode = 1;
  }
}
