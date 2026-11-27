# Program Image Storage (CR-04 image pipeline; SQL storage from M9)

## Overview

Program images are processed server-side and stored as binary data in the SQL
`program_images` table. Persistence sits behind the `ProgramImageStorage`
interface, so controllers, response mappers, the public binary route and the
admin/institute preview routes do not depend on the storage engine. The M9
implementation is `SqlProgramImageStorage`; a future Cloudinary/S3 provider can
replace the binding without changing endpoint contracts.

MySQL/MariaDB through Prisma is the only store for live program image bytes. The
legacy `program_images` data tools were removed in M10;
`docs/CR04_DATA_CLEANUP.md` is a historical record only.

**Historical note:** This file records the pre-split/combined-project state or phase evidence. Paths, counts and commands referring to `frontend/` or `backend/` are retained only as historical context and are not current setup instructions for this backend-only repository.

## Data model

Table: `program_images` (MySQL/MariaDB, InnoDB, `utf8mb4_unicode_ci`).

| Column | Type | Notes |
|---|---|---|
| `id` | `INT AUTO_INCREMENT` | Internal primary key |
| `program_id` | `INT` | Unique FK to `programs.id`, `ON DELETE CASCADE` |
| `content_type` | `VARCHAR(50)` | Always `image/webp` |
| `data` | `MEDIUMBLOB` | Processed WebP binary |
| `width` | `INT` | Stored width, always `1200` |
| `height` | `INT` | Stored height, always `750` |
| `bytes` | `INT` | Stored WebP byte size |
| `sha256` | `VARCHAR(64)` | SHA-256 of stored bytes; first 8 chars drive `?v=` cache busting |
| `created_at` / `updated_at` | `DATETIME(3)` | Row timestamps |

SQL numeric IDs are internal. HTTP paths and responses keep exposing program
IDs as strings. Program rows do **not** embed image binaries; normal program
queries use an explicit scalar select and never select the image relation or
`data`. The binary column is read only for explicit image preview/public
responses. Metadata and version-hash reads select only `program_id` and
`sha256`.

## Storage behavior

- `save()` performs one parameterized Prisma `upsert` inside one transaction,
  keyed by `program_id`. Replacing an image updates the existing row rather than
  creating a second row; a failed write rolls back.
- `get()` loads the binary only for explicit image serving.
- `getMeta()`, `getMetas()` and `versionHashes()` never load `data`.
- `remove()` deletes by program id; deleting the parent program also cascades to
  the image row.
- Image buffers are never logged.
- Institute ownership is enforced by the existing service/controller checks on
  every institute image route; public image visibility uses the same rules as
  the public program API.

## Upload limits and validation

- Multipart field: `image`
- Multipart upload limit: 5 MB
- Accepted formats: JPEG, PNG and WebP, detected from actual file content rather
  than the filename or client MIME type
- Rejected: SVG, GIF, animated images/animated WebP, corrupt or undecodable
  files, unsupported formats and images below the minimum dimensions
- Input pixel limit: 40 megapixels (`limitInputPixels`)
- Minimum dimensions: 600x375

## Processing pipeline

The processing pipeline is unchanged by M9:

1. Validate actual file content and decode with `sharp`.
2. Reject unsupported, animated, corrupt, too-small or over-pixel-limit inputs.
3. Auto-rotate by EXIF orientation.
4. Strip metadata.
5. Resize with cover crop to exactly 1200x750.
6. Encode WebP at quality 80.
7. If the result exceeds 400 KB, re-encode at lower quality until it fits.
8. Never store an image over `PROGRAM_IMAGE_MAX_STORED_BYTES` (409,600 bytes).
9. Save the processed WebP bytes and SHA-256 hash in `program_images`.

## Expected size and database capacity

Typical processed images are expected to be roughly **150–300 KB** each at
1200x750 WebP, with a hard ceiling of 400 KB. At that range, 0.5 GB holds about
1,700–3,400 images before indexes and other tables; measure real content rather
than relying on the estimate.

`data` uses `MEDIUMBLOB`, but the application ceiling is intentionally much
smaller than the column maximum. Keep that ceiling so backups, replication and
response sizes stay predictable.

The MySQL/MariaDB `max_allowed_packet` setting must be at least 409,600 bytes
for one full image write. `npm run db:info` prints the current value and warns
when it is too small. On cPanel or another managed host, raise this in the SQL
configuration panel or ask the host to do so before enabling uploads.

On cPanel hosts, include this table in the **SQL database** quota, disk quota,
backup retention and dump-size estimates, not just any legacy database estimate.
Each database export or backup copy includes the binary column. If image volume
approaches the host's database quota or backup window, move to external object
storage using the migration path below rather than increasing blob sizes.

Monitor live usage with SQL:

```sql
SELECT COUNT(*) AS images,
       SUM(bytes) AS payload_bytes,
       ROUND(AVG(bytes)) AS avg_bytes,
       MAX(bytes) AS max_bytes
FROM program_images;

SELECT TABLE_NAME,
       ROUND(DATA_LENGTH / 1048576, 2) AS data_mb,
       ROUND(INDEX_LENGTH / 1048576, 2) AS index_mb,
       ROUND((DATA_LENGTH + INDEX_LENGTH) / 1048576, 2) AS total_mb
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'program_images';

SELECT @@max_allowed_packet;
```

`SHOW TABLE STATUS LIKE 'program_images';` also reports approximate data and
index sizes. Public image responses are cacheable with immutable versioned
URLs; monitor outbound transfer separately from database storage.

## Endpoints

The HTTP surface is unchanged:

- `PUT /api/v1/institute/programs/:id/image` — institute owner only; replaces the image; an approved/rejected program returns to `pending` with `isPublished=false`.
- `DELETE /api/v1/institute/programs/:id/image` — institute owner only; removes the image and resets approval/publication.
- `GET /api/v1/institute/programs/:id/image` — institute owner preview; `Cache-Control: private, no-store`.
- `PUT /api/v1/admin/programs/:id/image` — admin; replaces the image without changing program status.
- `DELETE /api/v1/admin/programs/:id/image` — admin; removes the image without changing program status.
- `GET /api/v1/admin/programs/:id/image` — admin preview; `Cache-Control: private, no-store`.
- `GET /api/v1/programs/:slug/image` — public binary only when the program is visible by the same rules as the public program APIs; otherwise an identical 404. Headers include `Content-Type: image/webp`, `X-Content-Type-Options: nosniff`, `ETag` and long-lived public caching.

Upload routes keep the existing named `upload` throttler limits.

## Response `imageUrl`

- Public: `/api/v1/programs/<slug>/image?v=<first 8 chars of sha256>` or `null`
- Admin: `/api/v1/admin/programs/<id>/image?v=<first 8 chars of sha256>` or `null`
- Institute: `/api/v1/institute/programs/<id>/image?v=<first 8 chars of sha256>` or `null`

Binary data and full hashes are not exposed in normal JSON program payloads.

## Backups and cleanup

- Admin and institute hard deletes remove the associated image through the
  storage interface; the SQL foreign key also cascades on program deletion.
- SQL provider backups/dumps must include `program_images`. The legacy
  `programs:backup`, `programs:wipe` and `programs:restore` tools were removed in
  M10; they operated on pre-cutover data only and were never a backup of live SQL
  images. Pre-cutover data and sessions were discarded at cutover.
- `npm run db:info` is the pre-deploy check for engine, tables and
  `max_allowed_packet`.

## Verification

- `npm run test:e2e` includes byte-for-byte upload/preview assertions and keeps
  the validation, ownership, visibility, cache-header and rate-limit checks.
- `npm run test:db:mysql` and `npm run test:db:mariadb` run
  `test/sql/program-images.spec.ts`, covering transactional upserts, 400 KB
  storage, byte round trips, metadata-only reads, rollback, idempotent removal
  and FK cascade.
- `test/sql/programs.spec.ts` asserts that ordinary program queries select no
  image relation or binary column.

## Migration path to external provider

1. Implement `ProgramImageStorage` for the provider while preserving the
   `programId` key and SHA-256/version semantics.
2. Backfill by reading each SQL `program_images.data` value, uploading it to the
   provider, storing the provider key and verifying hash/count parity.
3. Swap the Nest binding for `PROGRAM_IMAGE_STORAGE` behind a reviewed config or
   feature flag; keep `SqlProgramImageStorage` as the fallback until verified.
4. Preserve all endpoint paths, response headers, `imageUrl` values, visibility
   checks and ownership rules. Redirect or proxy provider bytes only if needed.
5. After verification and a database backup, retire the SQL table only with
   owner approval and update this document and the runbook.
