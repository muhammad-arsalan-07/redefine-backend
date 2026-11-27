/**
 * Deletes regression records created by the Playwright suite.
 *
 * Only rows whose identifying column starts with `e2e` are removed. The script
 * refuses to run against a non-local host, a non-test database, or a run
 * without explicit `--yes` confirmation. This is a local test helper only: it
 * is never imported by the application.
 */
import mariadb from 'mariadb';
import { resolveRegressionSqlTarget } from './regression-sql-env.mjs';

const DELETE_ORDER = [
  {
    table: 'programs',
    where: '`title` LIKE ? OR `slug` LIKE ?',
    params: ['e2e%', 'e2e%'],
  },
  {
    table: 'institute_applications',
    where: '`email` LIKE ? OR `company_name` LIKE ?',
    params: ['e2e%', 'e2e%'],
  },
  {
    table: 'trainer_applications',
    where: '`email` LIKE ?',
    params: ['e2e%'],
  },
  {
    table: 'contact_messages',
    where: '`email` LIKE ?',
    params: ['e2e%'],
  },
  {
    table: 'categories',
    where: '`name` LIKE ? OR `name_key` LIKE ? OR `slug` LIKE ?',
    params: ['e2e%', 'e2e%', 'e2e%'],
  },
  {
    table: 'locations',
    where: '`name` LIKE ? OR `name_key` LIKE ? OR `slug` LIKE ?',
    params: ['e2e%', 'e2e%', 'e2e%'],
  },
];

try {
  const target = resolveRegressionSqlTarget({ requireConfirmation: true });
  const connection = await mariadb.createConnection({
    host: target.host,
    port: target.port,
    user: target.user,
    password: target.password,
    database: target.database,
    allowPublicKeyRetrieval: true,
  });

  try {
    let removed = 0;

    for (const { table, where, params } of DELETE_ORDER) {
      // Table names and predicates are fixed above; row values stay parameterized.
      const result = await connection.execute(
        `DELETE FROM \`${table}\` WHERE ${where}`,
        params,
      );
      const affected = Number(result.affectedRows ?? 0);
      removed += affected;
      if (affected > 0) {
        console.log(`[regression] removed ${affected} e2e record(s) from ${table}`);
      }
    }

    console.log(`[regression] cleanup complete (${removed} e2e record(s) removed)`);
  } finally {
    await connection.end();
  }
} catch (error) {
  console.error(
    `[regression] cleanup refused: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
