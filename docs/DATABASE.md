# SQL database design (Phases M2–M12)

**Status:** M12 finalized the database documentation and deployment artifacts;
the SQL design and migration set are unchanged. M2 added the Prisma schema, initial migrations, provider and schema
tests. M3 moved admin accounts and admin authentication to SQL/Prisma. M4 moved
trainer applications and contact messages to SQL/Prisma, including their admin
routes and dashboard statistics. M5 moved institute registration, admin
institute management and institute authentication to SQL/Prisma. M6 moved the
admin-managed categories and locations to SQL/Prisma, including their CRUD routes,
slug/name normalization, program usage counts and public program reference
resolution. M7 moved programs to SQL/Prisma, including all public, admin and
institute routes, review/publication workflow, ownership checks, dashboard counts
and reference validation. M9 moved program images to SQL/Prisma through the same
`ProgramImageStorage` seam, keeping every endpoint, header, URL and API response
unchanged. M10 completed the cutover and M11 removed the remaining legacy database
runtime and shims: MySQL/MariaDB through Prisma is the only runtime data store,
`DATABASE_URL` is required, dashboard SQL behavior has direct unit coverage, and
all local/reset/regression tooling uses Prisma/SQL. IDs stay strings in every HTTP
response and the admin/M1 contract envelopes are preserved; the only intentional
route change is removal of the deprecated `POST /api/v1/business-applications`
alias, which now returns `404`.

The live `registrationType` contract is preserved: both `individual` and
`institute` requests, and all institute-only fields, are stored in SQL. The
legacy `registrationType {$in:[individual,null]}` filter and the old
`passwordHash` code path are intentionally **not** ported. Pre-cutover data and
sessions were discarded at cutover; this is a SQL-only schema.

## Engine and client

- Prisma CLI `7.10.1` (dev) and `@prisma/client` `7.10.1` (runtime), with
  `@prisma/adapter-mariadb` `7.10.1` and the `mariadb` `3.5.4` driver.
- One Prisma provider, `mysql`, used against MySQL and MariaDB.
- Generated client: `src/generated/prisma` (git-ignored; regenerate with
  `npm run db:generate`).
- Config: `prisma.config.ts` reads `DATABASE_URL` and, when present, a
  **local-only** `SHADOW_DATABASE_URL`.
- Pool settings: `DATABASE_POOL_CONNECTION_LIMIT` (default 5),
  `DATABASE_POOL_ACQUIRE_TIMEOUT_MS` (10000),
  `DATABASE_POOL_IDLE_TIMEOUT_MS` (60000). The adapter pins the driver timezone
  to `Z` so `DATE`/`DATETIME(3)` handling is UTC on both engines.
- SQL-backed routes use `ParseIntIdPipe`, including all program and
  category/location routes. Invalid numeric ids produce the same 400 envelope as
  before; IDs remain strings in every HTTP response.

## Tables

All tables use `utf8mb4` / `utf8mb4_unicode_ci` and explicitly `ENGINE=InnoDB`.
Primary keys are `INT AUTO_INCREMENT`; the HTTP layer continues to expose IDs
as strings for ported resources.

```
admins ─┬─< trainer_applications.status_updated_by_id   (SET NULL)
        ├─< institute_applications.status_updated_by_id (SET NULL)
        ├─< institute_applications.approved_by_id       (SET NULL)
        ├─< contact_messages.handled_by_id               (SET NULL)
        └─< programs.reviewed_by_id                      (SET NULL)

trainer_applications ─< trainer_application_skills.application_id (CASCADE)

categories ─< programs.category_id                      (RESTRICT)
locations  ─< programs.location_id                      (RESTRICT)
institute_applications ─< programs.institute_id          (SET NULL)
programs ─< program_images.program_id                    (CASCADE, UNIQUE)
```

All `programs` relationships, including `program_images`, are live from M7/M9.
`program_images.program_id` is the SQL program id; HTTP paths continue to expose
that id as a string.

| Table | Purpose | Key constraints |
|---|---|---|
| `admins` | Admin accounts | unique `email`; lockout/tokenVersion fields |
| `trainer_applications` | Individual and institute trainer applications | unique (`email`, `registration_type`); status ENUM; audit actor FK |
| `trainer_application_skills` | Ordered individual key skills | FK to parent (`CASCADE`); index (`application_id`, `position`) |
| `institute_applications` | Institute identity and login | unique `email`, unique (`email`, `company_name_key`); audit/approval FKs |
| `contact_messages` | Contact form submissions | status ENUM `new`/`handled`; handled-by FK |
| `categories` | Admin-managed program categories | unique `name_key`, unique `slug` |
| `locations` | Admin-managed program locations | unique `name_key`, unique `slug` |
| `programs` | Live programs | unique `slug`; `price DECIMAL(12,2)`; `start_date DATE`; FKs above |
| `program_images` | Optimized WebP bytes | unique `program_id`; `data MEDIUMBLOB` |

Lowercase ENUM values are preserved: `pending`, `contacted`, `approved`,
`rejected`; `new`, `handled`; `individual`, `institute`; `admin`, `institute`.
`currency` stays the string `PKR` because it is part of the public program
contract, not an enum in M2.

Indexes cover the list shapes in `docs/audit/DB_MIGRATION_AUDIT.md`: status +
`created_at DESC`, registration type + status + `created_at DESC`, institute +
`created_at DESC`, program status + publication + start date, source + status,
and category/location lookups.

### M4 trainer and contact behavior

`trainer_applications` now carries the full live contract: `registration_type`,
conditional individual and institute fields, status/audit fields and ordered
`keySkills` in the child table. `TrainerApplicationsService` creates the parent
and skill rows in one transaction, trims/de-duplicates/caps skills at 20, and
maps a duplicate (`email`, `registration_type`) `P2002` to the existing friendly
409 response. A failed skill insert rolls the application back.

`ContactService` keeps the public POST and the admin list/detail/PATCH routes
unchanged. Handling a message stamps `handled_at`/`handled_by_id` in a
transaction; reopening clears both. Admin lists preserve pagination meta,
status filters, date ranges, allow-listed sorting and search across the same
fields as before.

All list searches use parameterized Prisma `contains` filters. `%`, `_` and
`\` are escaped by `escapeLikePattern` so they are literal characters rather
than SQL `LIKE` wildcards. `sortBy`/`order` are allow-listed and invalid values
fall back to `createdAt DESC`; injection payloads in ids are rejected by the
pipes.

### M5 institute behavior

`institute_applications` is now the live source of truth for registrations,
login accounts and admin management. Registration hashes the submitted password
with argon2id in SQL; a duplicate-email `P2002` race still maps to the original
409 response. Admin list/detail, status/review-note updates, account suspension
and temporary-password issuance use parameterized Prisma calls. Approval writes
the actor and timestamps in one transaction, details never expose the password
hash, and a temporary password is returned only by its issuing response and
invalidates older tokens by incrementing `tokenVersion`.

`InstituteAuthService` loads the same SQL record by e-mail or numeric id. Its
cookie/JWT contract is unchanged (`sub` is the SQL id serialized as a string,
`tv` is the token version, `role` is `institute`); generic `401` failures and
the specific pending/rejected/suspended/locked `403`/`401` messages are
preserved. Failed-login counters and lock expiry are updated atomically,
successful login clears them and records `lastLoginAt`, and a password change
rotates the cookie while revoking earlier JWTs. Pre-cutover institute sessions
ended at cutover; legacy data and password hashes were discarded.

Program institute ownership is a SQL relation from M7. Public visibility joins
the owning institute directly, so eligibility and company names no longer need
an id-list shim. Dashboard institute counts, the latest five institutes and all
program status metrics use Prisma.

### M6 category and location behavior

`categories` and `locations` are now the live source of truth for admin CRUD,
public program detail/filter options and program create/update reference checks.
Admin routes keep the same paths, guard, throttling and envelopes. Names are
HTML-stripped by the DTO, repeated whitespace is collapsed, and case-insensitive
duplicates are rejected through unique lowercase `name_key` columns. Lengths
stay `2–60` for categories and `2–80` for locations. Slugs are generated from
the original name with a random suffix on creation and never change on rename.
Admin lists are sorted by name and include `programCount`; numeric SQL ids are
serialized as strings.

Duplicate `P2002` errors map to the original friendly `409` envelope. Deletes
are protected by SQL `program.count` relation counts and by `P2003` foreign-key
restriction races; both map to the same `409` "in use" envelope. Program
creation/update validates category/location IDs against SQL, and program
detail/filter options resolve SQL refs through Prisma joins. The temporary
usage-count and reference-resolution shims are removed.

`npm run db:seed:categories` ports the six reviewed default categories to SQL.
It is a dry run by default and requires `--apply` to write; it is idempotent and
case-insensitive, and never creates names other than the reviewed six. The old
`categories:import-defaults` script is removed.

### M7 program behavior

`ProgramsService` now reads and writes the SQL `programs` table for all public,
admin and institute routes. Slugs are still generated from the title plus six
random characters and regenerated on title edits. Institute-created programs are
pending and unpublished; admin-created programs are approved and published by
default. Institute edits reset approval and publication in one transaction,
admin edits preserve status and ownership, review writes the audit actor and
timestamp, publish only accepts approved programs, and deletes are hard deletes
that also remove images through `ProgramImageStorage`.

Ownership is enforced in every institute query by matching the SQL
`institute_id`. Public visibility requires approved + published status, an
existing category/location relation, and either admin source or an approved,
active owning institute. Public responses use an explicit field whitelist and
keep the 500-item cap, `startDate`/`title` ordering, literal `LIKE` search and
identical hidden-case 404s. `ProgramReferencesService` validates numeric string
ids, maps unknown references to `422`, and preserves the `{id,name,slug}` public
and `{id,name}` admin/institute shapes.

`ProgramImageStorage.versionHashes` supports batched public image URLs by
reading only `program_id` and `sha256` from SQL. M9 binds the interface to
`SqlProgramImageStorage`: one transaction upserts the `program_images` row,
binary bytes are selected only for explicit image responses, and every metadata
read excludes `data`. The legacy image storage adapter and schema are removed.

### M9 program image behavior

`SqlProgramImageStorage` uses one parameterized Prisma `upsert` inside a
transaction to replace images atomically. `get()` selects `data` only for
preview/public serving; `getMeta()`, `getMetas()` and `versionHashes()` select
only the hash metadata. Normal program queries use `PROGRAM_SCALAR_SELECT` and
never select the image relation or binary column. `remove()` is idempotent, and
`program_images.program_id` cascades on program deletion.

The original processing pipeline, 5 MB upload limit, 1200x750 WebP output,
400 KB ceiling, SHA-256 versioning, headers, URLs, throttles and ownership checks
are unchanged. `npm run db:info` now also checks `@@max_allowed_packet` against
the 409,600-byte stored-image ceiling. See `docs/IMAGE_STORAGE.md` for capacity,
quota and external-provider migration guidance.

The SQL image fixture adapter that keeps the legacy e2e shape is a test-only
fixture helper. The legacy `program_images` data tools were removed in M10; they
were never part of live image storage.

### M10 runtime and tooling

`DatabaseModule` is no longer registered in `AppModule`. `GET /api/v1/health`
uses only `PrismaService.ping()` (`SELECT 1`) and keeps the unchanged
`{status:'ok', database:'up'}` envelope, returning `503` when SQL is unavailable.
`DATABASE_URL` is the only required database setting outside tests; no legacy
database variables are used at runtime.

The npm surface is now `db:generate`, `db:migrate`, `db:migrate:dev`,
`db:reset:dev`, `db:info`, `db:seed:categories`, `seed:admin` and
`admin:reset-password`. `db:sync-indexes` and all `programs:*` tools are removed.
`npm run db:reset:dev -- --yes` drops and recreates one local development/test
database and then runs `prisma migrate deploy`; it refuses non-local hosts,
production mode, unsafe identifiers and missing `--yes`. No credential is logged.

`docker-compose.db.yml` starts local MySQL 8.0 and MariaDB 10.11/11.4 services
with passwords supplied from the environment. The regression stack recreates a
local `redefine_regression` database, applies Prisma migrations, seeds the admin
from `SEED_ADMIN_*`, and cleans only `e2e`-prefixed rows with parameterized SQL
deletes after explicit `--yes` and local/test-database checks.

### M12 final documentation

The migration set remains the three reviewed directories listed below; M12 added
no schema, migration, dependency or application-code change. The tracked root
`.env.production.example` is a placeholders-only inventory that must be split
into the backend and frontend environments on the host. Final operational
references are `docs/LOCAL_DEVELOPMENT.md`, `docs/DEPLOYMENT.md`,
`docs/DEPLOYMENT_CPANEL.md`, `docs/DATABASE_OPERATIONS.md` and `docs/RUNBOOK.md`.

cPanel-specific host facts are deliberately not asserted. The exact MariaDB
version, Node.js Selector versions, SSH access, Remote MySQL requirements,
memory/process limits, disk quota and `max_allowed_packet` are marked “to confirm
with the host” in `docs/DEPLOYMENT_CPANEL.md` and recorded as Q-20–Q-26 in
`docs/DECISIONS.md`.

## Migrations

1. `prisma migrate dev --name <change>` against the local MySQL container.
2. Review the generated SQL in `prisma/migrations/<timestamp>_<name>/`.
3. `prisma migrate deploy` in staging/production. Never run `migrate dev`,
   `migrate reset` or `db push` against a non-test database.
4. `npm run db:info` prints the engine version, table count, engine/collation per
   table and `@@max_allowed_packet` (minimum 409,600 bytes for one stored image).

The initial migration is `20261126113713_init`. A follow-up migration
`20261126114500_engine_innodb` pins `ENGINE=InnoDB` explicitly on every table.
M4 adds `20261126130000_trainer_port`, which replaces the single-email trainer
unique index with the composite (`email`, `registration_type`) index, adds the
live trainer fields and creates `trainer_application_skills` with an `ON DELETE
CASCADE` foreign key. Reviewed SQL contains **no** `utf8mb4_0900_*` collation and
no JSON, UUID, trigger or stored-procedure use. M5 needs **no new migration**:
`institute_applications` was already created with its unique indexes, audit
foreign keys and login/lockout columns in the reviewed migration set. M6 needs
**no new migration**: `categories` and `locations` were already created with
their unique `name_key`/`slug` indexes and program foreign keys in the reviewed
migration set. M7 needs **no new migration**: `programs`, its indexes/foreign
keys and `program_images` were already created in the reviewed migration set. M9
also needs **no new migration**: the existing `program_images` table already has
`MEDIUMBLOB data`, a unique `program_id` and `ON DELETE CASCADE`.

CR-02 leftovers tied to trainer applications and contact messages were removed
in M4: the trainer and contact legacy schemas/services and their schema specs,
the `db:migrate-cr02` script and npm command, their `sync-indexes` registrations
and their `regression-cleanup` collections. M5 removes the equivalent institute
leftovers: the legacy institute schema/shim specs, institute index registration,
`db:migrate-institutes`, its migration script and the `regression-cleanup`
institute collection. M6 removes the equivalent category/location leftovers: the
legacy category/location schemas, their `sync-indexes` registrations and the old
`categories-import-defaults` script and spec. M7 removes the equivalent program
leftovers: the legacy program service/registrations, the institute-id and
category/location usage shims, and the legacy dashboard program counts. M9 removes
the legacy image schema/registration and adapter, and makes `db:sync-indexes` a
harmless no-op because no application indexes remain to synchronize. M10 removes
`db:sync-indexes` entirely and unregisters `DatabaseModule`. M11 removes the
remaining schema/test fixture tokens and legacy id/error adapters, leaving
Prisma/SQL as the only data layer.

## Error mapping

`P2002` → `409 Conflict` ("A record with this value already exists"),
`P2025` → `404 Not Found` ("Record not found"), `P2003` → `409 Conflict`
("Related record is in use"). The generic mapping is in
`src/common/utils/prisma-error.util.ts` and is applied by `AllExceptionsFilter`,
so the existing error envelope is unchanged. Trainer duplicate applications use
the original friendly 409 message from the service; category/location duplicate
`P2002` and delete-restriction `P2003` are converted inside their SQL services
to the original friendly 409 envelopes. Program image writes use the same
parameterized Prisma error path; no legacy database error mapping remains in the
image flow.

## Health check

`GET /api/v1/health` still returns only `{status:'ok',database:'up'}`. Since M10
it pings SQL only with a parameterless `SELECT 1` and returns `503` when that
fails. SQL is the source of truth for admins, trainer applications, contact
messages, institutes, categories, locations, programs and program images.

## Testing

- `npm run test:db:mysql` deploys migrations to a fresh `redefine_test_mysql_*`
  database on the local MySQL 8.0 container and runs the schema, admin,
  trainer/contact, institute, category/location, program and program-image suites.
- `npm run test:db:mariadb` does the same for MariaDB 10.11 and 11.4.
- The SQL suite uses `vitest.config.sql.ts` with a 120s hook timeout. The normal
  unit config excludes `test/sql/**`, so `npm run test` remains database-free.
- The suite covers constraints, FK actions, defaults, lowercase enums, Unicode,
  a 400 KB `MEDIUMBLOB`, `DECIMAL`, `DATE` under `UTC` and `Asia/Karachi`,
  millisecond timestamps and transaction rollback. M4 adds SQL assertions for
  composite trainer uniqueness, skill cascades, wildcard escaping and the
  handled/reopened contact audit rules. M5 adds Argon2id hash storage, `P2002`
  conflict mapping, literal `LIKE` searches, transactional audit writes,
  temporary-password reveal/hash, atomic lockout and JWT revocation. M6 adds SQL
  CRUD, duplicate/race `409` mapping, Unicode case-insensitive names,
  foreign-key delete protection and category seed idempotency. M7 adds SQL
  program CRUD, workflow/ownership checks, public visibility, literal wildcard
  search, the 500-item cap, reference counts and dashboard status counts. M9
   adds SQL image upsert/transaction, 400 KB byte round-trip, metadata-only
   reads, rollback, cascade and program-query select assertions. M10 adds
   dashboard unit coverage for `groupBy`, bounded explicit recent selects,
   string IDs and parallel queries, plus `db-reset-dev` safety coverage.
- Unit specs cover SQL services, `ParseIntIdPipe`, `escapeLikePattern`, the SQL
  institute JWT strategy and SQL category seed behavior.
- E2E and M1 contract suites still assert the same envelopes, IDs as strings,
  dashboard shape and SQL-injection inertness. Numeric not-found fixtures
  changed to `institute: 999999996`, `trainer: 999999997`,
  `contact: 999999998`, `category: 999999995`, `location: 999999994` and
  `program: 999999993`; the removed `/business-applications` alias now expects
  `404`. E2E fixtures seed programs, institutes, categories, locations and images
  through SQL adapters that keep the old fixture shape only for tests;
   image fixtures are SQL-backed and the image e2e suite also asserts a
   byte-for-byte upload/preview round trip.
- Test databases are created and dropped only on localhost with generated
  names; no production or shared database is touched.

## Remaining work

No application or schema work remains: admins, trainer applications, contact
messages, institutes, categories, locations, programs and program images all use
Prisma/SQL, and MySQL/MariaDB via `DATABASE_URL` is the only runtime data store.
The legacy image adapter/schema, runtime boot, health ping, `PrismaService`
fallback, obsolete index-sync and program data tools are removed. The former
test-only fixture helpers, legacy invalid-reference pipe, audit-name adapter and
SQL program/category/location fixture tokens were removed in M11. No
usage-count shims, institute-id shims or legacy dashboard reads remain.
Pre-cutover data and sessions were discarded at cutover and are intentionally
invalid. The only remaining items are owner/host deployment confirmations,
tracked in `docs/DEPLOYMENT_CPANEL.md` and questions Q-20–Q-26.
