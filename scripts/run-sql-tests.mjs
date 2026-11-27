import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const target = process.argv[2];

const supportedTargets = new Set([
  'mysql',
  'mysql-8.0',
  'mysql-8.4',
  'mariadb',
  'mariadb-10.11',
  'mariadb-11.4',
]);

if (!supportedTargets.has(target)) {
  console.error(
    `Usage: node ./scripts/run-sql-tests.mjs <${[...supportedTargets].join('|')}>`,
  );
  process.exit(1);
}

const vitestCli = path.join(backendDir, 'node_modules', 'vitest', 'vitest.mjs');
const result = spawnSync(
  process.execPath,
  [
    vitestCli,
    'run',
    '--config',
    './vitest.config.sql.ts',
    'test/sql/schema.spec.ts',
    'test/sql/admins.spec.ts',
    'test/sql/trainer-contact.spec.ts',
    'test/sql/institutes.spec.ts',
    'test/sql/categories.spec.ts',
    'test/sql/programs.spec.ts',
    'test/sql/program-images.spec.ts',
  ],
  {
    cwd: backendDir,
    stdio: 'inherit',
    env: { ...process.env, SQL_TEST_TARGET: target },
  },
);

process.exit(result.status ?? 1);
