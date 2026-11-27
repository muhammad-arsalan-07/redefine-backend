# cPanel deployment notes (M12)

This guide supplements `docs/DEPLOYMENT.md` when the owner chooses cPanel. It
documents the repository-side steps only. No production host capability is
assumed: every host-specific item below is explicitly **to confirm with the
host** and must be answered by the owner before go-live.

## 1. Host facts to confirm with the host

| Item | Repository-side requirement | Status |
|---|---|---|
| Exact MariaDB/MySQL version | Must run the reviewed migrations and `utf8mb4_unicode_ci` tables | To confirm with the host |
| Node.js versions in Node.js Selector | Must run the compiled NestJS backend here and, in the external frontend repository, the frontend build. `.nvmrc` and `package.json` engines declare Node 26; the Dockerfile uses `node:22-bookworm-slim`. The production Node version remains to confirm with the host | To confirm with the host |
| SSH access | Needed for the command-line deployment path below; otherwise use a host-supported upload/terminal method | To confirm with the host |
| Remote MySQL / database hostname | Determine whether the app uses the local database host or an allowed remote host; never open access to `0.0.0.0/0` | To confirm with the host |
| Memory and process limits | Each Node.js app is a long-running process; confirm available memory, process count and restart behavior | To confirm with the host |
| Disk quota | Must cover application files, SQL data, `program_images` and backups | To confirm with the host |
| `max_allowed_packet` | Must be at least 409,600 bytes for one processed program image; `npm run db:info` warns when it is lower | To confirm with the host |

The external frontend repository's Next.js app uses rewrites and server-side
rendering, so it requires a Node process. Do not assume a static-only hosting
mode for that app unless the host verifies that every route, rewrite and security
header still behaves as in `docs/DEPLOYMENT.md`.

## 2. SQL database setup

1. In the cPanel MySQL Databases UI (or the host's equivalent), create one
   production database and one dedicated user with least-privilege access to
   that database only.
2. Use the database host, port and socket/Hostname value supplied by the host.
   Remote MySQL is only relevant if the connection originates outside the
   database host; the required allow-list is **to confirm with the host**.
3. Enable managed backups or snapshots before launch, including
   `program_images`. Record the retention period and confirm restores are
   tested.
4. Put the connection string in the backend environment as `DATABASE_URL` using
   placeholders from `.env.production.example`. Never put real credentials in a
   committed file.
5. After the app is deployed, run `npm run db:info` and confirm the server
   version, table engines/collations and `max_allowed_packet`. If it warns,
   raise the server setting using the host-approved method before enabling
   image uploads.
6. Apply the three reviewed migrations with `npm run db:migrate`
   (`prisma migrate deploy`). Never use `db:migrate:dev`, `db:reset:dev` or
   `prisma db push` against production. No legacy data is migrated.

## 3. Environment configuration

Use the committed root `.env.production.example` as a placeholder inventory.
Apply the backend values here; the frontend environment is configured in the
external frontend repository.

Backend values:

- `NODE_ENV=production`, `PORT=4000`
- `DATABASE_URL` and the three `DATABASE_POOL_*` settings
- distinct `JWT_SECRET` and `INSTITUTE_JWT_SECRET`, each at least 32 random
  bytes/characters
- `JWT_EXPIRES_IN=8h`, `COOKIE_SECURE=true`, `COOKIE_NAME=rd_admin_token`
- exact `FRONTEND_ORIGINS`; no wildcard
- `TRUST_PROXY_HOPS` verified behind the host's proxy chain
- `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME`, `SEED_ADMIN_PASSWORD` only for bootstrap
- `TURNSTILE_ENABLED=false` unless the owner has approved Turnstile

Frontend values (external frontend repository only; not set in this backend):

- `NEXT_PUBLIC_SITE_URL`
- `BACKEND_INTERNAL_URL` reachable from the frontend process
- `NEXT_PUBLIC_SHOW_PLACEHOLDERS=false`
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY` only if Turnstile is enabled

`SHADOW_DATABASE_URL` is local-only and must not be set in production. Set
variables in the host's environment/Node.js Selector UI or in git-ignored files
on the host; never commit filled values.

## 4. Deploy and start the applications

If SSH access is available (**to confirm with the host**), run these from this
repository root:

```bash
npm ci
npm run db:generate
npm run build
npm run db:migrate
npm run db:info
# start command: node dist/main.js
```

Frontend build and start steps belong to the external frontend repository; do
not run them here. `npm run db:generate` is required because the Prisma client
output is git-ignored. Use the host-provided application root, port and startup command;
exact Node.js Selector syntax is **to confirm with the host**.

If SSH is unavailable, upload a clean checkout or reviewed build artifact with
the host-supported deployment method and arrange the build, `db:generate`,
`db:migrate` and `db:info` steps through the host's supported terminal or script
mechanism. Do not go live until those steps are verified.

## 5. One-time admin bootstrap

With production `SEED_ADMIN_*` values present in the backend environment, run
from this repository root:

```bash
npm run seed:admin -- --confirm-database=<database-name>
npm run db:seed:categories                       # dry run
npm run db:seed:categories -- --apply --confirm-database=<database-name>
```

The flag must exactly match the database name in `DATABASE_URL`. Log in through
the external frontend's admin panel, change the password immediately, then
remove `SEED_ADMIN_*` from the production environment and restart. See
`docs/DATABASE_OPERATIONS.md` for password recovery.

## 6. Verification

1. `curl -i http://<backend-host>/api/v1/health` returns 200 with
   `status: "ok"` and `database: "up"`.
2. Confirm an authenticated API check, for example
   `curl -i -H 'Cookie: rd_admin_token=<valid-admin-cookie>' http://<backend-host>/api/v1/auth/me`.
   Frontend smoke/content checks, including public pages, robots/sitemap and
   panel noindex checks, belong to the external frontend repository; there is no
   `scripts/smoke-test.mjs` or `check:content` script in this backend repository.
3. Confirm through the API and the external frontend that unauthenticated
   institute API requests return `401`, public programs are approved, published
   and owned by an approved, active institute, and admin form submissions work.
4. Confirm HTTPS/HSTS, `FRONTEND_ORIGINS` and real client IP handling for rate
   limits on the backend. Confirm `NEXT_PUBLIC_SHOW_PLACEHOLDERS=false` in the
   external frontend repository.

## 7. Operations and rollback

Use `docs/RUNBOOK.md` for incidents, log review and secret rotation, and
`docs/DATABASE_OPERATIONS.md` for backups, restore and monitoring. Roll back by
redeploying the previous known-good build and config. Restore a SQL backup only
with explicit owner approval and a tested procedure; include `program_images`.

## 8. Owner sign-off checklist

- [ ] Exact MariaDB/MySQL version confirmed with the host
- [ ] Node.js versions available in Node.js Selector confirmed with the host
- [ ] SSH access confirmed, or an equivalent host-supported deploy path selected
- [ ] Remote MySQL requirement and allow-list confirmed with the host
- [ ] Memory and process limits confirmed with the host
- [ ] Disk quota confirmed with the host, including SQL and `program_images`
- [ ] `max_allowed_packet` confirmed at or above 409,600 bytes
- [ ] Domain/HTTPS, seed bootstrap, password rotation, backups and backend curl
      checks completed as in `docs/DEPLOYMENT.md`; frontend smoke/content checks
      tracked in the external frontend repository
