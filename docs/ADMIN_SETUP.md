# Admin Setup — Authentication & Authorization

This guide covers the one-time seeding of the first admin user, the
authentication flows implemented under `POST /auth/login`,
`POST /auth/logout`, `GET /auth/me` and `POST /auth/change-password`, and the
security notes that apply to the admin area.

All admin authentication code lives in this NestJS application and is
described in blueprint sections 6.4, 6.5, 7.1, 7.5 and 11.1. MySQL/MariaDB through
Prisma is the only runtime data store: the SQL tables are `admins`,
`trainer_applications`, `institute_applications`, `contact_messages`, `programs`,
`categories`, `locations` and `program_images`. `DATABASE_URL` is required; no other
database engine is booted and pre-cutover data/sessions were discarded. Internal
numeric SQL IDs are serialized as strings in the API. Institute and admin
sessions are separate: a successful login issues only its own cookie
(`rd_institute_token` or `rd_admin_token`) with its own JWT secret.

## No registration endpoint

There is **no public or admin registration route**. Admin accounts are created
only through the seed scripts:

- `POST /api/v1/auth/register` → `404`
- `POST /api/v1/admin/register` → `404`

The only way an admin is created is `npm run seed:admin`.

## One-time seed flow

1. **Configure the root `.env`** (or the host equivalent):

   ```env
   NODE_ENV=development
   PORT=4000
   DATABASE_URL=mysql://<user>:<password>@<host>:3306/redefine_dev

   JWT_SECRET=<random-string-of-at-least-32-bytes>
   JWT_EXPIRES_IN=8h
   INSTITUTE_JWT_SECRET=<different-random-string-of-at-least-32-bytes>
   COOKIE_SECURE=false

   FRONTEND_ORIGINS=http://localhost:3000
   TRUST_PROXY_HOPS=0

   SEED_ADMIN_EMAIL=owner@your-domain.example
   SEED_ADMIN_NAME=Mehnaz Majeed
   SEED_ADMIN_PASSWORD=replace-with-a-strong-password
   ```

2. **Choose a strong seed password.** The seed refuses weak passwords:

   - minimum 12 characters, maximum 128;
   - at least 3 of: lowercase, uppercase, digit, symbol.

   For example: `MehnazMajeed2026!` (contains lower, upper, digit and symbol).

3. **Deploy the SQL migrations** to the database named in `DATABASE_URL`:
   `npx prisma migrate deploy`

4. **Run the seed script from this repository root:**
   `npm run seed:admin`

   The script reads `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME` and
   `SEED_ADMIN_PASSWORD`, connects to the SQL database in `DATABASE_URL`, hashes
   the password with argon2id (memory ≥ 64 MiB, t = 3) and inserts the admin into
   the `admins` table.

   - It is **idempotent**: if an admin with the same e-mail already exists it does
     nothing and prints that fact. It never overwrites an existing admin.
   - It **never prints the password** (and redacts secrets from error output).
   - In production (`NODE_ENV=production`) it refuses to run unless the exact
     database name from `DATABASE_URL` is confirmed explicitly:

     ```bash
     npm run seed:admin -- --confirm-database=redefine_dev
     ```

5. **Verify the admin login** through `POST /api/v1/auth/login`. The response
   sets the `rd_admin_token` httpOnly cookie and the body contains the admin
   profile only — the token is never returned in the JSON response.

6. **Remove the seed variables** from the environment (`SEED_ADMIN_EMAIL`,
   `SEED_ADMIN_NAME`, `SEED_ADMIN_PASSWORD`) after the first successful admin
   login and restart the backend. Keeping them in a deployed environment is an
   unnecessary credential exposure.

7. **Rotate the password** once the admin is logged in via
   `POST /api/v1/auth/change-password` (current password plus a new password), as
   recommended by the security checklist (§11.1).

## Reset an admin password

Use the reset script to set a new password and revoke every issued session:

```bash
npm run admin:reset-password
```

The script reads `ADMIN_RESET_EMAIL` (or falls back to `SEED_ADMIN_EMAIL`) and
`ADMIN_RESET_PASSWORD` (or falls back to `SEED_ADMIN_PASSWORD`). It refuses weak
passwords, hashes the new password with argon2id, increments the admin
`tokenVersion` in SQL (which revokes all previously issued JWTs) and clears the
login lock state.

Production also requires the explicit database confirmation for the reset:

```bash
npm run admin:reset-password -- --confirm-database=redefine_dev
```

After a reset, no admin session is valid until the admin logs in again.

## Authentication behaviour

### JWT

- Algorithm: HS256, signed with `JWT_SECRET` (minimum 32 bytes in production).
- Lifetime: `JWT_EXPIRES_IN` (default 8 hours).
- Claims: `sub` (numeric SQL admin id serialized as a string) and `tv` (token
  version).
- Delivered exclusively through the httpOnly cookie named by `COOKIE_NAME`
  (default `rd_admin_token`).

### Cookie

| Flag | Value |
| ---- | ----- |
| `httpOnly` | always `true` |
| `secure` | `COOKIE_SECURE` (enable in production) |
| `sameSite` | `lax` |
| `path` | `/` |
| `maxAge` | 8 hours (aligned with the JWT lifetime) |

`POST /auth/logout` clears the cookie and returns
`{ "success": true, "data": { "loggedOut": true } }`.

### Login

- Rate limit: `login` throttler — 5 requests / 15 minutes per IP.
- Failures increment `failedLoginAttempts`; the fifth failure sets
  `lockUntil` to now + 15 minutes.
- While locked, login returns
  `Account temporarily locked. Try again later.`
- After 5 failures the backend enforces the lock; the lock is cleared when an
  attempt comes after the lock expiry.
- Successful login resets failure counters and sets `lastLoginAt`.
- All login failures (unknown e-mail, wrong password, inactive admin) return the
  same generic message: `Invalid email or password`.

### Current admin

- `GET /auth/me` requires a valid cookie. Returns the admin profile including
  `lastLoginAt`.
- The token must be valid, unexpired, and its `tokenVersion` must match the
  stored value.

### Change password

- Requires a valid cookie.
- Verifies the current password (wrong current password → `400`).
- New password: min 12, max 128, must differ from the current, at least 3 of
  lowercase / uppercase / digit / symbol.
- Hashes the new password with argon2id, increments `tokenVersion` and issues the
  rotated cookie — the previous token is immediately invalidated.

## Origin protection

State-changing requests (`POST`, `PATCH`, `PUT`, `DELETE`) to auth/admin routes
with an `Origin` header are checked against `FRONTEND_ORIGINS` (comma-separated
exact origins). Requests whose origin is not allow-listed receive `403`.

## Institute accounts and sessions (phase M5)

Institute accounts are separate from admins and are created through
`POST /api/v1/institute-applications`, not by a seed script. Their registration,
approval state, password hash and login lock fields live in the SQL
`institute_applications` table. An admin approves or suspends an institute and
can issue a temporary password through
`/api/v1/admin/institute-applications/:id`; the password is shown only in that
response, is stored as an Argon2id hash, sets `mustChangePassword`, and revokes
earlier sessions by incrementing `tokenVersion`.

Institute login, logout, current account and password change are under
`/api/v1/institute/auth`. They use HS256 with the separate
`INSTITUTE_JWT_SECRET` and an httpOnly `rd_institute_token` cookie (8 hours by
default). The JWT `sub` claim is the numeric SQL institute id serialized as a
string, `tv` is the token version and `role` is `institute`; an admin cookie does
not authenticate these routes. Only approved, active accounts can log in,
failed attempts are counted atomically and lock the account after five
failures, and password changes rotate the cookie while invalidating older
tokens. Generic login failures and the specific pending/rejected/suspended/locked
messages are unchanged.

Pre-cutover institute sessions are invalid: legacy data and password hashes were
discarded at cutover. `db:sync-indexes` was removed in M10; SQL migrations are the
only schema source.

## Production checklist

- [ ] `JWT_SECRET` is a random value of at least 32 bytes.
- [ ] `INSTITUTE_JWT_SECRET` is a different random value of at least 32 bytes.
- [ ] `COOKIE_SECURE=true` and the backend runs behind HTTPS.
- [ ] `FRONTEND_ORIGINS` lists the exact production frontend origin(s).
- [ ] SQL database uses a least-privilege user and `prisma migrate deploy` has
      been run against the database named in `DATABASE_URL`.
- [ ] Production seed/reset commands include `--confirm-database=<database-name>`.
- [ ] Only `DATABASE_URL` is required for the application to start; no legacy database variables are needed.
