# CR-04 — Phase 0 Read-Only Audit

**Historical note:** This file records the pre-split/combined-project state or phase evidence. Paths, counts and commands referring to `frontend/` or `backend/` are retained only as historical context and are not current setup instructions for this backend-only repository.

**Date:** 2026-11-22
**Branch:** `cr04/phase-00-audit` (created from `ui/navbar-update`; no audit commit made yet)
**Scope:** preparation for CR-04 only. No application source, configuration, dependency, seed/data or database content was changed. The only file created is this report.

> Historical document: MongoDB was replaced by MySQL/MariaDB through Prisma and completely removed in M11; all Mongo statements below describe the pre-migration tree only.
**Database rule:** all database queries below were throwaway, read-only and executed only against the **development** database `redefine_dev`. **No production database was contacted and no production data was touched.**
**Documents read first:** `PROJECT_BLUEPRINT.md` (full), `docs/DECISIONS.md`, and the pre-existing `docs/audit/CR04_AUDIT.md` (not found — this is the first version).

---

## A. Git

### A.1 Branch and working tree

| Item | Finding |
|---|---|
| Current branch | `cr04/phase-00-audit` (created for this phase) |
| Base branch | `ui/navbar-update` at `4638228` |
| `git status --porcelain=v1` before audit | Empty — clean tree; no modified or untracked files to list |
| `git status --porcelain=v1` after all baseline commands | Empty — builds/tests produced only ignored artefacts |
| Stashes (`git stash list`) | **None** |
| Tags (`git tag --list`) | `pre-cr03-baseline` only |
| Local branches (for context) | `cr03/phase-00-audit` … `cr03/phase-14-qa-security`, `feature/cr-01-homepage-redesign`, `feature/cr-02-partner-registration`, `fix/cr-01c-stats-calendar-heading`, `fix/institute-nav-active-tab`, `main`, `ui/institute-login-layout`, `ui/navbar-update`, `ui/registration-login-consistency`, `cr04/phase-00-audit` |
| Remote refs | `remotes/origin/HEAD -> origin/main`, `remotes/origin/main` |

Rule 3 was satisfied before any inspection: the tree was clean. No unexpected changes were found at any point, so nothing was overwritten.

### A.2 Last 30 commits (`git log -30 --oneline --decorate`)

```text
4638228 (HEAD -> ui/navbar-update) ui: navbar links, action buttons and calendar placeholder page
3b74c2b (ui/registration-login-consistency) ui: align registration and institute login with the site design system
0c5cf54 (ui/institute-login-layout) ui: institute login page uses public layout and registration styling
6aa6c44 (fix/institute-nav-active-tab) fix: institute nav shows only the current tab as active
527788b (cr03/phase-14-qa-security) cr03-phase-14: e2e security regression and docs
808c2bb (cr03/phase-13-public-programs-ui) cr03-phase-13: public dynamic programs
ffdff53 (cr03/phase-12-public-programs-api) cr03-phase-12: public programs api
6e6df20 (cr03/phase-11-admin-programs-ui) cr03-phase-11: admin programs screens
7187a74 (cr03/phase-10-admin-programs-api) cr03-phase-10: admin programs api
024eb91 (cr03/phase-09-institute-programs-ui) cr03-phase-09: institute programs screens
a8b21c0 (cr03/phase-08-programs-api) cr03-phase-08: programs model and institute program api
8555fbd (cr03/phase-07-institute-portal) cr03-phase-07: institute portal foundation
d2f6b4f (cr03/phase-06-institute-auth) cr03-phase-06: institute authentication
a1fbd3b (cr03/phase-05-admin-institutes-ui) cr03-phase-05: admin institute screens
c6cfcb7 (cr03/phase-04-admin-institutes-api) cr03-phase-04: admin institute account management api
a46e284 (cr03/phase-03-institute-form) cr03-phase-03: institute registration form
59e6019 (cr03/phase-02-institute-model) cr03-phase-02: institute data model and registration api
77ab20f (tag: pre-cr03-baseline, cr03/phase-01-baseline) cr03-phase-01: baseline and regression safety net
df2f91a (cr03/phase-00-audit) cr03-phase-00: audit report
2cd8438 (feature/cr-02-partner-registration) cr-02: partner registration form (individual and institute)
7c87569 (fix/cr-01c-stats-calendar-heading) updated  image
ab5f7e9 cr-01c: stats cards and calendar heading size
3815ced (feature/cr-01-homepage-redesign) content: add 2026 OEP calendar PDF
b387b5a cr-01: homepage redesign
86008f7 (main) exclude environment files from git tracking
7962ecb phase-17: deployment preparation
4197254 phase-15: integration and polish
fdab223 phase-14: fix admin detail build
9d8d5e4 phase-14: admin management
5488e97 phase-13: admin ui foundation
```

---

## B. Versions and configuration

### B.1 Installed versions

| Item | Version | Evidence |
|---|---|---|
| Node | `v26.13.0` | `node -v` |
| npm | `11.20.0` | `npm.cmd -v` (PowerShell `npm.ps1` is blocked by execution policy; `npm.cmd` was used for all baseline commands) |
| `.nvmrc` | `26` | repo root |
| Next.js | `16.4.6` | `frontend/package.json:24` |
| React | `19.3.0` | `frontend/package.json:25-26` |
| NestJS (`@nestjs/core` / `common`) | `12.4.2` | `backend/package.json:30-31` |
| Mongoose | `9.12.1` | `backend/package.json:44` |
| TypeScript | frontend `5.9.3`, backend `6.0.3` | `frontend/package.json:47`, `backend/package.json:69` |
| Vitest | `5.1.0` in both apps | `frontend/package.json:48`, `backend/package.json:70` |
| ESLint / Oxlint | frontend `9.39.5`, backend `oxlint 1.93.0` + `oxlint-tsgolint 7.0.2006` | package files |

`AGENTS.md` files exist in both apps: the frontend file warns that Next.js 16 has breaking changes and to read `node_modules/next/dist/docs/` before writing code; the backend file notes Nest 12 ESM conventions and first-party packages. No code was written in this phase.

### B.2 `frontend/next.config.ts`

| Setting | Finding |
|---|---|
| `cacheComponents` | `true` (`next.config.ts:16`); build output confirms “Cache Components enabled” |
| `partialPrefetching` | `true` (`next.config.ts:17`); build confirms “Partial Prefetching enabled” |
| `rewrites` | `/api/v1/:path*` → `${BACKEND_INTERNAL_URL}/api/v1/:path*` (`next.config.ts:27-34`), default `http://localhost:4000` (`:3`) |
| `images.formats` | `['image/avif', 'image/webp']` (`next.config.ts:51-53`) |
| `images.localPatterns` | **not found** — no `localPatterns`, no `remotePatterns`; local `/public` paths currently work with defaults |
| `poweredByHeader` | `false` (`next.config.ts:18`) |
| Security headers | `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy` on all routes (`:5-13,35-40`) |
| Portal noindex | `X-Robots-Tag: noindex, nofollow` for `/admin/:path*` and `/institute/:path*` (`:41-49`) |
| Deprecation | Build prints `The "middleware" file convention is deprecated. Please use "proxy" instead.` (warning only) |

### B.3 Upload-related packages

| Package | Finding |
|---|---|
| `sharp` | Installed in frontend as a **devDependency** `0.35.5` (`frontend/package.json:45`, lockfile `node_modules/sharp` at line 7223). Not a backend dependency. |
| `multer` | Not a direct dependency in either `package.json`. It is present transitively in the backend lockfile as `2.5.0` (`backend/package-lock.json:5188-5205`), supplied by `@nestjs/platform-express`. No upload module/usage was found in source (see J). |

### B.4 Database host / tier per environment documentation

- `docs/LOCAL_DEVELOPMENT.md:11-17`: local MongoDB via `docker-compose.dev.yml` on `mongodb://localhost:27017`, database `redefine_dev`.
- The machine-local, git-ignored `backend/.env` (values redacted here) sets `MONGODB_URI=mongodb+srv://***@cluster0.ege1byz.mongodb.net/` and `MONGODB_DB_NAME=redefine_dev`. This is the Atlas **development** target used for the read-only inventory in F.
- `backend/.env.example` uses placeholder `<cluster>/<db>` and `MONGODB_DB_NAME=redefine_dev`.
- `backend/.env.production.example` and `docs/DEPLOYMENT.md:20-21,33-34` use `MONGODB_DB_NAME=redefine_prod`.
- `PROJECT_BLUEPRINT.md:1954` documents the tier guidance: “start with a small paid tier for production backups; the free tier is fine for staging”.
- The actual tier of the current development Atlas cluster is **not found** in the repository docs. Nothing in `docs/DEPLOYMENT.md:14-23` states a tier name.

---

## C. Baseline verification (commands and exact results)

All commands were run on `cr04/phase-00-audit` with the clean tree described in A. `npm.cmd` was used because `npm.ps1` is blocked by the machine execution policy. No error was introduced by this audit; the two failures below are pre-existing baseline failures and were **not fixed** in this read-only phase.

| App | Command | Result | Exact outcome |
|---|---|---|---|
| frontend | `npm run lint` | **PASS** | `> eslint`; exit `0`; no output |
| frontend | `npm run typecheck` | **PASS** | `> tsc --noEmit`; exit `0`; no output |
| frontend | `npm run test` | **PASS** | `Test Files 76 passed (76)`, `Tests 416 passed (416)`, duration ~48.95 s; exit `0`. Vitest prints a performance hint about jsdom environment creation, not a failure. |
| frontend | `npm run build` | **PASS** | `✓ Compiled successfully in 5.0s`, `Finished TypeScript in 11.4s`, `Generating static pages ... (55/55)`; exit `0`. Warnings: `The "middleware" file convention is deprecated. Please use "proxy" instead.` and `[CR-01] Hero video missing: public/videos/hero.mp4. Add the approved desktop video, or the hero will show the poster image only.` The build emits 23 static `/programs/<slug>` paths plus dynamic `[slug]` partial-prerender paths. |
| frontend | `npm run check:content` | **PASS** (warnings) | `Errors: none`; exit `0`. Warnings include `TODO(CONTENT): src/data/program-locations.placeholder.ts`, `Sample program locations present: src/data/program-locations.placeholder.ts (review mode only)`, and `Owner-supplied homepage statistics ... (56+ Programs / 9+ Experts / 5+ Cities): confirm with the client before launch (src/data/site-stats.ts)`. |
| backend | `npm run lint` | **FAIL** | `oxlint --type-aware src/ test/` exits `1`: `Error: spawnSync C:\Users\arsal\Desktop\re-define\backend\node_modules\@oxlint-tsgolint\win32-x64\tsgolint.exe UNKNOWN`, `errno: -4094`, `code: 'UNKNOWN'`, followed by `Error running tsgolint: "exit status: exit code: 1"`. This is a local toolchain/platform failure, not a lint rule violation. |
| backend | `npm run build` | **PASS** | `> nest build`; exit `0`; no output |
| backend | `npm run test` | **PASS** | `Test Files 19 passed (19)`, `Tests 100 passed (100)`, duration ~16.91 s; exit `0` |
| backend | `npm run test:e2e` | **FAIL** | `Test Files 1 failed | 10 passed (11)`, `Tests 1 failed | 257 passed (258)`, exit `1`. Exact failure: `test/trainer-applications.e2e-spec.ts > Trainer applications (e2e) > POST /api/v1/trainer-applications > creates an individual application and returns the success message`: `AssertionError: expected 'Learning &amp; Development Consultant' to be 'Learning & Development Consultant'` at `test/trainer-applications.e2e-spec.ts:248`. This is unrelated to programs. |

No `npm run test:regression` (Playwright) run was attempted in this phase: it requires the disposable stack described in `docs/REGRESSION_CHECKLIST.md`; the script inventory is recorded in K instead.

---

## D. Backend programs today

### D.1 Schema

`backend/src/programs/schemas/program.schema.ts`

- `@Schema({ collection: 'programs', timestamps: true })` (`:16`).
- `category` is a **String** with `enum: PROGRAM_CATEGORIES` (`:24-25`). It is not a reference/collection.
- `location` is a **free-text String**, `required`, `trim`, `minlength: 2`, `maxlength: 200` (`:45-46`). No allowed-location enum, list or collection exists.
- **No image field**: no `image`, `imageUrl`, `photo`, `thumbnail`, `cover` anywhere in `backend/src` (case-insensitive search returned no matches).
- Other fields: `title` (`:18-19`), `slug` (`:21-22`), `description` (`:27-34`), `shortDescription` (`:36-37`), `startDate` (`:39-40`), `startTime` (`:42-43`), `totalSeats` (`:48-49`), `totalDays` (`:51-52`), `price` (`:54-55`), `currency` (`:57-63`, server-set `PKR`), `source` (`:65-66`, `admin|institute`), `institute` (`:68-75`, `ObjectId` ref `InstituteApplication`, required only for `source: institute`), `status` (`:77-83`, `pending|approved|rejected`, default `pending`), `isPublished` (`:85-86`, default `false`), `reviewNote` (`:88-89`), `reviewedAt` (`:91-92`), `reviewedBy` (`:94-95`).
- No `owner` field; ownership is `institute` + `source`.
- Indexes (`:100-105`): unique `{ slug: 1 }`, `{ institute: 1, createdAt: -1 }`, `{ status: 1, isPublished: 1, startDate: 1 }`, `{ source: 1, status: 1 }`.
- No pre/post hooks; `toJSONPlugin` (`backend/src/common/schemas/to-json.plugin.ts:8-27`) maps `_id` → `id`, removes `_id`, `__v`, `passwordHash`, `companyNameKey`.

### D.2 Routes, guards and visibility

Global prefix `api/v1` is set in `backend/src/app.setup.ts:21`; global `ValidationPipe` `whitelist: true, forbidNonWhitelisted: true, transform: true` and response envelope are configured in `:31-44`. Global `OriginGuard` and throttler are registered in `backend/src/app.module.ts:45-54`.

| Route | Controller / file | Guards and throttle | Notes |
|---|---|---|---|
| `GET /api/v1/admin/programs` | `AdminProgramsController` — `backend/src/programs/admin-programs.controller.ts:34-37` | Class-level `JwtAuthGuard` (`:29`), `@Throttle({ admin: 120/min })` (`:30`) | Admin cookie only |
| `GET /api/v1/admin/programs/:id` | same, `:39-42` | Same | `ParseObjectIdPipe` → 400 |
| `POST /api/v1/admin/programs` | same, `:44-47` | Same | `source: admin`, status approved by service |
| `PATCH /api/v1/admin/programs/:id/review` | same, `:49-56` | Same | `@CurrentAdmin()` supplies `reviewedBy` |
| `PATCH /api/v1/admin/programs/:id/publish` | same, `:58-64` | Same | Only approved programs can be published |
| `PATCH /api/v1/admin/programs/:id` | same, `:66-72` | Same | Content only; no status/owner changes |
| `DELETE /api/v1/admin/programs/:id` | same, `:74-77` | Same | Hard delete |
| `POST /api/v1/institute/programs` | `InstituteProgramsController` — `backend/src/programs/institute-programs.controller.ts:33-39` | Class-level `InstituteJwtAuthGuard` (`:28`), admin throttle (`:29`) | Owner from `@CurrentInstitute('id')`, never from body |
| `GET /api/v1/institute/programs` | same, `:41-47` | Same | Scoped to token institute |
| `GET /api/v1/institute/programs/:id` | same, `:49-55` | Same | `findOwned` |
| `PATCH /api/v1/institute/programs/:id` | same, `:57-64` | Same | Approved/rejected edits reset to pending + unpublished |
| `DELETE /api/v1/institute/programs/:id` | same, `:66-72` | Same | 409 if approved |
| `GET /api/v1/programs` | `PublicProgramsController` — `backend/src/programs/public-programs.controller.ts:13-20` | None (public) | `Cache-Control: public, s-maxage=60, stale-while-revalidate=300`; `ListPublicProgramsQueryDto` |
| `GET /api/v1/programs/:slug` | same, `:22-29` | None | Same cache header; 404 for hidden/unknown slug |

Institute auth that gates program access: `POST /institute/auth/login`, `POST /institute/auth/logout`, `GET /institute/auth/me`, `POST /institute/auth/change-password` in `backend/src/institute-auth/institute-auth.controller.ts:35-90` use `rd_institute_token`, a different JWT secret and role claim. `InstituteJwtAuthGuard` (`backend/src/institute-auth/guards/institute-jwt-auth.guard.ts:21-57`) blocks all routes except the exact allow-list in `backend/src/institute-auth/institute-auth.constants.ts:37-41` while `mustChangePassword` is true.

**Visibility rule** (`backend/src/programs/programs.service.ts`):
- `publicBaseMatch` (`:458-489`) requires `status: approved`, `isPublished: true`; `category`, escaped `search`, and escaped `location` are optional exact/regex filters.
- `publicOwnerVisibilityStages` (`:491-519`) `$lookup`s `institute_applications` and requires the owner to be `approved` + `isActive: true`; admin-source programs are visible regardless of institute state.
- `PUBLIC_PROGRAM_PROJECTION` (`:95-112`) and `toPublicDetail` (`:521-538`) expose exactly 15 fields: `_id`, `slug`, `title`, `category`, `description`, `shortDescription`, `startDate`, `startTime`, `location`, `totalSeats`, `totalDays`, `price`, `currency`, `source`. Ownership, status, publication, review and audit fields are not returned publicly.
- Public reads are capped at `PUBLIC_PROGRAMS_MAX_ITEMS = 500` (`backend/src/programs/programs.constants.ts:40`).

**Not found:** no `submit` route anywhere in `backend/src`; `docs/DECISIONS.md:78` mentions institutes “submit” programs but the implemented flow is create → admin review/publish.

### D.3 Slug generation

`backend/src/programs/program-fields.ts:63-80` — `generateProgramSlug(title)`: NFKD-normalize, strip diacritics, lowercase, replace non `[a-z0-9]` with `-`, trim leading/trailing `-`, slice to 80 chars (fallback `program`), then append 6 chars from `abcdefghijklmnopqrstuvwxyz0123456789` using `randomBytes` (`PROGRAM_SLUG_SUFFIX_LENGTH = 6`, `programs.constants.ts:36`). Used on create (`programs.service.ts:162,263`) and on title edits (`:641-644`). Slug has a unique index; duplicates are handled by the random suffix.

### D.4 DTOs

All in `backend/src/programs/dto/`:

- `create-program.dto.ts:25-66` — institute create: `title`, `category` (`@IsIn(PROGRAM_CATEGORIES)`), `description`, `startDate` (future date validator), `startTime`, `location` (`@IsString`, `@StripHtml`, `@Length(2,200)`), `totalSeats`, `totalDays`, `price`. No image/slug/status/owner fields; unknown fields rejected globally.
- `update-program.dto.ts:21-71` — same whitelist, all optional.
- `create-admin-program.dto.ts:27-72` — same as institute but past dates allowed (`@IsProgramDate()`) and optional `isPublished`.
- `update-admin-program.dto.ts:21-71` — content-only, past dates allowed.
- `review-program.dto.ts:5-21` — `status` restricted to `approved|rejected`, optional `reviewNote`, optional `isPublished`.
- `publish-program.dto.ts:4-7` — `isPublished: boolean`.
- `list-public-programs-query.dto.ts:5-18` — optional `category` (`@IsIn(PROGRAM_CATEGORIES)`), `search` ≤100, `location` ≤200; no pagination.
- `list-admin-programs-query.dto.ts:20-71` — page/limit/search/order/sortBy/status/source/institute/category filters; category uses `@IsIn(PROGRAM_CATEGORIES)`.
- `list-programs.dto.ts:6-10` — institute list query with optional `status`.

### D.5 Existing program tests

All use `MongoMemoryServer` via `backend/test/support/create-test-app.ts:15-34`; no `.skip`/`.only` conditions were found.

| File | Coverage |
|---|---|
| `backend/src/programs/programs.schema.spec.ts` | Collection name `programs`, exact 4 indexes, defaults, institute required for institute source, duplicate slug |
| `backend/test/admin-programs.e2e-spec.ts` | Admin create/list/detail/update/review/publish/delete, server-owned field rejection, escaped search, audit fields, 401 for no cookie and institute cookie |
| `backend/test/institute-programs.e2e-spec.ts` | Institute create/list/detail/update/delete, token ownership, 404 cross-institute, reset-to-pending on edit, 409 on approved delete, 401 cross-role, forced-password-change 403 |
| `backend/test/public-programs.e2e-spec.ts` | Approved+published+eligible-owner visibility, 500 cap, filters, cache header, identical 404 envelopes, exact 15-field response whitelist |
| `backend/test/cr03-security.e2e-spec.ts` | Program routes in guard enumeration, Origin guard, NoSQL operator rejection, regex escaping, HTML stripping, error envelope |
| `backend/test/dashboard.e2e-spec.ts` | Program status counts in admin dashboard stats |
| `backend/test/institute-auth.e2e-spec.ts` | Institute cookie cannot reach 7 admin program routes |

**Not found:** `programs.service.spec.ts`, `program-fields.spec.ts`, or a direct unit test of `generateProgramSlug`.

---

## E. Static program data and every importer

### E.1 Files holding static program data

| File | Contents |
|---|---|
| `frontend/src/data/programs.ts` | `programCategories` (6 entries, `:10-65`), `audienceGroups` (`:68-72`), `openEnrollmentDescription` (`:78-79`), `programs` (23 records, `:108-316`), `isProgramCategorySlug()` (`:319-321`). Program image paths are built at `:102` and hard-coded per record. |
| `frontend/src/data/program-locations.placeholder.ts` | `programLocationPlaceholders` keyed by 13 static slugs with sample cities; development/review only; `TODO(CONTENT)` at `:9-10`. |
| `frontend/src/types/program.ts` | `ProgramCategorySlug` union of the same 6 slugs (`:1-7`), `Program`, `PublicProgramSource = 'static' | 'admin' | 'institute'`, `PublicProgram`, `PublicProgramApiItem`. |
| `backend/src/programs/programs.constants.ts` | `PROGRAM_CATEGORIES` duplicates the same 6 slugs (`:6-13`) with a comment saying they must match the frontend data. |
| `frontend/src/lib/programs.ts` | Coupled helper layer: static `categoryBySlug`/`getCategory` (`:33-40`), static `getProgramBySlug` (`:43-45`), static-derived API item validation (`:48-84`), category-image fallback (`toPublicProgram`, `:90-108`), static-first merge (`:114-134`), `getProgramList()` (`:301-303`), `getProgramLocations()` (`:306-314`), `filterPrograms()` (`:317-319`), `getRelatedPrograms()` (`:325-332`). |
| `frontend/src/data/site-stats.ts` | Hardcoded `value: '56'` + `'+'` for “Programs” (`:12-21`) with `TODO(CONTENT)` (`:11`); not derived from `programs.ts`, but is a program-count fact used by the homepage. |

**Not found:** `featuredProgramSlugs` in code or scripts; it exists only in blueprint/docs (`PROJECT_BLUEPRINT.md:833,855,1505,1530,1555,2114`). No static program seed script exists. The header comment at `frontend/src/data/programs.ts:3-8` is stale: it still says there is no `Programs` collection/API/admin surface, although CR-03 added all three (see G).

### E.2 Static program images

`frontend/public/images/programs/` is a flat folder with **29 `.webp` files** plus `.gitkeep`, no nested folders: 6 `category-<slug>.webp` images and 23 `<program-slug>.webp` images. Examples: `category-open-enrollment.webp`, `hse.webp`, `the-transformational-leader.webp`. The full list is reproduced in the deletion proposal in M.

Generation script: `frontend/scripts/generate-placeholder-images.mjs` duplicates all 6 category slugs (`:24-55`) and all 23 program slugs (`:57-137`); writes category images at `:254-270`, program images at `:272-285`, and a trainer placeholder at `:287`. npm script: `frontend/package.json:18` `prepare:images`.

`frontend/scripts/check-content.mjs:48-89` scans text image references and checks that `/images/...` files exist; `:108-116` warns specifically about `src/data/program-locations.placeholder.ts`.

### E.3 Every importer/consumer (production code)

Direct static-data imports:

- `frontend/src/components/layout/Footer.tsx:6,60-70` — maps all 6 `programCategories` to `/programs?category=<slug>` links.
- `frontend/src/components/home/HomePrograms.tsx:11,46-49,81-92` — category select and `filterProgramList`.
- `frontend/src/components/home/HomeProgramsSection.tsx:4-5,21-25` — merges static + API programs, derives location options.
- `frontend/src/app/(public)/page.tsx:5,23,34` — homepage list from `getProgramList()`.
- `frontend/src/components/programs/ProgramsExplorer.tsx:8-10,18-23,31-40,73-77,91-94` — static list + merge/filter, audience groups, category validation.
- `frontend/src/components/programs/CategoryFilter.tsx:3,26-30,46-55` — default chips from static `programCategories`.
- `frontend/src/lib/admin-program-list-state.ts:1,23,39` — static categories validate `?category=`.
- `frontend/src/lib/validation/institute-program.ts:2,19,85-87` — static categories drive the zod refine used by both forms.
- `frontend/src/components/institute/InstituteProgramForm.tsx:14,154-161`, `InstituteProgramList.tsx:14,32-34,52-53`.
- `frontend/src/components/admin/AdminProgramForm.tsx:14,124-131`, `AdminProgramsList.tsx:15,32-34,65,226-237`, `AdminProgramDetail.tsx:12,22-28`.
- `frontend/src/app/sitemap.ts:3,19-26` — static slugs are emitted and deduplicate dynamic slugs.
- `frontend/src/app/(public)/programs/[slug]/page.tsx:6,27-38,75-83` — `generateStaticParams()` from static slugs; static-first resolution; static related programs.
- `frontend/src/lib/programs.ts:1-6` — central coupling.
- `frontend/src/lib/api/public.ts:1,55`, `frontend/src/lib/api/public-programs.server.ts:2,38-40,42-81` — static-derived API item validation; server helper comment mentions “23 published program URLs”.
- `frontend/src/hooks/usePublicPrograms.ts:6,12-18,31-37` — `mergePrograms`; failures keep rendering the static catalogue.
- `frontend/src/components/forms/ContactForm.tsx:15,25-30,43-51` — `getProgramEnquirySubject()` resolves only static slugs for `?program=` prefill.
- `frontend/src/components/programs/ProgramCard.tsx:6,19,40-43`, `ProgramDetail.tsx:6,15,55-59`, `ProgramSchedule.tsx:1-5,26-28,42`, `RelatedPrograms.tsx:3,6-20`, `ProgramGrid.tsx:3`.
- Indirect: `frontend/src/app/(public)/programs/page.tsx:3,42-45`.
- Homepage stats: `frontend/src/components/home/StatsBar.tsx:3,26-38,54-60` renders `site-stats.ts` values.

Type-only consumers of `frontend/src/types/program.ts` include the tests and components listed in E.4; the type module itself hardcodes the 6-category union.

### E.4 Tests/e2e/scripts/docs that encode static assumptions

See K for the full list; high-impact examples: `frontend/src/data/programs.test.ts:8-35` (6 categories, 23 programs, per-category counts 8/4/3/3/3/2), `frontend/src/lib/programs.test.ts:252-316` (static-first merge), `frontend/src/app/sitemap.test.ts:17-40` (static slug inclusion), `frontend/src/app/(public)/programs/[slug]/page.test.tsx:48-62` (23 static params), `frontend/src/components/programs/ProgramsExplorer.test.tsx:60-93` (`Showing 8 of 24`, static fallback `23 of 23`), `frontend/e2e/regression.spec.ts:141-160` (hardcoded category button, URL and program title `The Transformational Leader`), `frontend/e2e/cr03-helpers.ts:54-68,254-272` (category default `open-enrollment`).

Documentation that still asserts static fallback: `PROJECT_BLUEPRINT.md:18,47,78,184,202,2031-2116`, `docs/DECISIONS.md:14,29,74-77`, `README.md:11`, `docs/audit/CR03_AUDIT.md:872-945,985-1009`.

---

## F. Database inventory (development only, read-only)

**Method:** a throwaway inline Node script using the already-installed `dotenv` and `mongoose` from `backend/node_modules`; it loaded `backend/.env`, asserted `MONGODB_DB_NAME` matched `/dev/i`, connected with `dbName: redefine_dev`, executed only `listCollections()`, `countDocuments({})`, `aggregate([$group])` and `findOne()`/`find()`, then disconnected. The script was **not written to disk and is not committed**. Credentials were never printed. No write operation, index creation, migration or delete was performed. **Production (`redefine_prod`) was never contacted.**

Target confirmed at runtime: `redefine_dev` (development only).

| Collection | Document count |
|---|---:|
| `admins` | 1 |
| `business_applications` | 0 (legacy collection still present) |
| `contact_messages` | 2 |
| `institute_applications` | 4 |
| `programs` | 1 |
| `trainer_applications` | 4 |

**Collection count:** 6.

Program breakdown (1 document total):

| Dimension | Value | Count |
|---|---|---:|
| `source` | `institute` | 1 |
| `status` | `approved` | 1 |
| `isPublished` | `true` | 1 |
| `institute` | `6afef82a13397271193a419b` | 1 |
| `instituteId` | missing/null | 1 |
| `ownerId` | missing/null | 1 |

The single document has `title: "HBL Program"`, `slug: "hbl-program-c9awar"`, `category: "customized-corporate-training"`, `location: "Karachi"`, `reviewedAt`/`reviewedBy` set. Its keys are `title, slug, category, description, shortDescription, startDate, startTime, location, totalSeats, totalDays, price, currency, source, institute, status, isPublished, createdAt, updatedAt, reviewedAt, reviewedBy`.

`has_image_field = false`; `has_imageUrl_field = false`. There are no legacy/static-seeded program documents in the development DB: the only program is institute-sourced and currently approved+published. Deleting it would remove live development data, so it is listed in M as requiring explicit owner approval rather than being assumed.

---

## G. Seed / init / migration logic

Final confirmation from read-only source/grep inspection (no script was executed against any database):

| Area | Finding |
|---|---|
| Seed files | `backend/src/seed/` contains only `reset-admin-password.ts`, `seed-admin.ts`, `seed-utils.ts` and `.gitkeep`. `seed-admin.ts:13-39` validates `SEED_ADMIN_EMAIL/NAME/PASSWORD`, is idempotent, and creates at most one admin; `seed-utils.ts:71-73` registers only `AdminSchema`. `reset-admin-password.ts:33-48` updates an existing admin and increments `tokenVersion`. No program or institute seeder exists. |
| npm scripts | `backend/package.json:23-27` has `db:sync-indexes`, `db:migrate-cr02`, `db:migrate-institutes`, `seed:admin`, `admin:reset-password`. No `seed:programs`, `seed:institute` or upload script exists in either app (the frontend `prepare:images` script generates local placeholders, not database records). There is no root `package.json`. |
| Lifecycle/init hooks | **Not found** in `backend/src`: `onModuleInit`, `OnModuleInit`, `onApplicationBootstrap`. Nothing bootstraps program documents at application start. |
| Index sync | `backend/src/scripts/sync-indexes.ts:6,28-39` registers `ProgramSchema` so `npm run db:sync-indexes` calls `syncIndexes()` for `programs`; it does not insert, update or delete documents. |
| Migrations | `migrate-cr02.ts:4-13` backfills trainer registration types and swaps an index. `migrate-institutes.ts:50-59` is dry-run by default, applies only with `--apply`, renames/upserts legacy institute documents, does not delete documents and never touches `programs`. The `bulkWrite` at `migrate-institutes.ts:173` is institute migration only. |
| Program writes in application code | `programs.service.ts:156-177` `create()` and `:260-277` `adminCreate()` are the only application paths that create program documents; both set `status`/`isPublished` server-side. D.2 lists the routes that call them. |
| Program writes in tests/scripts | Test-only helpers named `seedProgram` exist in `backend/test/admin-programs.e2e-spec.ts:257`, `backend/test/public-programs.e2e-spec.ts:98`, and `backend/test/dashboard.e2e-spec.ts:162`. `insertMany` appears at `backend/test/public-programs.e2e-spec.ts:246` for a 500-item visibility fixture. `backend/scripts/regression-cleanup.mjs:13-33` is a local, non-application test helper: it refuses non-test database names and deletes only `e2e-` prefixed records (programs matched by `title`/`slug` starting with `e2e`). None of these inserts the 23 static frontend programs. |
| Documentation tension | `docs/DECISIONS.md:14,74-77` calls the 23 static programs “seed/fallback content”, but no program seed script exists. `docs/audit/CR03_AUDIT.md:744` recorded no program seeding or CR-03 migration at that historical point; the current tree does have the CR-03 institute migration, but still has no program seeder. |

**Conclusion:** there is no old program seed logic to remove. The only persistent program data in the current development DB is the single API-created institute program recorded in F; all other program writes found are isolated test fixtures or the guarded regression cleanup helper.

---

## H. Categories and locations today

### H.1 Categories

| Layer | Definition | Values / count | Consumers |
|---|---|---|---|
| Frontend type | `frontend/src/types/program.ts:1-7` `ProgramCategorySlug` | 6 slugs: `open-enrollment`, `customized-corporate-training`, `executive-team-retreats`, `professional-coaching`, `ai-digital-future`, `student-youth-development` | All program/category types |
| Frontend data | `frontend/src/data/programs.ts:10-65` `programCategories` | Same 6, with name/tagline/audienceGroup/icon/image | Footer, filters, forms, lists, detail |
| Frontend validation | `frontend/src/lib/validation/institute-program.ts:19,85-87` | `CATEGORY_SLUGS` derived from static data; `.refine(includes)` | Shared by Admin and Institute forms |
| Frontend URL state | `frontend/src/lib/admin-program-list-state.ts:23,31,39` | Same derived slug list | Admin list `?category=` |
| Backend constant | `backend/src/programs/programs.constants.ts:6-13` `PROGRAM_CATEGORIES` | Same 6 slugs; duplicated deliberately | Schema enum + DTO `@IsIn` |
| Backend schema/DTOs | `program.schema.ts:24-25`; `create-program.dto.ts:31-32`, `create-admin-program.dto.ts:33-34`, both update DTOs, both list query DTOs | All use the constant, not a collection | Validation and storage |

**No `Category` collection, module, controller, admin CRUD endpoint or API client function exists.** `backend/src/programs/programs.module.ts:17-23` registers only `ProgramSchema` and `InstituteApplicationSchema`.

### H.2 Locations

| Layer | Finding |
|---|---|
| Frontend type | `Program.locations?: string[]` (`types/program.ts:30-31`), `PublicProgram.location?: string` (`:45`) |
| Frontend data | No `locations:` key on any of the 23 static programs. Only `src/data/program-locations.placeholder.ts:12-26` maps 13 static slugs to sample cities (`Karachi (sample)`, `Lahore (sample)`, `Islamabad (sample)`, `Murree (sample)`), gated by `src/lib/placeholders.ts:8-10` and merged at `src/lib/programs.ts:284-303`. |
| Public filters | Homepage has a location `<Select>` (`components/home/HomePrograms.tsx:94-107`) whose options come from `getProgramLocations()` (`lib/programs.ts:305-314`); it is disabled with “Location details coming soon” when empty. `/programs` has **no** location filter (`ProgramsExplorer.tsx:16` only `category|q|audience`). |
| Forms | Admin and Institute forms use a free-text `location` `Input` with placeholder “City or venue” (`AdminProgramForm.tsx:156-161`, `InstituteProgramForm.tsx:186-191`). |
| Backend | Free-text `location: string` only (`schemas/program.schema.ts:45-46`; four program DTOs; `list-public-programs-query.dto.ts:15-18`). No location enum, constant, collection, controller or DTO list exists. |
| `city` elsewhere | `trainer_applications.city` is an applicant field, not a program location (`trainer-application.schema.ts:72`, `create-trainer-application.dto.ts:91`). |

---

## I. Admin and Institute program forms

### I.1 Admin program management

Pages:
- `frontend/src/app/admin/(panel)/programs/page.tsx` → `AdminProgramsList`
- `frontend/src/app/admin/(panel)/programs/new/page.tsx` → `AdminProgramForm`
- `frontend/src/app/admin/(panel)/programs/[id]/page.tsx` → `AdminProgramDetail`

`frontend/src/components/admin/AdminProgramForm.tsx:25-219` fields: `title`, `category`, `description`, `startDate`, `startTime`, `location`, `totalSeats`, `totalDays`, `price` plus a create-only “Publish immediately” checkbox (`:193-208`). It uses the shared `instituteProgramSchema` via `zodResolver` (`:53-58`), a static category `<Select>` (`:14,124-131`), a free-text location input (`:156-161`) and **no image field**. API calls: `createAdminProgram` (`:77`), `updateAdminProgram` (`:75`).

Review/publish/delete live in `frontend/src/components/admin/AdminProgramActions.tsx:9-13,67-102` (`reviewAdminProgram`, `publishAdminProgram`, `deleteAdminProgram`). API functions in `frontend/src/lib/api/admin.ts:175-221`: `listAdminPrograms`, `getAdminProgram`, `createAdminProgram`, `updateAdminProgram`, `reviewAdminProgram`, `publishAdminProgram`, `deleteAdminProgram`.

`AdminProgramsList.tsx:15,32-33,64-65,87,226-237` maps static categories for the column and filter; `AdminProgramDetail.tsx:12,22-28,119` maps static category names and renders location as text (`:124`).

### I.2 Institute program management

Pages:
- `frontend/src/app/institute/(panel)/programs/page.tsx` → `InstituteProgramList`
- `frontend/src/app/institute/(panel)/programs/new/page.tsx` → `InstituteProgramForm`
- `frontend/src/app/institute/(panel)/programs/[id]/page.tsx` → `InstituteProgramEditor` (`components/institute/InstituteProgramEditor.tsx:9,16-20,52`)

`frontend/src/components/institute/InstituteProgramForm.tsx:33-252` has the same 9 fields, same shared zod schema (`:53-61`), same static category select (`:14,154-161`), same free-text location (`:186-191`) and **no image field**. API calls: `createInstituteProgram` (`:80`), `updateInstituteProgram` (`:78`), `deleteInstituteProgram` (`:100`). Delete is allowed only for `pending`/`rejected` (`:50,227-236`). Ownership is never sent by the client: `frontend/src/types/institute.ts:78-88` `InstituteProgramPayload` has no institute id; backend takes it from `@CurrentInstitute('id')`.

API functions in `frontend/src/lib/api/institute.ts:64-96`: `listInstitutePrograms`, `getInstituteProgram`, `createInstituteProgram`, `updateInstituteProgram`, `deleteInstituteProgram`.

**Not found:** any admin/institute API client function for categories, locations or image upload.

---

## J. Images today

- Static program images are local files under `frontend/public/images/programs/` (29 `.webp`, see E.2) referenced by `frontend/src/data/programs.ts:102` and per-record `image:` fields.
- `frontend/src/lib/programs.ts:90-108` `toPublicProgram()` derives an image from `getCategory(item.category)?.image` — i.e. API programs inherit the static **category** placeholder, not an uploaded program image.
- Program cards/details use `next/image` with local `src` and alt text; examples: `components/programs/ProgramCard.tsx`, `ProgramDetail.tsx`; category images are also used by `CategoryFilter`/footer-adjacent data.
- `frontend/next.config.ts:51-53` sets only `formats: ['image/avif','image/webp']`; no `localPatterns`/`remotePatterns`.
- `sharp` is available only as a frontend devDependency (`0.35.5`), used by `scripts/generate-placeholder-images.mjs`, `prepare-brand-assets.mjs`, `generate-hero-poster.mjs`.
- **Upload code: not found** in frontend or backend source. No `FormData`, file input, `FileInterceptor`/`UploadedFile`, multer usage in `backend/src`, `@nestjs/storage`, GridFS, S3 or upload endpoint exists. `multer 2.5.0` is only a transitive backend dependency via `@nestjs/platform-express`; `sharp 0.35.5` is only a frontend devDependency used by local asset generators.
- The frontend API wrapper is JSON-only (`frontend/src/lib/api/client.ts:74-87`): it sets `Content-Type: application/json` for JSON bodies and never constructs `FormData` or sends binary bodies.
- Runtime raw `<img>` elements were not found in frontend components; program and hero images render through `next/image` with `alt` text. The only `<img`-like strings found were XSS test payloads in admin tests.
- There is no image field in the program schema/DTOs/API responses, and no stored image URL in any of the six dev collections.

---

## K. Tests and scripts coupled to static data / current program shape

### K.1 Frontend unit tests

| File | Coupling |
|---|---|
| `src/data/programs.test.ts:8-35` | Exact 6 categories, 23 programs, counts 8/4/3/3/3/2, unique ids/slugs, valid categories, image files exist |
| `src/lib/programs.test.ts:21-72,74-105,107-137,252-316` | Static filtering counts, static slug/category/related/contact-subject lookups, static image fixtures, static-first merge |
| `src/lib/placeholders.test.ts:27-37` | Sample-location gating over static `programs` |
| `src/app/sitemap.test.ts:17-40` | Static slug deduplication and inclusion |
| `src/app/(public)/programs/[slug]/page.test.tsx:48-62,89-100` | Exactly 23 generated static params; static vs dynamic metadata |
| `src/components/programs/ProgramCard.test.tsx`, `ProgramDetail.test.tsx`, `ProgramSchedule.test.tsx`, `ProgramsExplorer.test.tsx:60-93` | Static fixtures; `Showing 1 of 24`, `category=open-enrollment`, `Showing 8 of 24`, static fallback `23 of 23` |
| `src/components/forms/ContactForm.test.tsx:144-157` | `program=advanced-leadership` prefill and unknown slug |
| `src/components/home/HomePrograms.test.tsx:6-36,49-58`, `HomeProgramsSection.test.tsx:15-26,54,75` | Static slug/image fixtures, static-first/fallback assertions |
| `src/hooks/usePublicPrograms.test.tsx:32-42,72-83` | Static slug/image fixture, static-first merge expectation |
| `src/lib/validation/institute-program.test.ts:19` | Uses `programCategories[0].slug` |
| `src/components/admin/AdminProgramForm.test.tsx:36,72,121`, `src/components/institute/InstituteProgramForm.test.tsx:40,102,121,133` | Static category options |
| `src/lib/validation/institute-program.test.ts:19,36,82,121-133`, `src/lib/admin-program-list-state.test.ts:13-88`, `src/components/programs/CategoryFilter.test.tsx:6-29` | Hardcoded 6-slug category list |

### K.2 Frontend e2e / scripts

- `frontend/e2e/regression.spec.ts:141-160` — hardcoded category button `Executive & Team Retreats`, URL `category=executive-team-retreats`, program link/heading `The Transformational Leader`.
- `frontend/e2e/smoke.spec.ts:4-16` — generic `Showing N of M programs` expectation.
- `frontend/e2e/cr03-helpers.ts:54-68,254-272` — program body and form category default `open-enrollment`.
- `frontend/e2e/cr03-flow.spec.ts:65-93` and `cr03-security.spec.ts:203-231` — dynamic program flows using generated `e2e-flow-program-*` slugs, not static slugs.
- `frontend/e2e/regression.global-teardown.ts:6-24` — deletes `e2e-` prefixed records through the backend cleanup script; no static data.
- `frontend/scripts/generate-placeholder-images.mjs` — duplicates all static slugs and writes 29 program/category images.
- `frontend/scripts/check-content.mjs:48-89,104-116` — image-reference scan, `56+ Programs` warning, placeholder-location warning.
- `scripts/smoke-test.mjs:11-20` (root) — checks `/programs` and `/sitemap.xml` generically; no static slugs.

### K.3 Backend tests

The backend suites in D.5 assert the current program shape (string `category`, free-text `location`, 15-field public projection, no image). They will need updates when category/location become managed entities and an image field is added. `backend/test/dashboard.e2e-spec.ts:162-207,222-299` seeds four programs with status counts; `backend/src/programs/programs.schema.spec.ts:51-90` asserts the exact four indexes.

### K.4 npm scripts

- Frontend (`frontend/package.json:6-18`): `dev`, `build`, `start`, `lint`, `typecheck`, `test`, `test:e2e`, `test:regression`, `check:content`, `format`, `prepare:brand`, `prepare:hero`, `prepare:images`.
- Backend (`backend/package.json:9-27`): `build`, `deploy`, `format`, `start`, `start:dev`, `start:debug`, `start:prod`, `lint`, `test`, `test:watch`, `test:cov`, `test:debug`, `test:e2e`, `db:sync-indexes`, `db:migrate-cr02`, `db:migrate-institutes`, `seed:admin`, `admin:reset-password`.

---

## L. Gap table for CR-04 requirements

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1a | Backend public programs are already approved + published only (plus approved+active owner) | **Present** | `programs.service.ts:458-519`, `PUBLIC_PROGRAM_PROJECTION` `:95-112`, public controller `public-programs.controller.ts:13-29` |
| 1b | Frontend shows programs **only** from the backend, with all hardcoded/static programs, old records and seed logic removed | **Partial** | Backend API is live, but `frontend/src/data/programs.ts` still holds 23 programs; `lib/programs.ts:114-134` merges static first and tags them `source: 'static'`; `sitemap.ts:19-26` and `[slug]/page.tsx:27-38` emit static slugs; `Footer.tsx:60-70`, `ContactForm.tsx:43-51`, `site-stats.ts:12-21`, `HomeProgramsSection.tsx:21-25` consume static data. No program seed script was found, so “old seed logic” is mostly absent already; dev DB has 1 institute program, no static-seeded records. |
| 2 | Categories and locations are Admin-managed MongoDB collections used by public filters and Admin/Institute forms | **Missing** | No `categories`/`locations` collections, modules, controllers, DTOs or API clients. Categories are duplicated constants (`data/programs.ts:10-65`, `programs.constants.ts:6-13`) with `@IsIn` validators; locations are free text (`program.schema.ts:45-46`) plus a dev-only placeholder file. Public category filter and form selects exist but are static; `/programs` has no location filter. |
| 3 | Programs get an uploaded image | **Missing** | No image field in `program.schema.ts`, DTOs or public projection; no upload endpoint/module/FormData code; frontend derives a placeholder from the static category (`lib/programs.ts:90-108`); only generated local `.webp` placeholders exist. |

---

## M. Risks, recommended phase order and exact deletion scope proposal

### Top 10 risks

1. **Storage decision is unresolved.** Uploaded images need a storage location (local disk/object storage/GridFS) and a serving strategy. Serverless/local-disk storage can be ephemeral; `sharp` exists only in the frontend, `multer` only transitively in the backend. This needs an owner decision before implementation.
2. **Removing the static fallback too early blanks public pages.** Only 1 program exists in `redefine_dev`; the 23 static slugs currently dominate sitemap and detail generation (`sitemap.ts:19-26`, `[slug]/page.tsx:27-38`). Delete static data only after backend data and SEO routes are ready.
3. **Data migration for category/location.** All existing program documents store strings; managed collections need a deliberate slug/reference strategy and backfill. Renaming/removing a category could orphan programs unless deletion rules are defined.
4. **Category slug duplication across two apps.** The same 6 slugs exist in frontend types/data and backend constants/DTOs/validators; changing one side without the other breaks validation, forms and filters simultaneously.
5. **Public API/type shape change.** Replacing string `category`/`location` with IDs or populated objects changes the 15-field public projection, frontend `PublicProgramApiItem`, admin/institute types, filters and tests. Public visibility must remain server-side approved+published+active-owner.
6. **Upload security surface.** New upload routes need authenticated admin/institute guards, OriginGuard, strict MIME/size/extension checks, sanitized filenames, safe serving headers and no path traversal. Local `next.config.ts` has no `localPatterns` for non-standard paths; remote images would need explicit configuration.
7. **Baseline verification is not fully green.** Backend `npm run lint` fails locally because `tsgolint.exe` cannot spawn (`UNKNOWN`, errno `-4094`) and `test:e2e` has a pre-existing `&amp;` assertion failure. CR-04 changes cannot be declared verified until these are resolved or explicitly accepted.
8. **Large test/e2e blast radius.** At least 12 frontend unit-test files and the regression/e2e specs encode 6 categories, 23 programs, specific slugs and `Showing N of 24` counts. A static-data removal will fail tests unless they are updated in the same phase.
9. **Hidden content dependencies.** Footer category links, contact `?program=` prefill, homepage stats (`56+ Programs`), site-stats/check-content warnings and docs all depend on the old catalogue; missing one produces broken links or stale owner-unconfirmed figures.
10. **Deletion scope must not touch unrelated collections.** Dev DB has 6 collections; only `programs` is in scope. The legacy `business_applications` collection and all application/admin/contact data are unrelated. No production DB operation is authorised by this audit.

### Recommended change to planned phase order

1. **Decide image storage and category/location identity model first** (owner decision; record in `docs/DECISIONS.md`). Do not invent business facts or categories beyond the six DOCX categories already present.
2. **Backend data model phase:** add `categories` and `locations` collections, schemas, admin CRUD routes (guards, DTOs, indexes, deletion rules), then add an image field to `programs` and extend program DTOs/services and the public projection.
3. **Migration phase (development first):** map existing string `category`/`location` values into the new collections; backfill or deliberately clear the image field. Take a backup/snapshot before any apply; run dry-run first. No migration should be destructive without explicit approval.
4. **Forms/admin UI phase:** replace static selects and free-text inputs with data loaded from the new admin APIs; add the upload control and client validation.
5. **Public UI phase:** switch listing, filters (including `/programs` location filter), footer links, detail pages, contact prefill, sitemap and metadata to backend-only data. Keep a temporary feature flag only if the owner accepts a short transition window.
6. **Remove static layer phase:** delete the files in the proposal below, update tests/e2e/docs, and only then consider DB cleanup.
7. **Final verification phase:** fix or formally accept the two baseline failures, then rerun lint/typecheck/test/build in both apps plus regression/e2e.

### Exact deletion scope proposal — **NOT EXECUTED, requires owner approval**

**Files to delete (static programme data and its dedicated tests/generator):**

```text
frontend/src/data/programs.ts
frontend/src/data/programs.test.ts
frontend/src/data/program-locations.placeholder.ts
frontend/scripts/generate-placeholder-images.mjs
frontend/public/images/programs/category-open-enrollment.webp
frontend/public/images/programs/category-customized-corporate-training.webp
frontend/public/images/programs/category-executive-team-retreats.webp
frontend/public/images/programs/category-professional-coaching.webp
frontend/public/images/programs/category-ai-digital-future.webp
frontend/public/images/programs/category-student-youth-development.webp
frontend/public/images/programs/ai-digital-fluency.webp
frontend/public/images/programs/hse.webp
frontend/public/images/programs/advanced-leadership.webp
frontend/public/images/programs/strategic-hr.webp
frontend/public/images/programs/corporate-finance.webp
frontend/public/images/programs/modern-marketing.webp
frontend/public/images/programs/procurement-management.webp
frontend/public/images/programs/high-impact-soft-skills.webp
frontend/public/images/programs/end-to-end-enterprise-training-management.webp
frontend/public/images/programs/digital-transformation-system-adoption-training.webp
frontend/public/images/programs/service-excellence-client-retention.webp
frontend/public/images/programs/high-impact-soft-skills-team-dynamics.webp
frontend/public/images/programs/strategic-alignment-visioning-retreats.webp
frontend/public/images/programs/modern-people-engagement-wellbeing-offsites.webp
frontend/public/images/programs/cross-functional-synergy-offsites.webp
frontend/public/images/programs/the-transformational-leader.webp
frontend/public/images/programs/first-time-manager-coaching.webp
frontend/public/images/programs/confidence-career-acceleration.webp
frontend/public/images/programs/ai-fluency-for-hr-ld-professionals.webp
frontend/public/images/programs/generative-ai-for-corporate-productivity.webp
frontend/public/images/programs/leading-through-technological-friction.webp
frontend/public/images/programs/the-corporate-readiness-boot-camp.webp
frontend/public/images/programs/confidence-resilience-identity-building.webp
```

That is 34 files: 4 source/test/script files and 29 images (plus this audit report as the only file actually created). `frontend/public/images/programs/.gitkeep` is **not** proposed for deletion if the folder is retained for future assets.

**Scripts / npm scripts to remove or rewrite (not files to delete unless listed above):**
- Remove `frontend/package.json:18` `"prepare:images"` entry (generator deleted).
- Rewrite `frontend/scripts/check-content.mjs:104-116` to remove the hard-coded `56+ Programs` warning and the `program-locations.placeholder.ts` warning, and to validate uploaded image URLs instead of static local paths.
- Rewrite `frontend/src/lib/programs.ts`, `src/lib/validation/institute-program.ts`, `src/lib/admin-program-list-state.ts`, `src/types/program.ts`, `backend/src/programs/programs.constants.ts` to use managed categories/locations and backend-only program data. These are edits, not deletions.
- Rewrite the tests and e2e assertions listed in K.1/K.2; do not simply delete coverage.

**Database collections/documents to delete — proposal only:**
- **Development `redefine_dev`, collection `programs`:** the only document is `hbl-program-c9awar` (`source: institute`, `status: approved`, `isPublished: true`, `institute: 6afef82a13397271193a419b`). If the owner classifies it as test data, delete **exactly this one document** (`_id` to be captured in an approved migration/dry-run). If it is wanted as seed data, delete **nothing** in `programs`.
- **No other collection should be touched.** `admins`, `trainer_applications`, `institute_applications`, `contact_messages` and legacy `business_applications` are out of scope.
- **Production `redefine_prod`: no deletion proposed and no connection made.** Any production cleanup requires a separate explicit instruction, a snapshot/backup and an owner-supplied document list.

**Not proposed for deletion:** `frontend/public/images/hero/hero-poster.webp`, `frontend/public/images/trainers/mehnaz-majeed.webp`, branding assets, `generate-hero-poster.mjs`, `prepare-brand-assets.mjs`, `frontend/src/data/site-stats.ts` (its `56+ Programs` value needs owner confirmation, not deletion), and all non-program application data.

---

## Audit footprint and open decision

- **Created:** `docs/audit/CR04_AUDIT.md` (this file).
- **Modified/deleted:** none.
- **Git operations:** created branch `cr04/phase-00-audit` from the clean `ui/navbar-update` working tree; no commit made at the time of writing.
- **Commands run:** versions, git status/log/branch/stash/tag, package-script lint/typecheck/test/build/check:content in both apps, throwaway read-only MongoDB queries against `redefine_dev`, and read-only file/grep inspections of seed/init/upload/script/test code (including a completed background audit worker).
- **Awaiting owner decision:** image storage/serving model, category/location identity model, whether the single dev `program` document is disposable, and approval of the deletion scope above. No destructive action will be taken without that approval.
