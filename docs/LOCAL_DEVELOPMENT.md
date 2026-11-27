# Local development (backend only)

This repository is the RE-DEFINE backend. The frontend is a separate checkout and
consumes this API over HTTP under `/api/v1`; there is no frontend source or frontend
command in this repository. MySQL/MariaDB through Prisma is the **only** runtime data
store: `DATABASE_URL` is required, and no other database engine is started by the app,
health check, npm scripts or regression stack.

Run every command below from the repository root.

## Prerequisites

- Node.js 26 (`package.json` requires `>=26.0.0`; `.nvmrc` is `26`). On Windows, use
  `npm.cmd` if `npm.ps1` is blocked by the local execution policy.
- npm.
- Docker Desktop or Docker Engine for the local SQL services.

## 1) Configure the root environment

```bash
cp .env.example .env
```

Use the **root** `.env`, not `backend/.env`. The tracked examples are `.env.example`
and `.env.production.example`; `.env` is git-ignored and must never be committed.

Fill in at least:

- `DATABASE_URL` — the local MySQL connection string.
- Local container root passwords used by `docker-compose.db.yml`.
- `JWT_SECRET` and `INSTITUTE_JWT_SECRET` — two **different** values, each at least
  32 characters. Admin and institute sessions use separate secrets.
- `FRONTEND_ORIGINS` — the exact browser origin of the separate frontend checkout,
  comma-separated if there are several. No wildcards.
- `TRUST_PROXY_HOPS` — `0` for direct local access; verify and adjust only when a
  proxy is actually in front of the API.
- `COOKIE_SECURE=false` for plain-HTTP local use. Production requires `true`.

`.env.production.example` is a production placeholder inventory, not a local file to
copy or a source of real values.

## 2) Start the local SQL databases

```bash
docker compose -f docker-compose.db.yml --env-file .env up -d
```

This starts MySQL 8.0 on `127.0.0.1:3309` and MariaDB 10.11 / 11.4 on
`127.0.0.1:3307` / `3308`. Local container passwords come from the root `.env`.
See [docs/LOCAL_DATABASES.md](LOCAL_DATABASES.md) for the full container matrix.

## 3) Install dependencies and generate the Prisma client

```bash
npm ci
npm run db:generate
```

`npm run db:generate` needs `DATABASE_URL` set and must be rerun after every
`npm ci`, before typecheck, test or build. The generated client in `src/generated/`
is git-ignored.

## 4) Apply migrations and check the database

```bash
npm run db:migrate:dev
npm run db:info
```

`npm run db:migrate:dev` is for local schema iteration; `npm run db:migrate` applies
reviewed migrations with `prisma migrate deploy`. `npm run db:info` reports the SQL
engine, tables and `@@max_allowed_packet`, which must be at least 409,600 bytes for
one processed program image.

For a disposable local database only, a full reset requires an explicit confirmation:

```bash
npm run db:reset:dev -- --yes
```

Never use `db:migrate:dev`, `db:reset:dev` or `prisma db push` against production or
a restored production copy.

## 5) Seed the admin user

```bash
npm run seed:admin
```

The seed reads `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME` and `SEED_ADMIN_PASSWORD` from
the root `.env`. Admins are created **only** by `npm run seed:admin` or
`npm run admin:reset-password`; no API route creates an admin. The seed is
idempotent, never prints the password, and refuses weak passwords. In production it
also requires `--confirm-database=<database-name>`.

`npm run db:seed:categories` performs a dry run; with `--apply` it writes the
reviewed category names. Institute applications live in `institute_applications`,
programs and image bytes in `programs` and `program_images`. Internal numeric SQL IDs
are serialized as strings by the API. Pre-cutover data and sessions were discarded
at cutover. See [docs/ADMIN_SETUP.md](ADMIN_SETUP.md) for auth behaviour.

## 6) Run and verify the backend

```bash
npm run start:dev
```

In another terminal, verify the API directly:

```bash
curl -i http://127.0.0.1:4000/api/v1/health
# HTTP 200 with {"success":true,"data":{"status":"ok","database":"up"}}
# HTTP 503 means Prisma cannot reach SQL.
```

Run the backend checks from the repository root:

```bash
npm run lint
npm run typecheck
npm run typecheck:all
npm run test
npm run test:e2e -- --no-file-parallelism
npm run build
```

`--no-file-parallelism` avoids fixture interference between e2e files on a shared
machine. With `TEST_DATABASE_ADMIN_URL` pointing to a healthy local SQL server, the
current suite passes 18 files / 473 tests. An earlier baseline run recorded an
HTML-escaped ampersand assertion failure under different local database credentials;
that was an environment issue, not a repository change. Route and payload expectations
are in [docs/API.md](API.md), the authoritative API contract.

## 7) Regression stack for the external E2E suite

`npm run regression:stack` is a local backend wrapper for the E2E suite maintained in
the separate frontend checkout. It requires `TEST_DATABASE_ADMIN_URL` in the root
`.env`, pointing to a **local** SQL admin URL; non-local targets are refused. The
wrapper:

- creates a random disposable database on that local server,
- generates per-run JWT secrets and a random admin password,
- boots the backend (default port `4100`; override with `REGRESSION_BACKEND_PORT`),
- prints exactly four `E2E_*` lines for the external suite: `E2E_BACKEND_URL`,
  `E2E_FRONTEND_URL`, `E2E_ADMIN_EMAIL` and `E2E_ADMIN_PASSWORD`,
- drops the disposable database when the stack stops (Ctrl+C).

The admin email is always `e2e-admin@redefine.test`; the JWT secrets and admin
password are random per run, so read the printed values rather than assuming them.
Run the browser E2E suite itself only from the external frontend checkout — no
frontend command or UI verification belongs in this repository.

## Troubleshooting

- **SQL unreachable:** check the `docker-compose.db.yml` containers, `DATABASE_URL`
  and the output of `npm run db:info`.
- **Build or test fails immediately after install:** rerun `npm run db:generate`;
  the generated client is not committed.
- **Admin login fails:** confirm the root `.env` seed values, rerun
  `npm run seed:admin`, or use `npm run admin:reset-password` for recovery.
- **Institute login fails:** confirm `INSTITUTE_JWT_SECRET` is present and different
  from `JWT_SECRET`, and that the application is approved and active.
- **Origin or rate-limit behaviour is wrong:** verify `FRONTEND_ORIGINS` is the exact
  browser origin and `TRUST_PROXY_HOPS` matches the proxy chain.
- **Windows blocks npm:** use `npm.cmd` for the same commands.

For backups, restore and guarded local reset, see
[docs/DATABASE_OPERATIONS.md](DATABASE_OPERATIONS.md).
