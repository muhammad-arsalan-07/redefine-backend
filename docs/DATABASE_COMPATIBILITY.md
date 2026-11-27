# Database compatibility and final QA (M13)

**Historical note:** This file records the pre-split/combined-project state or phase evidence. Paths, counts and commands referring to `frontend/` or `backend/` are retained only as historical context and are not current setup instructions for this backend-only repository.

**Status:** verified locally on three containerized engines. This is not a claim
about the owner's cPanel host. Production-host compatibility is proven only after
`docs/CPANEL_STAGING_CHECKLIST.md` passes on the real staging database.

## 1. Test engines and fresh-database migration check

All engines ran through the same Prisma 7.10.1 `mysql` provider and
`@prisma/adapter-mariadb` driver adapter. Each suite created a uniquely named,
local `redefine_test_%` / `redefine_m13_%` database, applied the reviewed
migrations with `prisma migrate deploy`, and dropped only that generated database
afterwards. No development or production database was reset.

| Matrix label | Container image | Server reported by `SELECT VERSION()` / `db:info` | `max_allowed_packet` |
|---|---|---|---:|
| MySQL 8.4 | `mysql:8.4` (pulled for M13) | `8.4.13` | 67,108,864 bytes |
| MariaDB 10.11 | `mariadb:10.11` | `10.11.19-MariaDB-ubu2204` | 16,777,216 bytes |
| MariaDB 11.4 | `mariadb:11.4` | `11.4.13-MariaDB-ubu2404` | 16,777,216 bytes |

Fresh-database result on every engine: the same three migrations applied in the
same order (`20261126113713_init`, `20261126114500_engine_innodb`,
`20261126130000_trainer_port`), `prisma migrate status` reported
“Database schema is up to date!”, `db:info` reported 9 base tables, and every
table was `InnoDB / utf8mb4_unicode_ci` with no `utf8mb4_0900_*` collation. No
migration difference or engine-specific DDL failure was observed.

The M1 compose file also still contains MySQL 8.0 (`8.0.46`); M13 added a
separate MySQL 8.4 service on host port 3310 because the acceptance matrix asked
for 8.4. MySQL 8.0 is not part of the final matrix. No owner-reported MariaDB
version other than 10.11/11.4 was supplied, so no additional host version was testable.

## 2. Results matrix

| Suite / command | MySQL 8.4.13 | MariaDB 10.11.19 | MariaDB 11.4.13 |
|---|---|---|---|
| Backend unit — `npm run test` | 22 files / 115 tests passed (database-independent, run once) | same run | same run |
| Backend live SQL — `npm run test:db:mysql84`, `test:db:mariadb1011`, `test:db:mariadb114` | 7 files / 58 tests passed | 7 files / 58 tests passed | 7 files / 58 tests passed |
| Backend e2e — `npm run test:e2e -- --no-file-parallelism` with `SQL_TEST_TARGET` | 18 files / 473 tests passed | 18 files / 473 tests passed | 18 files / 473 tests passed |
| Contract subset inside e2e (4 contract specs, 56-endpoint contract) | 4 files / 174 tests passed | 4 files / 174 tests passed | 4 files / 174 tests passed |
| External frontend repository regression (historical) — `npm run test:regression` with `REGRESSION_SQL_ADMIN_URL` | 21 tests passed | 21 tests passed | 21 tests passed |
| Fresh `prisma migrate deploy` + `db:info` | passed | passed | passed |

The e2e run includes the contract specs; the separate contract command was run
per engine to record the contract result explicitly. The regression suite used
`e2e-` prefixed data and its global teardown removed only those rows after each run.

## 3. Behavior checks

These checks were exercised by the live-SQL and backend/frontend e2e suites on
each engine listed above.

| Check | Evidence |
|---|---|
| Collation and case-insensitive uniqueness | `test/sql/schema.spec.ts` (9 InnoDB `utf8mb4_unicode_ci` tables; unique email/name key/slug constraints); `test/sql/categories.spec.ts` (Unicode case-insensitive duplicates) |
| `LIKE` search with `%`, `_` and injection-shaped input | `test/sql/trainer-contact.spec.ts`, `test/sql/institutes.spec.ts`, `test/sql/programs.spec.ts`; `escape-like-pattern.spec.ts` |
| `DECIMAL(12,2)` and DATE under UTC + Asia/Karachi | `test/sql/schema.spec.ts` with `test/support/sql-date-probe.mjs` |
| ENUM values | `test/sql/schema.spec.ts` now asserts the exact lowercase value set for all six ENUM columns and rejects an unknown value |
| MEDIUMBLOB at image ceiling | `test/sql/schema.spec.ts` (400 KB / `MEDIUMBLOB`) and `test/sql/program-images.spec.ts` (`PROGRAM_IMAGE_MAX_STORED_BYTES`) |
| `max_allowed_packet` | `test/sql/schema.spec.ts` now asserts the server packet limit is at least `PROGRAM_IMAGE_MAX_STORED_BYTES`; values are in section 1 |
| Unicode (Urdu, emoji, accented/CJK text) | `test/sql/schema.spec.ts` and `test/sql/categories.spec.ts` |
| FK `CASCADE`, `RESTRICT`, `SET NULL` | `test/sql/schema.spec.ts`, `test/sql/categories.spec.ts`, `test/sql/program-images.e2e-spec.ts` |
| Transaction rollback | `test/sql/schema.spec.ts`, `test/sql/trainer-contact.spec.ts`, `test/sql/program-images.spec.ts`, `test/sql/institutes.spec.ts` |
| Concurrent unique-constraint races | `test/sql/categories.spec.ts`, `test/trainer-applications.e2e-spec.ts` |
| Lockout counters under concurrency | `test/sql/admins.spec.ts`, `test/sql/institutes.spec.ts`, `test/auth.e2e-spec.ts`, `test/institute-auth.e2e-spec.ts` |
| Pool exhaustion with a small connection limit | New `test/sql/schema.spec.ts` case: one-connection pool held by a transaction, queued query times out, later query succeeds |

## 4. Security and end-to-end checks

| Check | Evidence |
|---|---|
| SQL injection in string/body, id, sort, order, filter, search | DTO allow-lists and `ParseIntIdPipe` units; `test/sql/trainer-contact.spec.ts`, `test/sql/institutes.spec.ts`, `test/sql/programs.spec.ts`; `test/contact-messages.e2e-spec.ts`, `test/trainer-applications.e2e-spec.ts` |
| SQL injection in login fields | New cases in `test/auth.e2e-spec.ts` and `test/institute-auth.e2e-spec.ts`: tautology payloads produce generic 401/422, no cookie and no SQL/stack internals |
| `sortBy` / `order` allow-lists | `pagination-query.dto.spec.ts`, `contact.service.spec.ts`, `trainer-applications.service.spec.ts`, plus e2e injection cases |
| Route-guard enumeration (admin, institute, public) | `test/cr03-security.e2e-spec.ts`, `frontend/e2e/cr03-security.spec.ts`, `frontend/src/middleware.test.ts` |
| Admin and institute cookies are not interchangeable | `test/cr03-security.e2e-spec.ts`, `test/institute-auth.e2e-spec.ts` |
| Institute A cannot access institute B's programs/images | `test/sql/programs.spec.ts`, `test/institute-programs.e2e-spec.ts`, `test/program-images.e2e-spec.ts` |
| Institutes cannot change their own status or program status | Program server-owned fields in `test/institute-programs.e2e-spec.ts`; new registration cases in `test/institute-applications.e2e-spec.ts` and `test/trainer-applications.e2e-spec.ts` reject `status` and audit/account fields |
| Stored XSS renders as text | `test/cr03-security.e2e-spec.ts`, `frontend/e2e/cr03-security.spec.ts` |
| Upload attack set | `test/program-images.e2e-spec.ts`: spoofed type, oversize, SVG, animated, corrupt, too-small and decompression-bomb inputs |
| Error leakage | `all-exceptions.filter.spec.ts`, `test/cr03-security.e2e-spec.ts`, `frontend/e2e/cr03-security.spec.ts` |
| Password hashes / binary data in responses or logs | `test/sql/institutes.spec.ts`, `test/auth.e2e-spec.ts`, `test/institute-auth.e2e-spec.ts`, `test/sql/programs.spec.ts`, `test/sql/program-images.spec.ts` |

The 21-test external frontend repository regression suite historically covered
the full browser lifecycle on each engine: admin setup, institute registration/approval, program and image review,
public catalogue and filter visibility, unpublish/suspension behaviour, trainer
registration, contact form and both logins.

## 5. Other M13 gates

The table below records historical combined-repository gate results. Frontend
commands and content checks belong to the external frontend repository; there is
no `check:content` script in this backend repository.

| Command | Result |
|---|---|
| `backend: npm run lint`, `npm run typecheck`, `npm run build` | passed |
| `backend: tsc --noEmit -p tsconfig.json` | exit 1 with the same 12 test-typing errors as M12; `docs/audit/TSC_BASELINE.txt` lists 43 historical errors. No application source error and no new error |
| `frontend: npm run lint` | passed with 2 pre-existing React Hook Form warnings |
| `frontend: npm run typecheck`, `npm run build` | passed; middleware-legacy and hero-video warnings remain |
| `frontend: npm run test` | 83 files / 463 tests passed |
| Clean-checkout verification | `npm ci` in both apps, `db:generate`, both builds, fresh `prisma migrate deploy`, `migrate status` and `db:info` on MySQL 8.4.13 passed; 3 migrations and 9 InnoDB `utf8mb4_unicode_ci` tables |
| `npm audit --omit=dev` (frontend) | 0 vulnerabilities |
| `npm audit --omit=dev` (backend) | **3 high findings** (`effect <=3.22.0` through `@prisma/config` / `prisma` from `@prisma/client@7.10.1`). `npm audit fix --force` proposes a breaking Prisma 6 downgrade; not applied in M13. Remaining owner decision. |
| MongoDB references | none in `backend/src`, `backend/test`, `backend/scripts`, `frontend/src`, `frontend/e2e` or `docker-compose.dev.yml`. Historical `docs/audit/*` files intentionally mention the pre-M11 architecture. |

`npm run test:e2e` with the default frontend Playwright config could not be used
for the standalone smoke spec on this machine: the full Chromium download did not
complete, while the already-installed `chromium-headless-shell` is used by the
regression config. The regression suite therefore supplied the Playwright e2e
evidence on all three engines (historical evidence from the combined repository;
now external frontend repository work). Current backend verification uses
`curl -i http://<backend-host>/api/v1/health` and an authenticated API check;
frontend smoke/content checks belong to the external frontend repository.

## 6. Untested / owner-gated

- The real cPanel MariaDB version, Node.js Selector versions, SSH access,
  Remote MySQL rules, memory/process limits, disk quota and actual
  `max_allowed_packet` are still owner confirmations (Q-20–Q-27).
- No host-reported MariaDB 10.6 (or other) version was supplied, so none was tested.
- No production deployment is approved by this document. The staging checklist
  must pass first.
- Optional GitHub Actions service-container workflow was not added; no `.github/`
  directory exists and adding CI is outside this phase.
