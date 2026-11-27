/**
 * Recreates the disposable regression database and applies reviewed Prisma
 * migrations. This is a local test helper only: it never imports app code and
 * refuses any target that is not local or lacks explicit --yes confirmation.
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import mariadb from 'mariadb';
import {
  backendDir,
  prismaCliPath,
  resolveRegressionSqlTarget,
} from './regression-sql-env.mjs';

function isDirectRun(argv1) {
  return Boolean(argv1)
    && pathToFileURL(path.resolve(argv1)).href === import.meta.url;
}

export async function setupRegressionSql(options = {}) {
  const target = resolveRegressionSqlTarget({
    requireConfirmation: true,
    argv: options.argv,
  });

  const connection = await mariadb.createConnection({
    host: target.host,
    port: target.port,
    user: target.user,
    password: target.password,
    allowPublicKeyRetrieval: true,
  });

  try {
    // The identifier is validated by resolveRegressionSqlTarget; DDL cannot be parameterized.
    await connection.execute(`DROP DATABASE IF EXISTS \`${target.database}\``);
    await connection.execute(
      `CREATE DATABASE \`${target.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
  } finally {
    await connection.end();
  }

  const result = spawnSync(
    process.execPath,
    [prismaCliPath(), 'migrate', 'deploy'],
    {
      cwd: backendDir(),
      stdio: 'inherit',
      env: {
        ...process.env,
        DATABASE_URL: target.databaseUrl,
        SHADOW_DATABASE_URL: '',
      },
    },
  );

  if (result.status !== 0) {
    throw new Error(
      `Regression migrations failed with exit code ${result.status ?? 'unknown'}`,
    );
  }

  // The backend starter and seed script inherit this value.
  process.env.DATABASE_URL = target.databaseUrl;
  console.log(
    `[regression] SQL database ${target.database} ready on ${target.host}:${target.port}`,
  );

  return target;
}

if (isDirectRun(process.argv[1])) {
  try {
    await setupRegressionSql();
  } catch (error) {
    console.error(
      `[regression] SQL setup refused: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  }
}
