# Database operations (M12)

This document covers backup, restore, monitoring and guarded local reset for the
final SQL-only deployment. MySQL/MariaDB through Prisma is the only runtime data
store; `DATABASE_URL` is the only required database setting. Application code,
tests and schema are unchanged by these procedures.

## 1. Backups

- Use the host's managed backup/snapshot or point-in-time recovery feature for
  production. Confirm the schedule and retention period before launch.
- A backup must include every base table, `_prisma_migrations` and the binary
  `program_images.data` column. Do not exclude images from quota or retention
  planning.
- Store dumps outside the repository. Never commit a dump, `.env` file or real
  credential.
- Test a restore into a non-production database before relying on a backup in an
  outage.

An optional logical dump can be taken with the host's MySQL/MariaDB client. The
password is prompted, not placed in the command:

```bash
mysqldump --single-transaction --default-character-set=utf8mb4 \
  -h <db-host> -P 3306 -u <db-user> -p <database-name> > <backup-file.sql>
```

Some hosts provide `mariadb-dump` instead of `mysqldump`; use the tool the host
supports. Confirm that the dump file contains `program_images` and that its size
is included in the account disk quota.

## 2. Restore

1. Isolate or stop the backend deployment if the database state is inconsistent,
   then follow the host-approved restore procedure.
2. Restore into a prepared, empty target database. Do not drop or recreate a
   production database without explicit owner approval and a verified backup.
3. Use the restored database's connection string as `DATABASE_URL` for the
   backend environment.
4. Apply pending reviewed migrations only. Run from this repository root:

   ```bash
   npm run db:migrate
   npm run db:info
   ```

5. Verify the backend with `curl -i http://<backend-host>/api/v1/health` and an
   authenticated API check (for example `GET /api/v1/auth/me` with a valid admin
   cookie), then confirm admin login, institute login and the post-deploy checks
   in `docs/DEPLOYMENT.md`. Frontend smoke/content checks belong to the external
   frontend repository.
6. Never run `db:migrate:dev`, `db:reset:dev` or `prisma db push` against
   production or a restored production copy outside an approved test isolate.

## 3. Monitoring

Run `npm run db:info` from this repository root after deployment and after any
database change. It reports:

- `SELECT VERSION()` for the connected SQL server
- base table count, excluding `_prisma_migrations`
- engine and collation for each table
- `@@max_allowed_packet`, with a warning below the 409,600-byte requirement for
  one processed program image

Additional checks:

- `GET /api/v1/health` must return `{status:'ok',database:'up'}`; a failure means
  Prisma cannot reach SQL.
- Monitor the SQL database quota, account disk quota and backup size; image
  bytes reuse versioned URLs but still consume database space.
- Track `program_images` growth:

  ```sql
  SELECT COUNT(*) AS images, SUM(LENGTH(data)) AS payload_bytes,
         ROUND(AVG(LENGTH(data))) AS avg_bytes, MAX(LENGTH(data)) AS max_bytes
  FROM program_images;

  SELECT DATA_LENGTH, INDEX_LENGTH
  FROM information_schema.TABLES
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'program_images';
  ```

- Review host logs for SQL connection failures, packet-size errors and
  migration errors after each deployment.
- Exact MariaDB/MySQL version, `max_allowed_packet` configurability,
  memory/process limits, disk quota and Remote MySQL access are host facts;
  confirm each with the host instead of assuming them (see
  `docs/DEPLOYMENT_CPANEL.md`, questions Q-20–Q-26).

## 4. Seeding and guarded local reset

Production bootstrap scripts require the exact target database name so a typo
cannot silently write to the wrong database. Run from this repository root:

```bash
npm run seed:admin -- --confirm-database=<database-name>
npm run admin:reset-password -- --confirm-database=<database-name>
npm run db:seed:categories                        # dry run
npm run db:seed:categories -- --apply --confirm-database=<database-name>
```

`db:seed:categories` writes only the six reviewed category names, is idempotent
and requires both `--apply` and the production confirmation flag to write.
Remove `SEED_ADMIN_*` variables from production after the first admin login.

Local reset is deliberately restricted. Run from this repository root:

```bash
npm run db:reset:dev -- --yes
```

It drops and recreates one local development/test database and then applies the
reviewed migrations with `prisma migrate deploy`. It refuses non-local hosts,
production mode, unsafe identifiers and a missing `--yes`; no credential is
logged. Use it only against disposable local databases.

## 5. Retention

- Review and delete rejected applications after 12 months, with owner approval
  and a verified backup. There are no delete endpoints in the application.
- Pre-cutover data and sessions were discarded at cutover and are intentionally
  invalid.
- Keep the `consentAccepted` record for each submission while its record is
  retained. Do not invent or backfill legacy records.
