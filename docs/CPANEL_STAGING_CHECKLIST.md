# cPanel staging compatibility checklist (M13)

**Purpose:** prove that the exact application build being considered for
production works on the owner's real cPanel staging database. The local results
in `docs/DATABASE_COMPATIBILITY.md` cover MySQL 8.4.13, MariaDB 10.11.19 and
MariaDB 11.4.13 in Docker only. They do **not** prove host compatibility.

**Gate:** production compatibility and deployment approval remain **unproven**
until every applicable box below passes on the host and the redacted evidence is
returned to the repository owner. Use a fresh staging database; never run these
checks against production. Do not commit or send passwords, cookies or tokens.

## 1. Record the host facts

- [ ] Exact database engine and version reported by the host, captured with
      `SELECT VERSION();`.
- [ ] Node.js versions available in the host's Node.js Selector for the backend
      process here and the frontend process in the external frontend repository.
      `.nvmrc` and `package.json` engines declare Node 26; the Dockerfile uses
      `node:22-bookworm-slim`; the production Node version is to confirm with
      the host.
- [ ] Confirm SSH (or an equivalent host-supported terminal) can run the commands
      below; record the chosen method.
- [ ] Confirm database hostname, port and Remote MySQL requirements. Do not open
      access to `0.0.0.0/0`.
- [ ] Confirm memory, process/restart limits and disk quota, including room for
      SQL data and `program_images`.
- [ ] Confirm HTTPS/HSTS, the exact API hostname for this backend and the public
      frontend hostname in the external frontend repository, plus the proxy
      chain used for client IP handling.

If the reported database version is not one of the locally tested versions, the
local matrix does not certify it. Either align staging with a tested version or
record an explicit owner decision that the untested version is accepted.

## 2. Fresh database, clean install and migrations

From a clean copy of the reviewed commit of this backend repository, on the
staging host, run from this repository root:

```bash
npm ci
npm run db:generate
npm run db:migrate
npx prisma migrate status
npm run db:info
```

- [ ] `npm ci`, `db:generate`, `db:migrate`, `migrate status` and `db:info` all
      exit 0.
- [ ] Send the complete `npx prisma migrate status` and `npm run db:info` output
      with hostnames/credentials redacted.
- [ ] Exactly the three reviewed migrations applied, in order:
      `20261126113713_init`, `20261126114500_engine_innodb`,
      `20261126130000_trainer_port`.
- [ ] `db:info` reports the same nine base tables, every table using `InnoDB`
      and `utf8mb4_unicode_ci`, and no `utf8mb4_0900_*` collation.
- [ ] `db:info` reports `max_allowed_packet` at or above 409,600 bytes. If lower,
      stop and have the host raise it with the host-approved method.
- [ ] No `prisma migrate dev`, `prisma db push`, `db:reset:dev`, `DROP DATABASE`
      or `TRUNCATE` command was used against staging.

Build and start the reviewed backend using the host's supported commands. The
repository-side backend build path is:

```bash
npm run build
# start command: node dist/main.js
```

The external frontend repository handles its own build and start steps; do not
run frontend commands here.

- [ ] The backend starts and remains healthy after startup.
- [ ] Backend environment uses production values from the root
      `.env.production.example`: `DATABASE_URL`, the three
      `DATABASE_POOL_*` settings, distinct JWT secrets, `COOKIE_SECURE=true`,
      exact `FRONTEND_ORIGINS`, verified `TRUST_PROXY_HOPS`, and no
      `SHADOW_DATABASE_URL`.
- [ ] The external frontend repository sets `NEXT_PUBLIC_SITE_URL`,
      `BACKEND_INTERNAL_URL`, `NEXT_PUBLIC_SHOW_PLACEHOLDERS=false`, and Turnstile
      only if approved.

## 3. Automated backend checks

Run from this repository root against the staging backend:

```bash
curl -i http://<backend-host>/api/v1/health
curl -i -H 'Cookie: rd_admin_token=<valid-admin-cookie>' http://<backend-host>/api/v1/auth/me
```

- [ ] Health endpoint returns HTTP 200 with `status: "ok"` and
      `database: "up"`.
- [ ] The authenticated API check returns the admin profile.
- [ ] Frontend smoke/content checks belong to the external frontend repository;
      there is no `scripts/smoke-test.mjs` or `check:content` script here. Send
      the backend check output to the repository owner.

## 4. Live data and browser checks

Perform these against the staging backend using production builds and settings.
Browser steps are external frontend repository work; the API-side assertions
below stay in this backend checklist.

- [ ] Bootstrap the admin exactly as in `docs/DEPLOYMENT_CPANEL.md`, log in
      through the external frontend's admin panel, change the seed password
      immediately, and remove `SEED_ADMIN_*` from the host environment afterwards.
- [ ] Create one category and one location in admin.
- [ ] Create one program with a valid processed image (at least 600 x 375, at
      most 5 MB upload, stored as WebP). Confirm the image displays on the
      program detail page and in the public catalogue.
- [ ] Approve and publish the program; confirm it appears on `/` and
      `/programs` after the short cache window.
- [ ] `/programs` filters by category, audience and keyword; the displayed
      result count matches the cards.
- [ ] Open a program detail page and confirm the breadcrumb returns to
      `/programs`.
- [ ] The approved calendar PDF downloads from Home and `/calendar`; if the
      approved asset is absent, record that as a failure, not a placeholder
      pass.
- [ ] Trainer and institute registration forms submit successfully and show the
      thank-you state; duplicate e-mail/company messages are friendly and do
      not leak SQL details.
- [ ] Contact form submits successfully and the sixth attempt in an hour shows
      the rate-limit message.
- [ ] Unpublish the test program and confirm it disappears from the public
      catalogue; republish and confirm it returns.
- [ ] Deactivate or suspend the owning institute and confirm its approved
      programs do not appear publicly; reactivate and confirm recovery.
- [ ] Admin dashboard statistics match the visible records.

## 5. Security and proxy checks

- [ ] The external frontend's `/admin/login` and `/institute/login` return
      `X-Robots-Tag: noindex`.
- [ ] Unauthenticated admin and institute API requests return 401, and admin
      and institute cookies are not interchangeable.
- [ ] A wrong password returns the generic error without SQL/stack details.
- [ ] Foreign-Origin state-changing requests are rejected.
- [ ] HTTPS/HSTS, `FRONTEND_ORIGINS` and real client IP handling behind the
      host proxy behave as in `docs/DEPLOYMENT.md` on this backend (rate limits
      use the real client IP).
- [ ] No password hash, JWT or binary image bytes appear in API responses or
      logs during these checks.

## 6. Restart persistence and final gate

- [ ] Restart the backend Node.js process using the host's supported method;
      restart the external frontend's process in its own repository.
- [ ] Re-run the backend curl checks in section 3; both must pass again. Frontend
      smoke/content checks belong to the external frontend repository.
- [ ] Re-check admin/institute login, the test program and its image, filters,
      calendar download, unpublish behaviour and suspension behaviour after the
      restart, using the external frontend where a UI is required.
- [ ] Confirm backups/snapshots cover SQL data and `program_images`, and that a
      restore has been tested on staging.
- [ ] Record the application commit SHA, database version, Node versions and the
      date/time of this checklist with the returned evidence.

**Stop and do not deploy** if any applicable box fails. Passing this checklist
is the only evidence that may be used to claim compatibility with the owner's
cPanel staging database; `docs/DATABASE_COMPATIBILITY.md` alone is not approval.
