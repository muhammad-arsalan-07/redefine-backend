# Backend deployment guide

This guide covers deployment of the **RE-DEFINE backend only**. The frontend is a
separate repository: it is an HTTP consumer of this API under `/api/v1`, and its own
build and deployment are out of scope here. MySQL/MariaDB through Prisma is the only
runtime data store; `DATABASE_URL` is required and no other database engine is
booted by the application, health check, npm scripts or regression stack.

## 1) Prerequisites and host facts to confirm

- Choose a host that can run a long-lived Node process and connect to a
  MySQL/MariaDB database.
- `package.json` requires Node `>=26.0.0` and `.nvmrc` is `26`, while the committed
  `Dockerfile` uses `node:22-bookworm-slim`. **Confirm the production Node version
  with the host and align the runtime/image before go-live**; neither file proves
  what the host provides.
- Confirm the SQL engine version, network path, disk quota and `max_allowed_packet`
  with the host. Do not assume host-specific values.
- Use the final exact browser origin(s) of the separate frontend in
  `FRONTEND_ORIGINS`.
- If cPanel is chosen, use [docs/DEPLOYMENT_CPANEL.md](DEPLOYMENT_CPANEL.md) as a
  separate optional supplement. Every host-specific item there is marked
  **to-confirm with the host**; no cPanel capability is assumed by this guide.

## 2) SQL database setup (source of truth)

SQL holds `admins`, `trainer_applications`, `trainer_application_skills`,
`institute_applications`, `contact_messages`, `programs`, `categories`, `locations`
and `program_images`. Program image bytes are stored in `program_images.MEDIUMBLOB`.

1. Create a MySQL/MariaDB database in the region nearest the backend.
2. Create a dedicated SQL user with least-privilege access to that database only.
3. Restrict network access to backend host IPs or private networking. Never open
   access to `0.0.0.0/0`.
4. Enable continuous backups / point-in-time recovery, including `program_images`.
5. Store the connection string as `DATABASE_URL` in the backend environment. This
   is the only required database setting.
6. Deploy reviewed migrations with `npm run db:migrate` (`prisma migrate deploy`)
   before starting the app, then verify with `npm run db:info`.
7. `npm run db:info` must report an adequate `max_allowed_packet` (at least
   409,600 bytes for one processed image). Raise the server setting through the
   host-approved method if it warns.
8. Never run `db:migrate:dev`, `db:reset:dev` or `prisma db push` against production.
   Pre-cutover data and sessions were discarded and are not migrated.
9. [docs/CR04_DATA_CLEANUP.md](CR04_DATA_CLEANUP.md) is historical: its legacy
   document-store scripts were removed in M10 and must not be run. SQL backups must
   include `program_images`; monitor that table and the database quota. See
   [docs/DATABASE_OPERATIONS.md](DATABASE_OPERATIONS.md) and
   [docs/IMAGE_STORAGE.md](IMAGE_STORAGE.md).

## 3) Backend environment configuration

Use the committed root `.env.production.example` as the placeholder inventory.
Copy it to a **root** `.env` on the host (or load these values through the host's
secret/environment mechanism) and replace every placeholder. There is no
`backend/.env`; never commit filled values.

Backend values:

- `NODE_ENV=production`, `PORT=4000` (or the host-assigned port).
- `DATABASE_URL` — `mysql://<user>:<password>@<db-host>:3306/<database-name>`.
- `JWT_SECRET` — an independent random value of at least 32 characters, for admin
  sessions only.
- `INSTITUTE_JWT_SECRET` — a **different** independent random value of at least 32
  characters, for institute sessions only. The app fails fast if they match.
- `JWT_EXPIRES_IN=8h`.
- `COOKIE_SECURE=true` — mandatory in production.
- `COOKIE_NAME=rd_admin_token` (admin cookie; the institute cookie is separate).
- `FRONTEND_ORIGINS=https://REPLACE-WITH-FRONTEND-ORIGIN` — an exact comma-separated
  browser-origin allow-list. Do not use `*`.
- `TRUST_PROXY_HOPS` — verify against the real proxy chain; `1` is common behind a
  single reverse proxy, but adjust only after checking real client IP preservation.
- `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME`, `SEED_ADMIN_PASSWORD` — one-time bootstrap
  only; remove them after the first admin login.
- `TURNSTILE_ENABLED=false` unless there is a confirmed spam problem and owner
  approval.

Enforce HTTPS and HSTS at the host layer and confirm that the real client IP is
visible to the backend's rate limiting and origin checks. Do not rely on
`SHADOW_DATABASE_URL` in production; `prisma migrate deploy` does not need it.

## 4) Deploy the backend

Ensure the Prisma client is generated before building: after `npm ci`, run
`npm run db:generate` with `DATABASE_URL` set. The generated client in
`src/generated/` is git-ignored. Confirm the Node version requirement in section 1
before choosing either option.

### Option A: Docker container

From the repository root:

```bash
docker build -t redefine-backend:prod .
docker run --rm -p 4000:4000 --env-file .env -e PORT=4000 redefine-backend:prod
```

Review logs with the platform dashboard or `docker logs`. Confirm the image's Node
version matches the host-approved runtime before promoting the build.

### Option B: direct Node process

```bash
npm ci                 # full toolchain for build and migrations
npm run db:generate    # requires DATABASE_URL
npm run db:migrate
npm run build
npm ci --omit=dev      # optional runtime prune; keep dist/ and src/generated/
npm run start:prod
```

Run the process under the host's supervisor/init system and send logs to the host's
log collector.

## 5) Admin bootstrap and password rotation

1. Set `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME` and `SEED_ADMIN_PASSWORD` in the
   production environment.
2. Deploy the backend and migrations once with those values present.
3. Seed the first admin with the exact database name from `DATABASE_URL`:

   ```bash
   npm run seed:admin -- --confirm-database=<database-name>
   ```

   The same confirmation is required by
   `npm run admin:reset-password -- --confirm-database=<database-name>` and by
   `npm run db:seed:categories -- --apply --confirm-database=<database-name>`.
   `npm run db:seed:categories` without `--apply` is a dry run.
4. Confirm the seeded admin can authenticate and rotate its password through the
   documented auth routes in [docs/API.md](API.md); see also
   [docs/ADMIN_SETUP.md](ADMIN_SETUP.md). The JWT is delivered only in an httpOnly
   cookie, never in a response body.
5. Remove the `SEED_ADMIN_*` variables from the environment and restart/redeploy.
6. Keep the admin password in the host secret store, not in committed files.

## 6) Backend smoke checks

There is **no** `scripts/smoke-test.mjs` in this repository and no `check:content`
npm script here. Do not run those commands. Page/content smoke checks belong to the
external frontend repository.

Set `BACKEND_BASE_URL` to the deployed backend origin (no trailing slash), then run
these backend checks:

```bash
curl -i "$BACKEND_BASE_URL/api/v1/health"
# HTTP 200 with {"success":true,"data":{"status":"ok","database":"up"}}
# HTTP 503 means Prisma cannot reach SQL.

curl -i "$BACKEND_BASE_URL/api/v1/admin/dashboard/stats"
# HTTP 401 without an admin cookie.
```

Also confirm that a successful sign-in sets the admin/institute cookie with
`HttpOnly`, `SameSite=Lax`, `Path=/` and `Secure` in production. The full route
contract, including protected routes and status codes, is in
[docs/API.md](API.md); use that as the source of truth rather than duplicating an
endpoint list here.

## 7) Rollback

1. Redeploy the previous known-good backend image or build.
2. Restore the last SQL backup if data recovery is required; include
   `program_images` when images are rolled back. Use a verified backup and the
   host-approved restore procedure.
3. Revert environment variables only if the previous build depended on them.
4. Recheck `/api/v1/health` and admin authentication after rollback.
5. Keep the previous deployment artifact and configuration for a short window
   after launch.

## 8) Launch gate

The backend is ready for go-live when all of the following are confirmed:

- Production Node version has been confirmed with the host and the deployed runtime
  satisfies `package.json` engines.
- HTTPS is enforced and `TRUST_PROXY_HOPS` has been verified behind the proxy chain.
- `FRONTEND_ORIGINS` matches the exact browser origin(s) of the separate frontend;
  no wildcard is used.
- `COOKIE_SECURE=true`; `JWT_SECRET` and `INSTITUTE_JWT_SECRET` are distinct and
  stored only in the secret store.
- Reviewed Prisma migrations were deployed with `npm run db:migrate`
  (`prisma migrate deploy`), and `npm run db:info` reports an adequate
  `max_allowed_packet`. Historical migration/index-sync scripts for the retired
  database were removed in M10 and are not deploy steps.
- SQL backups include `program_images` and a restore has been tested.
- `SEED_ADMIN_*` variables have been removed after the first admin login, and the
  admin password has been rotated.
- The section 6 curl checks pass, and cookie attributes are correct.
- [docs/CR04_DATA_CLEANUP.md](CR04_DATA_CLEANUP.md) is treated as historical only;
  its scripts are removed and are not part of the gate.
- If cPanel is used, every **to-confirm** item in
  [docs/DEPLOYMENT_CPANEL.md](DEPLOYMENT_CPANEL.md) has an owner-verified answer.
- Frontend deployment and page/content checks are completed in the **external
  frontend repository**, not from this repository.
