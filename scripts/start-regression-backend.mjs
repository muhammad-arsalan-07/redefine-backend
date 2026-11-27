/**
 * Boots the backend against the disposable regression SQL database.
 *
 * Steps: wait for the local SQL server, recreate/migrate the regression DB,
 * compile the app, seed the regression admin, then run the compiled server in
 * the foreground so Playwright can own its lifecycle. This is a local test
 * helper only: it is never imported by the application.
 */
import { spawn, spawnSync } from 'node:child_process';
import net from 'node:net';
import { resolveRegressionSqlTarget } from './regression-sql-env.mjs';
import { setupRegressionSql } from './start-regression-sql.mjs';

const waitTimeoutMs = 120_000;

function canConnect(host, port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const finish = (value) => {
      socket.destroy();
      resolve(value);
    };

    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
    socket.setTimeout(1_000, () => finish(false));
  });
}

async function waitForPort(host, port, timeoutMs) {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (await canConnect(host, port)) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  throw new Error(`Timed out waiting for SQL at ${host}:${port}`);
}

function run(command, label) {
  const result = spawnSync(command, {
    shell: true,
    stdio: 'inherit',
    env: process.env,
  });

  if (result.status !== 0) {
    throw new Error(`${label} failed with exit code ${result.status ?? 'unknown'}`);
  }
}

function seedAdmin() {
  const result = spawnSync(process.execPath, ['dist/seed/seed-admin.js'], {
    stdio: 'inherit',
    env: process.env,
  });

  if (result.status !== 0) {
    throw new Error(`admin seed failed with exit code ${result.status ?? 'unknown'}`);
  }
}

try {
  const target = resolveRegressionSqlTarget();
  await waitForPort(target.host, target.port, waitTimeoutMs);
  await setupRegressionSql({ argv: process.argv.slice(2) });

  run('npm run build', 'backend build');
  seedAdmin();

  console.log('[regression] starting backend from dist/main.js');

  const backend = spawn(process.execPath, ['dist/main.js'], {
    stdio: 'inherit',
    env: process.env,
  });

  backend.on('exit', (code) => {
    process.exit(code ?? 0);
  });

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => backend.kill(signal));
  }
} catch (error) {
  console.error(
    `[regression] backend startup refused: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
