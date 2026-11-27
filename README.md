# RE-DEFINE backend

NestJS HTTP API for RE-DEFINE. This repository contains **only the backend**. The
frontend is maintained in a separate repository and communicates with this API over
HTTP under `/api/v1`; there is no frontend source here. MySQL/MariaDB through Prisma
is the only runtime data store, and `DATABASE_URL` is required.

## Requirements

- Node.js `>=26.0.0` (`package.json` engines; `.nvmrc` is `26`).
- npm. On Windows, use `npm.cmd` if `npm.ps1` is blocked by the execution policy.
- Docker Desktop or Docker Engine for the local SQL containers.
- A **root** `.env` copied from `.env.example`. Environment examples live at the
  repository root (`.env.example`, `.env.production.example`); there is no
  `backend/.env`. Never commit filled values.
- The generated Prisma client (`src/generated/`) is git-ignored.

## Quickstart

Run every command from this repository root.

```bash
cp .env.example .env
# In .env, set DATABASE_URL, FRONTEND_ORIGINS, two different JWT secrets,
# and the local container root passwords.
docker compose -f docker-compose.db.yml --env-file .env up -d
npm ci
npm run db:generate          # requires DATABASE_URL in .env
npm run db:migrate:dev
npm run seed:admin
npm run start:dev
```

The compose file starts MySQL 8.0 on `127.0.0.1:3309` and MariaDB 10.11 / 11.4 on
`127.0.0.1:3307` / `3308`; local container passwords come from the root `.env`.
`FRONTEND_ORIGINS` must be the exact browser origin of the separate frontend, not a
wildcard. `JWT_SECRET` (admin) and `INSTITUTE_JWT_SECRET` (institute) must each be at
least 32 characters and must differ.

The authoritative route list and response shapes are in [docs/API.md](docs/API.md).

## Verification

`npm run db:generate` must be run after `npm ci` and before typecheck, test or build
commands.

```bash
npm run lint
npm run typecheck           # build sources
npm run typecheck:all       # includes test sources
npm run test
npm run test:e2e -- --no-file-parallelism
npm run build
npm run db:info             # SQL engine, tables, max_allowed_packet
```

With the backend running, a concrete backend smoke check is:

```bash
curl -i http://127.0.0.1:4000/api/v1/health
# Expect HTTP 200 with {"success":true,"data":{"status":"ok","database":"up"}}
# HTTP 503 means Prisma cannot reach SQL.
```

## Local regression stack

`npm run regression:stack` is a local wrapper for the external frontend E2E suite
maintained in the separate frontend checkout. It requires `TEST_DATABASE_ADMIN_URL`
in the root `.env`, pointing to a **local** SQL admin URL. It creates a random
disposable database, generates per-run JWT secrets and an admin password, boots the
backend, and prints exactly four `E2E_*` lines for the external suite to consume:
`E2E_BACKEND_URL`, `E2E_FRONTEND_URL`, `E2E_ADMIN_EMAIL` and `E2E_ADMIN_PASSWORD`.
The admin email is `e2e-admin@redefine.test`; the JWT secrets and admin password are
random for every run. `REGRESSION_BACKEND_PORT` is optional and defaults to `4100`.
The wrapper sets `TRUST_PROXY_HOPS=1` so the frontend suite's unique
`X-Forwarded-For` values produce separate rate-limit buckets; production must use its
real proxy hop count instead. Stopping the stack drops the disposable database. No
frontend command or UI check is run from this repository.

## Documentation

- [Local development](docs/LOCAL_DEVELOPMENT.md) — backend setup and verification.
- [Deployment](docs/DEPLOYMENT.md) — backend production deployment.
- [HTTP API contract](docs/API.md) — link to this instead of duplicating routes.
- [Database operations](docs/DATABASE_OPERATIONS.md), [local SQL databases](docs/LOCAL_DATABASES.md),
  [database compatibility](docs/DATABASE_COMPATIBILITY.md).
- [Admin setup](docs/ADMIN_SETUP.md), [operations runbook](docs/RUNBOOK.md),
  [image storage](docs/IMAGE_STORAGE.md).
- [cPanel notes](docs/DEPLOYMENT_CPANEL.md) — optional supplement; all host facts
  are to-confirm with the host.

## Observability

[NestJS Observe](https://observe.nestjs.com) can be wired with
`npx @nestjs/observe link`, which writes its app key and secret to the root `.env`
(local only) and registers the module. Until `ObserveModule` is registered, no
telemetry is sent. In production, set `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in
the host environment. See the [SDK documentation](https://docs.nestjs.com/observability/sdk).

## License

Private and unlicensed (`"private": true`, `"license": "UNLICENSED"` in
`package.json`). Not licensed for redistribution.
