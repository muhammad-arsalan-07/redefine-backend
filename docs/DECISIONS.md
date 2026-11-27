# Decisions & Open Questions

**Historical note:** This file records the pre-split/combined-project state or phase evidence. Paths, counts and commands referring to `frontend/` or `backend/` are retained only as historical context and are not current setup instructions for this backend-only repository.

Project: **RE-DEFINE Corporate Training & Consulting Website**
Source of truth: `PROJECT_BLUEPRINT.md` (repository root).

This file records the architectural decisions, unresolved owner questions and the data
retention policy. Any owner-approved deviation from the blueprint must be recorded here.

## Architectural decisions

| # | Decision | Rationale |
|---|----------|-----------|
| AD-01 | **Monorepo, two apps** (`frontend/` Next.js, `backend/` NestJS), no shared workspace tooling | Simple for OpenCode; independent deploys. Shared constants are duplicated deliberately (tiny) |
| AD-02 | **Programs are DB-backed; public trainers/partners/testimonials remain static TS data** | CR-03 supersedes the v1 static-program rule. The 23 original programs remain as seed/fallback content and static slugs; live public data comes from the `programs` SQL table |
| AD-03 | **MySQL/MariaDB via Prisma is the only runtime data store** (`admins`, `trainer_applications`, `trainer_application_skills`, `institute_applications`, `contact_messages`, `programs`, `categories`, `locations`, `program_images`) | CR-03 added institute identity and program persistence; CR-04 added managed category/location references and binary image storage behind a storage interface; M11 completed the SQL-only cutover. The deprecated `business_applications` intake alias was removed; applications live in `institute_applications` |
| AD-04 | **Same-origin API via Next.js rewrites** (`/api/v1/*` → backend) | The httpOnly auth cookie is first-party, so `SameSite=Lax` works, no cross-site cookie hacks, CORS stays minimal |
| AD-05 | **JWT in httpOnly, Secure, SameSite=Lax cookie** (no `localStorage`) | Prevents token theft via XSS |
| AD-06 | **Stateless JWT + `tokenVersion` on admin** | Logout clears cookie; password change/forced revoke increments `tokenVersion` so old tokens die. No session store needed |
| AD-07 | **Two validation layers**: Zod (+react-hook-form) on the frontend, class-validator DTOs on the backend | UX + security. Backend is authoritative |
| AD-08 | **Admin UI = client-rendered pages calling the API with the cookie**; `middleware.ts` only does a UX redirect when the cookie is absent | Real authorization is enforced by the backend guard, never by the frontend |
| AD-09 | **Public program filtering is server-side over approved records**; the client filters the returned list | Draft/rejected/unpublished programs and inactive-owner programs must never enter a public response |
| AD-10 | **Admin search uses escaped, case-insensitive LIKE filters** across a few fields with pagination | SQL tables are small; avoids premature full-text search/text-index complexity |
| AD-11 | **Honeypot + rate limiting** for spam (Cloudflare Turnstile optional, feature-flagged) | Free, low-friction; upgrade path exists |
| AD-12 | **Versioned REST API prefix `/api/v1`** | Cheap future-proofing |
| AD-13 | **Homepage section copy lives in section-specific data files** (`src/data/home-hero.ts`, `src/data/site-stats.ts`, `src/data/calendar.ts`); the shared CTA banner copy stays in `src/data/home.ts` | CR-01 replaced the old single `home.ts` copy layer. Components still stay free of hardcoded content and copy is derived only from DOCX facts. `home.ts` is retained because the About page renders the shared `CtaBanner` |
| AD-14 | **About-page copy lives in `src/data/about.ts`** | Phase 11 follows AD-13: the DOCX biography, experience entries, achievement, philosophy quote (marked `// TODO(CONTENT): owner to confirm`, Q-05) and why-work-with points live in one data layer, with `src/types/about.ts` describing the shapes |
| AD-15 | **Form and public-page copy lives in `src/data/forms.ts`** | Phase 12 keeps labels, error wording, the thank-you message and the suggested industry list out of the components (consistent with AD-13/AD-14); only the field markup stays in `src/components/forms` |
| AD-16 | **Admin UI Foundation & Cookie Session** | Client-rendered admin shell, SWR session hook on `/auth/me`, UX redirect in `middleware.ts`, and password rotation; JWT remains strictly inside httpOnly cookie `rd_admin_token` and is never read or stored by the frontend. CR-03 adds a parallel institute session with a different secret and cookie |
| AD-17 | **CR-01 homepage redesign** | The home page is now hero video → statistics bar → 2026 OEP calendar download → searchable program listing, with the shared Navbar and Footer. Hero video and calendar PDF availability are resolved server-side from real files; missing media is never faked. Statistics are derived from the static catalogue/trainer data, and the unconfirmed city stat is hidden in production and gated by `NEXT_PUBLIC_SHOW_PLACEHOLDERS` with a visible badge. The old slider, partners, testimonials, trainers, why-choose, expertise, how-we-work and CTA home sections were removed; `CtaBanner` and `expertise.ts` stay because the About page uses them |
| AD-18 | **CR-02 partner registration (individual + institute)** | `/register/trainer` is one partner registration form with a `registrationType` discriminator (`individual` default, `institute`). In the v1 baseline both types shared `trainer_applications`; CR-03 migrated institute records to `institute_applications`. Institute passwords are hashed with argon2id into `passwordHash` (`select: false`) and are now used by the institute login implemented in AD-19; individual trainer and business applicants still get no account. Field mapping: Primary Specialization → `expertise`, Professional Bio / Company Overview & Mission → `introduction`, Years of Experience → `yearsOfExperience`. The `{ email, registrationType }` uniqueness rule is preserved; legacy documents without `registrationType` are treated as individual. Organization-size ranges are provisional pending client confirmation (Q-19) |
| AD-19 | **CR-03 institute accounts and DB-backed programs are implemented** | Phases 6–13 added institute auth, institute/admin program APIs and UIs, and approved-only public programs; Phase 14 added lifecycle/security/regression coverage. This supersedes AD-02/AD-03/AD-09 for programs and narrows “applicants never get accounts” to individual trainers and businesses, with approved institutes as the sole exception. Details and residual risks are in the CR-03 section below |
| AD-20 | **Forced institute password-change paths are matched exactly** after stripping `/api/v1` | Phase 14 fixed a verified suffix-matching bypass; `/institute/programs/...` is no longer mistaken for the allowed change-password route |
| AD-21 | **`/register/business` is removed, not redirected** | Owner confirmed the deprecated alias should return `404`; the regression assertion was deliberately updated from a `308` + `Location` expectation |
| AD-22 | **Phase D calendar downloads and SEO** | The approved 2026 OEP calendar PDF is now offered on both Home and `/calendar` through the same `calendarContent`/`resolveCalendarState` source of truth. `/calendar` is indexable (no `robots: noindex`) and listed in `sitemap.ts`; its card shows the real 172 KB file size read by the same server-side existence check. Missing-file behavior is unchanged: hidden in production, disabled "PDF pending" button with a warn badge in placeholder mode. |
| AD-23 | **cPanel deployment is documented as host-dependent** | `docs/DEPLOYMENT_CPANEL.md` does not assert a MariaDB version, Node.js Selector version, SSH access, Remote MySQL access, process/memory limits, disk quota or `max_allowed_packet`; each is an owner/host confirmation item. |
| AD-24 | **The committed root `.env.production.example` is a placeholder inventory, not a runnable single-app env file** | It lists backend and frontend variables only so the owner can split them into the host's environment settings. Real secrets stay in the host secret store or git-ignored files. |

### CR-02: partner registration notes

- **Discriminator, not a new table.** `registrationType` is an enum with a default of
  `individual`, so pre-CR-02 trainer rows remain valid and are read as individual
  applications.
- **Amended "no accounts" rule.** Individual trainers and businesses still create only an
  application, not an account. CR-03 is the deliberate exception: an institute application
  approved by an admin can be activated and signed in at `/institute/login`.
- **Institute password.** `passwordHash` is written only for institute registrations, is
  `select: false`, is never returned by the public or admin API, and is never logged. CR-03
  now verifies it for login; an admin can replace it with a temporary password that must be
  changed on first login. There is no public self-service reset or e-mail verification flow.
- **Field mapping.** Primary Specialization maps to the existing `expertise` field, the
  Professional Bio (individual) and Company Overview & Mission (institute) map to
  `introduction`, and Years of Experience maps to `yearsOfExperience`. `qualifications` and
  `profileUrl` remain optional legacy schema fields but are rejected from new submissions.
- **Duplicate prevention.** One application per e-mail **per registration type**; the same
  e-mail may register once as an individual and once as an institute. A duplicate returns
  `409` with the friendly trainer message.
- **Migration (historical).** The old `npm run db:migrate-cr02` helper was idempotent:
  it set a missing `registrationType` to `individual` and synced the new indexes. It was
  removed in M10; reviewed Prisma migrations are the only schema source. Take a SQL
  backup/snapshot before schema changes.

### CR-03: institute accounts and DB-backed programs (implemented)

Status: **implemented on `cr03/phase-14-qa-security`**. The historical planning context is
in `docs/audit/CR03_AUDIT.md`, sections J and K; the decisions below record what was
actually built in Phases 6–14. The `pre-cr03-baseline` tag still contains no institute
accounts or `programs` table, which is why the audit describes those capabilities as
missing.

Implemented decisions:

- **Institute identity.** Approved institute applications are activated in place in the
  `institute_applications` table; there is no separate `institutes` table. The
  same e-mail can still exist as an individual trainer and as an institute because the
  `{ email, registrationType }` rule was carried into the migration. An admin can approve,
  suspend/reactivate and issue a temporary password from
  `/admin/institute-applications`.
- **Programs.** `programs` is the live source for public program pages, homepage listings,
  sitemap and SEO. The original 23 static programs remain as immediate/fallback content
  and for static slug generation; the legacy slugs keep working. New program slugs are
  rendered from the API.
- **Program lifecycle.** Institute users can create, edit, delete and submit programs;
  admins can create programs directly and approve/reject/publish/unpublish them. Public
  reads are server-side filtered to `status: approved`, `isPublished: true` and an
  approved + active owner. Drafts, rejected and unpublished programs never appear in
  public pages, sitemap or search engines.
- **Visibility propagation.** Public program reads use cached server fetches (60-second
  revalidation plus client-side SWR with no polling). Approval changes become visible
  after that short cache window; the 60-second bound was chosen instead of complex
  cross-request invalidation (see AD-03/AD-09 implementation notes in the audit addendum).
- **Session isolation.** Admin and institute sessions use different JWT secrets
  (`JWT_SECRET` / `INSTITUTE_JWT_SECRET`) and different httpOnly cookies
  (`rd_admin_token` / `rd_institute_token`). Institute tokens carry `role: 'institute'`
  and are rejected by admin guards; admin cookies are never accepted by institute guards.
  Both portals are `noindex` and middleware redirects are UX-only.
- **Institute recovery and revocation.** Temporary passwords force a password change via
  an exact-path allow-list before any other institute route. Failed logins lock after
  five attempts for 15 minutes; `tokenVersion` is incremented on password change,
  temporary-password issue, suspension and approval loss. Logout clears the cookie but
  does not rotate `tokenVersion` (residual risk below).
- **Password policy.** Institute passwords remain 8–128 characters with no character-class
  rule, matching the existing CR-02 registration contract rather than the stricter admin
  policy. This is an accepted implementation deviation from the original planning text;
  it is recorded as a residual risk in `docs/SECURITY_REVIEW.md`.
- **Trainer and business flows.** Individual trainer registration, legacy business
  intake, application status/notes and the public contact form were preserved. The only
  deliberate routing change in Phase 14 was removal of the deprecated `/register/business`
  → `/register/institute` 308 redirect; that path now returns `404`.

Remaining owner questions are unchanged in Section 16; Q-19 (organization-size ranges)
and the final institute-journey wording are still content decisions, not blockers for the
implemented security model.

## Unresolved questions for the owner

| ID | Question | Blocks / affects |
|----|----------|------------------|
| Q-01 | Real contact e-mail, phone/WhatsApp, address (or "by appointment"), office hours? | Contact page, footer, JSON-LD |
| Q-02 | Social profile URLs (LinkedIn, Instagram, Facebook, X, YouTube)? | Footer |
| Q-03 | Is **Career Counselling** a program to list (DOCX mentions it under *For Professionals* but defines none)? Provide text if yes | Programs data |
| Q-04 | Can you provide the logo as transparent **SVG/PNG** (and a white/reversed version)? Which tagline should appear in the hero: "Performance Through Reinvention" (DOCX) vs "Reinventing Performance" (logo)? | Navbar/footer on dark backgrounds, branding |
| Q-05 | Approve the philosophy quote suggested in the DOCX as your official statement? | About page |
| Q-06 | Any additional trainers (name, photo, short bio, expertise)? | Trainers section |
| Q-07 | Licensed photography for hero and 6 categories (or approve stock selection)? | Visual quality |
| Q-08 | Hosting preferences (Vercel/Render/Railway/VPS) and budget? | Phase 17 |
| Q-09 | Domain name? Existing e-mail provider? | Phase 17 |
| Q-10 | Do you want an e-mail notification to you on each new submission, and a confirmation e-mail to applicants? (Not in v1) | Post-launch |
| Q-11 | Partner/client logos you are permitted to display (are Reckitt/PSTD logos allowed? They are employers in the bio, not confirmed partners) | Partners section |
| Q-12 | Real testimonials/reviews (DOCX asks for an example "review block")? | Testimonials section |
| Q-13 | Open-enrollment: details per track (duration, audience, outcomes) and the approved **2026 OEP calendar PDF** for the homepage download (drop it at `frontend/public/files/re-define-2026-oep-calendar.pdf`)? | Programs data, calendar section |
| Q-14 | Dates/employment periods, education and certifications you want shown on About? | About page |
| Q-15 | Privacy policy/terms text (or approve generated draft for legal review)? | Legal pages |
| Q-16 | Should "HSE" be expanded (e.g., Health, Safety & Environment) on the site? | Programs data |
| Q-17 | The DOCX mentions comparing programs with PSTD, KSBL, IBA, LUMS and a stray mobile-phone URL (whatmobile.com.pk) — confirm this is internal research only and not website content | Scope |
| Q-18 | Approved **hero video** (desktop 16:9, optional portrait mobile crop) and a poster still? Until supplied, the hero shows a temporary branded poster and no video | Hero section |
| Q-19 | Confirm the institute **organization-size ranges** (`1-10`, `11-50`, `51-200`, `201-500`, `500+`) | Institute registration form, admin list/detail display |
| Q-20 | What exact MariaDB/MySQL version does the production host provide? | cPanel deployment, compatibility verification |
| Q-21 | Which Node.js versions are available in the host's Node.js Selector, and which one can run the built backend and frontend? | cPanel application setup; `.nvmrc` is 26 and the Docker image uses Node 22, but the host version is unknown |
| Q-22 | Is SSH access available for deployment and script execution, or must all steps use the cPanel UI? | cPanel deployment method |
| Q-23 | Is Remote MySQL needed, and if so what host/IP allow-list applies? Is the app on the same host able to use the local DB host? | `DATABASE_URL` host and network rules |
| Q-24 | What memory and process limits apply to each Node.js application? | Backend/frontend process sizing and restart behavior |
| Q-25 | What disk quota and database quota apply, including backup retention for `program_images`? | Capacity planning and backups |
| Q-26 | What is the server `max_allowed_packet`, and can it be raised to at least 409,600 bytes? | Program image uploads; `npm run db:info` check |
| Q-27 | Will the owner run `docs/CPANEL_STAGING_CHECKLIST.md` on the real cPanel staging database and send the `db:info` output before deployment approval? | Final host compatibility proof; no production deployment before this passes |

## Content corrections and enrichments

| Ref | Item | Handling |
|-----|------|----------|
| C-01 | Appendix A.2 Student & Youth description contains a DOCX singular typo ("young entry-level professional particularly empowering women…") | The data uses the grammatical plural "professionals". No other wording changed |
| M-06 | Open-enrollment tracks 2–8 have only topic names in the DOCX | Each `description` is built from the exact track 1 template, replacing only the topic name. No additional claims; flagged for owner enrichment (Q-13) |
| C-02 | Phase 9 needed image paths for hero slides and dev-only partner logos | Superseded by CR-01: the hero slider and partner logos were removed, and `generate-placeholder-images.mjs` no longer creates them. The hero poster is a separate temporary branded still generated by `generate-hero-poster.mjs`; it is not a fake photograph or video |
| C-03 | CR-01 needed a hero video, poster still and 2026 OEP calendar PDF | Missing files degrade honestly: no video element, poster-only hero, and the calendar download hidden in production (or shown as "PDF pending" with a badge in placeholder mode). `npm run check:content` warns about each missing asset. Phase D resolved the calendar PDF: the approved file now exists and is linked from Home and `/calendar`; the disabled pending mode remains for any future missing file. |

## CR-04 — Backend-only programs, managed references and image storage

| # | Decision | Rationale |
|---|----------|-----------|
| CR04-01 | **Backend-only public programs**; static frontend program data and the CR-03 static+dynamic hybrid are superseded | The public catalogue now reads only from the backend. CR-03 static seed/fallback content is no longer used as a runtime source. |
| CR04-02 | **Categories and locations are admin-managed SQL tables referenced by programs** | Programs store numeric category/location foreign keys (exposed as string IDs in the API), not free-text or hardcoded frontend enums. Admin CRUD is protected; public and institute forms consume backend-provided options/filter options. |
| CR04-03 | **Program images are optimized binary data stored in SQL behind a storage interface** | `ProgramImageStorage` isolates persistence. The implementation stores processed WebP binaries in the `program_images` table; controllers/mappers depend on the interface, allowing a future Cloudinary/S3 implementation without endpoint contract changes. |
| CR04-04 | **Delete protection for in-use references** | Categories and locations that are referenced by any program cannot be deleted; the API returns 409. Renaming is allowed and public/admin/institute displays resolve the current reference name. |
| CR04-05 | **Filter options come from backend public data** | Public filter options are derived from visible approved/published programs and their resolved references. Unknown or disappeared slugs in URL state fall back to “All”/are removed rather than breaking the page. |

## DB-MIGRATION — MySQL/MariaDB via Prisma (Phase M1 decisions)

These decisions were recorded during M1 planning, before the database layer was changed.
Prisma is now installed and the SQL-only cutover is complete; the exact versions below
were the pinning target for the later phases.

| # | Decision | Rationale / evidence |
|---|----------|----------------------|
| DB-MIGRATION-01 | **ORM = Prisma 7, exact stable target `7.10.1`** (`prisma@7.10.1` dev dependency and `@prisma/client@7.10.1` runtime dependency when installation begins) | Prisma's own [release status](https://www.prisma.io/docs/orm/release-status) says ORM 8 is a **release candidate** and that `latest` installs the RC CLI, which cannot read `schema.prisma` or run `generate`/`migrate dev`. On 2026-11-26 the npm dist-tags were `prisma latest = 8.0.0-rc.36`, `prisma prev = 7.10.1`, `@prisma/client latest = 7.10.1`. Pin exact versions, not a floating `^7`, so later phases cannot drift to the RC. |
| DB-MIGRATION-02 | **One Prisma provider: `mysql`**, used for both MySQL and MariaDB, with the `@prisma/adapter-mariadb` driver adapter | The MySQL wire protocol is shared. A single schema and migration set avoids a provider fork; the adapter is the supported way to connect to MariaDB from Prisma 7. |
| DB-MIGRATION-03 | **Local development SQL: containerized MySQL 8.0 plus MariaDB 10.11/11.4** | `docker-compose.db.yml` is the local test matrix for the reviewed migrations. Docker is available in the current development environment; `docs/LOCAL_DATABASES.md` records the local containers. These are test targets, not a claim about the production host. |
| DB-MIGRATION-04 | **Production floor: MariaDB 10.6 and MySQL 8.0. Target MariaDB 10.11 or 11.4+, pending host confirmation** | Keeps the supported floor explicit. The preferred target is the newer MariaDB LTS line; the host decision remains an owner question. |
| DB-MIGRATION-05 | **Integer auto-increment primary keys internally; serialized as strings in the API** | The public contract already exposes IDs as strings. Tests use numeric SQL fixtures with string-valued HTTP ids; `backend/test/support/ids.ts` is the single place that defines those string fixtures. The HTTP response contract stays string-in/string-out. |
| DB-MIGRATION-06 | **Every table explicitly uses `utf8mb4` and `utf8mb4_unicode_ci`; never `utf8mb4_0900_*`** | Guarantees identical sort/collation behaviour on MySQL and MariaDB. MySQL 8's `0900` collations do not exist on MariaDB. |
| DB-MIGRATION-07 | **No JSON columns, no UUID column type, no `RETURNING`, no triggers, no stored procedures, and no raw SQL built from user input** | Preserves portability across MySQL/MariaDB and avoids SQL-injection paths. Prisma queries and parameterized access only; raw SQL, if ever needed, must use bound parameters and no concatenated user input. |
| DB-MIGRATION-08 | **Money uses `DECIMAL`; the API still returns JSON numbers** | Preserves exact storage without changing the public price contract (the audit records `price` as a number and the contract tests pin it). |
| DB-MIGRATION-09 | **Existing lowercase enum values are preserved exactly** (`pending`, `approved`, `rejected`, `contacted`, `new`, `handled`, `admin`, `institute`, etc.) | Frontend and persisted expectations rely on lowercase strings; changing case would be a public contract break. |
| DB-MIGRATION-10 | **Migrations: `prisma migrate dev` locally, `prisma migrate deploy` in production** | Normal Prisma workflow: local iteration creates reviewed migration files; production only applies reviewed migrations and never runs dev commands against a non-test database. |
| DB-MIGRATION-11 | **All pre-cutover data is discarded at cutover** | No data backfill was attempted. This avoids inventing mappings between legacy ids and integer keys or carrying stale review state. Existing login sessions also end at cutover because IDs change. |
| DB-MIGRATION-12 | **Images remain optimized binary data in a separate table; no third-party storage** | Continues the `ProgramImageStorage` abstraction recorded in CR04-03. Endpoint URLs, version query strings and binary responses stay unchanged. |
| DB-MIGRATION-13 | **Temporary migration shims were removed when the cutover completed** | Modules migrated one at a time; the M11 cleanup removed the remaining test-only fixture helpers, id adapters and error adapters. No cross-store shims remain. |
| DB-MIGRATION-14 | **Existing login sessions end at cutover** | JWT subjects were legacy document ids; SQL uses integer keys serialized as strings, so old tokens cannot be mapped safely. Users sign in again after the cutover. |
| DB-MIGRATION-15 | **Phase M1 makes no application, dependency or database-layer changes** | Only decisions/docs, local database instructions, the typecheck baseline/scripts, the ID helper and characterization tests are allowed. The Prisma packages are installed in a later phase. |

**M9 implementation note:** DB-MIGRATION-12 is now implemented in SQL. The
`program_images` table already created in the reviewed M2 migration set is the
live store; no third-party provider or new migration was introduced. The legacy
adapter/schema and image index registration were removed, while the HTTP
contract and processing pipeline stayed unchanged.

## M12 final documentation note

The reviewed SQL design is final: three Prisma migrations, one `mysql` provider,
`DATABASE_URL` as the only runtime database setting, and nine base tables
(including the `trainer_application_skills` child table) with string-valued IDs
at the HTTP boundary. M12 changed documentation and deployment
artifacts only. It added the tracked placeholder inventory
`.env.production.example`, `docs/DEPLOYMENT_CPANEL.md` and
`docs/DATABASE_OPERATIONS.md`, and corrected the local-development, deployment,
runbook and smoke-test descriptions to match the implementation. Host-specific
cPanel facts remain open questions Q-20–Q-26; they must not be assumed.

## M13 final QA note

M13 is a database-compatibility and verification phase, not a feature phase.
The full backend unit, live-SQL, e2e and contract suites and the frontend
regression suite were run against fresh databases on MySQL 8.4.13, MariaDB
10.11.19 and MariaDB 11.4.13; `docs/DATABASE_COMPATIBILITY.md` records the
matrix. No schema, migration, public API or application behaviour changed. The
test-only additions cover exact ENUM value sets, `max_allowed_packet`, one-connection
pool exhaustion, login-injection payloads and direct self-service status-change
attempts. Host compatibility is **not** proven by these container results:
`docs/CPANEL_STAGING_CHECKLIST.md` must pass on the real cPanel staging database
before deployment is approved.

## Data retention

- Review and delete **rejected applications after 12 months**.
- Pre-cutover data and sessions were discarded at cutover. For v1, deletion is performed
  **manually in SQL** with approved tooling; there are no delete endpoints in the
  application.
- Collect only the data listed in the blueprint's schemas, and keep the consent record
  (`consentAccepted`) for each submission.
