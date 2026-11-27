import { describe, expect, it } from 'vitest';
import { sqlAdminTargets } from './sql-test-db.js';

const env = {
  TEST_DATABASE_ADMIN_URL: 'mysql://u:p@127.0.0.1:3309/mysql',
  TEST_MYSQL_84_ADMIN_URL: 'mysql://u:p@127.0.0.1:3310/mysql',
  TEST_MARIADB_1011_ADMIN_URL: 'mysql://u:p@127.0.0.1:3307/mysql',
  TEST_MARIADB_114_ADMIN_URL: 'mysql://u:p@127.0.0.1:3308/mysql',
};

describe('sqlAdminTargets', () => {
  it.each([
    ['mysql', 'mysql-8.0', env.TEST_DATABASE_ADMIN_URL],
    ['mysql-8.0', 'mysql-8.0', env.TEST_DATABASE_ADMIN_URL],
    ['mysql-8.4', 'mysql-8.4', env.TEST_MYSQL_84_ADMIN_URL],
    ['mariadb-10.11', 'mariadb-10.11', env.TEST_MARIADB_1011_ADMIN_URL],
    ['mariadb-11.4', 'mariadb-11.4', env.TEST_MARIADB_114_ADMIN_URL],
  ])('maps %s to its configured admin URL', (target, label, url) => {
    expect(sqlAdminTargets({ ...env, SQL_TEST_TARGET: target })).toEqual([
      { label, url },
    ]);
  });

  it('keeps the combined mariadb target for the live SQL suite', () => {
    expect(sqlAdminTargets({ ...env, SQL_TEST_TARGET: 'mariadb' })).toEqual([
      { label: 'mariadb-10.11', url: env.TEST_MARIADB_1011_ADMIN_URL },
      { label: 'mariadb-11.4', url: env.TEST_MARIADB_114_ADMIN_URL },
    ]);
  });

  it('rejects an unknown target', () => {
    expect(() =>
      sqlAdminTargets({ ...env, SQL_TEST_TARGET: 'sqlite' }),
    ).toThrow(/Unknown SQL_TEST_TARGET/);
  });
});
