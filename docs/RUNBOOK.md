# Operations Runbook

This runbook covers routine production operations, incident response, admin recovery, and secret rotation for the RE-DEFINE deployment.

## 1. Backups and restore

### SQL database backups

- Use the SQL host's backup/snapshot feature for the production database, including `program_images`.
- Confirm that the backup schedule is enabled before launch.
- Test a restore in a non-production environment before relying on it in a real outage.
- Keep the production `DATABASE_URL` and the admin bootstrap instructions in the owner’s secure repository of operational secrets. `DATABASE_URL` is the only required database setting; no legacy database variables are used.

### Restore steps

1. Stop or isolate the production backend deployment if the database is inconsistent.
2. Restore the latest SQL snapshot or point-in-time backup.
3. Redeploy the backend using the same environment values.
4. Apply pending reviewed migrations with `npm run db:migrate` if the restored revision requires it. Never run `db:migrate:dev`, `db:reset:dev` or `prisma db push` against production.
5. Verify `/api/v1/health`, admin login and institute login after restore.

## 2. Rotating JWT secrets

Two independent secrets are in use. Changing one invalidates only that audience.

- `JWT_SECRET` signs admin JWTs in the `rd_admin_token` cookie.
- `INSTITUTE_JWT_SECRET` signs institute JWTs in the `rd_institute_token` cookie. The app fails fast if it matches `JWT_SECRET`.

1. Generate a strong secret with a secure random source such as:

   ```bash
   openssl rand -base64 48
   ```

2. Update the relevant backend production environment variable (`JWT_SECRET` and/or `INSTITUTE_JWT_SECRET`).
3. Redeploy or restart the backend process.
4. Ask affected users to sign in again.
5. Confirm the old cookie is rejected and the new one accepted for that role only.
6. Confirm the other role’s existing cookies still work if its secret was not rotated.

Impact: previously issued tokens for that audience become invalid because the application cannot validate the old signing key.

## 3. Resetting the admin password

Use the admin reset helper in this repository:

```bash
npm run admin:reset-password
```

This command should be run only when needed for a legitimate account recovery or password reset. The seed values are intended for the first-time bootstrap only.

After reset:

1. Log in through the external frontend's admin panel.
2. Change the password immediately through the admin password-change flow.
3. Remove any `SEED_ADMIN_*` variables from the environment once the reset completes.

## 4. Reading logs and checking health

Use the host dashboard, container logs, or application logs to review failures.

Useful checks:

- `curl -i http://<backend-host>/api/v1/health` returns `status: "ok"` and `database: "up"`
- an authenticated API check, for example `GET /api/v1/auth/me` with a valid admin cookie
- backend container logs for startup failures, SQL connection issues, and validation errors
- proxy logs if rate limiting or TLS issues are suspected
- external frontend repository logs when rewrites or asset delivery fail

## 5. Common incidents

### Database unavailable

- Verify the SQL server is running and the network allow-list is correct.
- Check `DATABASE_URL` and the pool settings in the backend environment.
- Confirm the backend environment contains the correct `PORT` and `TRUST_PROXY_HOPS` values.
- Restart the backend only after the database connectivity issue is resolved.

### Admin cannot log in

- Confirm the cookie is being set on the correct domain and the browser accepts the `Secure` and `SameSite=Lax` settings.
- Check that the backend is receiving the request behind the correct proxy chain.
- Verify that the `JWT_SECRET` still matches the value used when the token was issued.
- Confirm the admin exists in the SQL `admins` table and the password hash was generated successfully.

### Institute cannot log in or is blocked after login

- Confirm the institute application is `approved` and `isActive`; both are checked on every request.
- If the user is on a temporary password, only `/institute/auth/me`, `/logout` and `/change-password` are allowed until the password is changed.
- Confirm the `rd_institute_token` cookie is present and that `INSTITUTE_JWT_SECRET` still matches the value used when the token was issued.
- An admin can reset access with `PATCH /api/v1/admin/institute-applications/:id/account` (deactivate/activate) or `POST /:id/temporary-password`; either action increments `tokenVersion` so old tokens are rejected.
- Five failed logins lock the account for 15 minutes; verify `TRUST_PROXY_HOPS` if several users appear to share a rate-limit bucket.

### Rate limiting blocks legitimate traffic

- Check `TRUST_PROXY_HOPS` and confirm the real client IP is visible to NestJS.
- Review the host/proxy logs for traffic spikes or misconfigured CDN headers.
- Temporarily validate via a local request from the same client IP before changing the production limit values.

### Public forms fail

- Verify the SQL connection is healthy.
- Check the backend `FRONTEND_ORIGINS` value against the actual frontend origin.
- Validate that the request body matches the DTO and the HTML sanitization layer is not rejecting valid input.

## 6. Security reminders

- Never commit `.env` files or production secrets to Git.
- Keep the admin password in the deployment secret manager or host dashboard.
- Keep `JWT_SECRET` and `INSTITUTE_JWT_SECRET` separate; never reuse the admin secret for institute sessions.
- Always rotate the affected key after a suspected leak.
- Remove any temporary seed values after the initial bootstrap.
- Keep `COOKIE_SECURE=true` in production and never place the JWT in `localStorage` or URL query strings.

## 7. Program data cleanup and image storage

Live program image bytes are in the SQL `program_images` table. Any
`program_images` references in `docs/CR04_DATA_CLEANUP.md` concern pre-cutover
data only; legacy data and sessions were discarded at cutover. The old CR-04
cleanup tools were removed in M10 and are not runnable against this codebase;
they were never a backup of live SQL images. Use SQL provider backups instead.
See `docs/IMAGE_STORAGE.md` and `docs/DATABASE_OPERATIONS.md` for the current
storage model, backup guidance and capacity checks.

### Historical CR-04 cleanup order (not runnable)

**Historical note:** This file records the pre-split/combined-project state or phase evidence. Paths, counts and commands referring to `frontend/` or `backend/` are retained only as historical context and are not current setup instructions for this backend-only repository.

`docs/CR04_DATA_CLEANUP.md` is historical. Its owner-approved sequence was
backup → deploy → reviewed wipe → verify → restore-if-needed for pre-cutover data
only. The corresponding scripts were removed in M10. Do not run any of those
commands against current code or any database. For current local cleanup, use
only the guarded `db:reset:dev -- --yes` and regression helpers described in
`docs/DATABASE.md`, against local development/test databases.

### Monitor database size (program images)

`program_images` stores processed WebP binaries in SQL. Each image is capped at
409,600 bytes (400 KB); typical photographic output is ~150–300 KB. Include this
table in the SQL database quota, disk quota, backup size and retention plan. On
cPanel, check both the MySQL database quota and the account disk quota; database
dumps include the binary column.

- `npm run db:info` prints `@@max_allowed_packet` and warns when it is below the
  409,600-byte per-image ceiling. Raise it on the SQL server before uploads fail.
- Image bytes: `SELECT COUNT(*) AS images, SUM(bytes) AS payload_bytes, ROUND(AVG(bytes)) AS avg_bytes, MAX(bytes) AS max_bytes FROM program_images;`
- Table size: `SELECT DATA_LENGTH, INDEX_LENGTH FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'program_images';`
- `SHOW TABLE STATUS LIKE 'program_images';` reports approximate data/index size.
- Track growth rate as programs/images are added, and monitor outbound transfer
  separately. Stable versioned URLs and long-lived public caching reduce repeat
  downloads.

The pre-cutover synthetic measurement was only a lower-bound baseline and does not
describe current SQL storage. Use the SQL queries above for current capacity.

### Migrate images to an external provider

Images are accessed through `ProgramImageStorage`
(`src/programs/image-storage/program-image-storage.ts`), implemented by
`SqlProgramImageStorage`. To migrate to Cloudinary/S3/etc.:

1. Implement `ProgramImageStorage` for the provider with the same
   save/get/metadata/version/remove semantics.
2. Keep endpoint contracts unchanged (`/api/v1/admin/programs/:id/image`,
   `/api/v1/institute/programs/:id/image`, `/api/v1/programs/:slug/image` and
   `imageUrl` fields), including ownership, visibility and cache headers.
3. Add a one-off migration script: read each `program_images.data` value from
   SQL, upload it to the provider, record the provider key and verify hash,
   count and byte-for-byte samples.
4. Switch the `PROGRAM_IMAGE_STORAGE` binding in `ProgramsModule` behind a
   reviewed config/feature flag; keep `SqlProgramImageStorage` as fallback until
   verified.
5. After verification and a SQL backup, retire the table only with owner
   approval. Update `docs/IMAGE_STORAGE.md` and this runbook.
