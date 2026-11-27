# Local SQL databases

**Status:** M13. Local development and compatibility testing use the SQL
services in `docker-compose.db.yml`. Docker is available on this machine; the
existing Windows `MySQL80` service is left untouched because no root credentials
were available. Fresh local containers are used instead of resetting a native
installation. No other database engine is started for the application; `DATABASE_URL`
is the only runtime database connection required.

## Containers used for local testing

| Engine | Container | Host port | Purpose |
|---|---|---:|---|
| MySQL 8.0 | `redefine-mysql` | 3309 | `prisma migrate dev`, `DATABASE_URL`, legacy MySQL schema suite |
| MySQL 8.4 | `redefine-mysql-84` | 3310 | M13 compatibility matrix target (`mysql-8.4`) |
| MariaDB 10.11 LTS | `redefine-mariadb-1011` | 3307 | M13 compatibility matrix target (`mariadb-10.11`) |
| MariaDB 11.4 LTS | `redefine-mariadb-114` | 3308 | M13 compatibility matrix target (`mariadb-11.4`) |

Port 3306 is occupied by the native `MySQL80` service. All containers use
locally generated passwords stored only in the git-ignored root `.env`; no
password is committed or written into this document. The final matrix and
results are recorded in `docs/DATABASE_COMPATIBILITY.md`.

Start or restart them from this repository root with:

```powershell
docker compose -f docker-compose.db.yml --env-file .env up -d
docker ps --format "{{.Names}} {{.Status}} {{.Ports}}"
```

Stop them with `docker compose -f docker-compose.db.yml down`. To recreate from
scratch (local data only), generate new passwords locally, update the root
`.env`, then run from this repository root:

```powershell
docker compose -f docker-compose.db.yml --env-file .env down -v
docker compose -f docker-compose.db.yml --env-file .env up -d
```

The shadow database `redefine_shadow` is local-only and was created inside the
MySQL container for `prisma migrate dev`.

## Required databases

Each container has `redefine_dev`. The MySQL 8.0 container also has
`redefine_shadow`. The schema harness generates unique databases named
`redefine_test_<label>_<random>` on demand and drops them afterwards.

## Environment variable names

Real values belong only in the git-ignored root `.env`, which is passed to
Compose with `--env-file`. The committed root `.env.production.example`
inventories production-only values; local container/test passwords must never
be committed.

| Name | Purpose |
|---|---|
| `DATABASE_URL` | App/CLI connection to the local MySQL dev database |
| `SHADOW_DATABASE_URL` | Local-only shadow database for `prisma migrate dev` |
| `DATABASE_POOL_CONNECTION_LIMIT` | Adapter pool size (default 5) |
| `DATABASE_POOL_ACQUIRE_TIMEOUT_MS` | Pool acquire timeout (default 10000) |
| `DATABASE_POOL_IDLE_TIMEOUT_MS` | Idle connection timeout (default 60000) |
| `TEST_DATABASE_ADMIN_URL` | Local MySQL 8.0 admin URL for generated test DBs |
| `TEST_MYSQL_84_ADMIN_URL` | Local MySQL 8.4 admin URL for generated test DBs |
| `TEST_MARIADB_1011_ADMIN_URL` | Local MariaDB 10.11 admin URL |
| `TEST_MARIADB_114_ADMIN_URL` | Local MariaDB 11.4 admin URL |
| `REGRESSION_SQL_ADMIN_URL` | Optional override for the local regression admin URL |
| `MYSQL_ROOT_PASSWORD`, `MYSQL_84_ROOT_PASSWORD`, `MARIADB_1011_ROOT_PASSWORD`, `MARIADB_114_ROOT_PASSWORD` | Local container passwords consumed by `docker-compose.db.yml` |

Never set `SHADOW_DATABASE_URL` in production; production uses
`prisma migrate deploy`, which does not need a shadow database.

## Verification

Run from this repository root:

```powershell
npm.cmd run db:generate
npm.cmd run db:migrate
npm.cmd exec -- prisma migrate status
npm.cmd run db:info
npm.cmd run test:db:mysql84
npm.cmd run test:db:mariadb1011
npm.cmd run test:db:mariadb114
```

`SQL_TEST_TARGET` selects one explicit matrix version for backend e2e runs.
`TEST_DATABASE_ADMIN_URL` supplies the local admin URL for `npm run regression:stack`,
which boots this backend for the external frontend repository's E2E suite;
`REGRESSION_SQL_ADMIN_URL` is an optional override. The SQL suite now includes
exact ENUM value sets, `max_allowed_packet` and one-connection pool exhaustion
assertions. See `docs/DATABASE_COMPATIBILITY.md` for the historical commands and
results and `docs/REGRESSION_CHECKLIST.md` for the current variable contract.

## Destructive-command rule

Never run `DROP DATABASE`, `DROP TABLE`, `TRUNCATE`, `prisma migrate reset`, or
`prisma db push` against anything other than a generated `redefine_test_%`
database on localhost. `npm run db:reset:dev -- --yes` is allowed only against a
local development/test database. Production migration deployment uses
`npm run db:migrate` (`prisma migrate deploy`) only. See `docs/DATABASE.md` for
the reviewed migration set and compatibility checks.
