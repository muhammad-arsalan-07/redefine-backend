# CR-03 Phase 0 — Repository Audit

**Historical note:** This file records the pre-split/combined-project state or phase evidence. Paths, counts and commands referring to `frontend/` or `backend/` are retained only as historical context and are not current setup instructions for this backend-only repository.

**Project:** RE-DEFINE Corporate Training & Consulting Website
**Audit date:** 2026-11-18
**Audit branch:** `cr03/phase-00-audit`
**Audit base commit:** `2cd84385205688e33dcddc6c29988cf6d9bf9d5c` (`cr-02: partner registration form (individual and institute)`)
**Mode:** Read-only. No source, configuration, dependency, database or data was modified. The only file created by this phase is this report.

**Scope of this audit:** establish the factual baseline before CR-03 (roles Admin / Institute / Trainer, institute login after admin approval, institute-created programs with admin approval, admin-created programs, approved-only public programs).

> Historical document: MongoDB was replaced by MySQL/MariaDB through Prisma and completely removed in M11; all Mongo statements below describe the pre-migration tree only.

**Method:** every statement below is grounded in a file path or a command result. Where something does not exist, the report says **not found** rather than guessing. Commands were run from the repository root unless a working directory is stated.

---

## A. Repository state and history

### A.1 Initial `git status` and `git log` (verbatim)

```
On branch feature/cr-02-partner-registration
nothing to commit, working tree clean
2cd8438 cr-02: partner registration form (individual and institute)
7c87569 updated  image
ab5f7e9 cr-01c: stats cards and calendar heading size
3815ced content: add 2026 OEP calendar PDF
b387b5a cr-01: homepage redesign
feature/cr-02-partner-registration
```

The working tree was **clean** before the audit branch was created and remained clean at the end of the audit. No dirty files, no untracked files, no ignored files relevant to source (`git status --porcelain --untracked-files=all` returned nothing).

### A.2 Branch created for this phase

```
git checkout -b cr03/phase-00-audit
Switched to a new branch 'cr03/phase-00-audit'
```

`git rev-parse HEAD` → `2cd84385205688e33dcddc6c29988cf6d9bf9d5c`
`git branch --show-current` → `cr03/phase-00-audit`

### A.3 Commit history

The repository contains **22 commits in total**, not 30. All are listed below (`git log -30 --oneline` returned 22 lines).

| # | Hash | Subject |
|---|------|---------|
| 1 | `2cd8438` | cr-02: partner registration form (individual and institute) |
| 2 | `7c87569` | updated  image |
| 3 | `ab5f7e9` | cr-01c: stats cards and calendar heading size |
| 4 | `3815ced` | content: add 2026 OEP calendar PDF |
| 5 | `b387b5a` | cr-01: homepage redesign |
| 6 | `86008f7` | exclude environment files from git tracking |
| 7 | `7962ecb` | phase-17: deployment preparation |
| 8 | `4197254` | phase-15: integration and polish |
| 9 | `fdab223` | phase-14: fix admin detail build |
| 10 | `9d8d5e4` | phase-14: admin management |
| 11 | `5488e97` | phase-13: admin ui foundation |
| 12 | `c9a8b25` | phase-12: contact and registration |
| 13 | `13c25f5` | phase-11: about page |
| 14 | `a570d5a` | phase-10: homepage |
| 15 | `9e858f3` | phase-09: static data and programs |
| 16 | `87b2817` | phase-08: frontend foundation |
| 17 | `042c4e6` | phase-07: contact api and stats |
| 18 | `f86fecc` | phase-06: application APIs |
| 19 | `5f76a4e` | phase-05: admin auth |
| 20 | `0f56cfe` | phase-04: mongodb and schemas |
| 21 | `d1f669d` | phase-03: backend foundation |
| 22 | `2ba1590` | phase-02: initialize apps |

`a60c915 phase-01: workspace setup` exists in `git log -30` output as the 23rd entry in the reflog listing shown during the session, but the `--oneline` output above is the authoritative list returned by `git log -30 --oneline` (22 rows). No commits were made during this audit.

### A.4 Branches, tags, stashes

```
git branch -a
  feature/cr-01-homepage-redesign
* feature/cr-02-partner-registration
  fix/cr-01c-stats-calendar-heading
  main
  remotes/origin/HEAD -> origin/main
  remotes/origin/main
```

- After this phase: `cr03/phase-00-audit` (local, current).
- **Tags:** none (`git tag` returned nothing).
- **Stashes:** none (`git stash list` returned nothing).
- **Remote branches:** only `origin/main`.
- **No `fix/cr-02b-two-registration-types` branch exists** in the current refs.

### A.5 Discarded-work leftovers (read-only findings)

These are real artifacts of the abandoned CR-02b attempt. **Nothing was deleted or modified.**

1. **Reflog evidence of the abandoned branch.** `git reflog` shows `fix/cr-02b-two-registration-types` checked out three times, all at `2cd8438`, with no commit made on it:
   ```
   2cd8438 HEAD@{...}: checkout: moving from fix/cr-02b-two-registration-types to feature/cr-02-partner-registration
   2cd8438 HEAD@{...}: checkout: moving from feature/cr-02-partner-registration to fix/cr-02b-two-registration-types
   2cd8438 HEAD@{...}: checkout: moving from fix/cr-02b-two-registration-types to feature/cr-02-partner-registration
   ```
2. **Agent checkpoint refs contain abandoned work.** `git for-each-ref refs/agents` lists 12 checkpoint refs under two agent sessions. The relevant one is:
   ```
   refs/agents/83c61428-8974-443f-b991-dda5802fdc24/checkpoints/turn/1  9139d45
   ```
   Commit `9139d45` adds exactly one file, `frontend/src/app/(public)/register/institute/page.tsx` (21 lines), whose body is a redirect:
   ```tsx
   export default function InstituteRegistrationPage() {
     redirect('/register/trainer?type=institute');
   }
   ```
   It is not reachable from any branch (`git branch -a --contains 9139d45` is empty).
   A second session, `refs/agents/8d4e5b0e-...`, has 10 checkpoint commits based on a **pre-CR-01 baseline** (its diff against `2cd8438` deletes CR-01 files and restores the old slider/testimonials/partners sections). It is unrelated to CR-02b and must not be merged.
3. **Empty leftover directories** (invisible to `git status`, because Git does not track empty directories):
   - `frontend/src/app/(public)/register/institute/` — empty.
   - `backend/src/institute-applications/dto/` — empty.
   - `backend/src/institute-applications/schemas/` — empty.
   No files exist in any of them.
4. **Stale `.next` artifacts.** `.next/types/validator.ts` still references `src/app/(public)/register/institute/page.js`, which no longer exists. This is the cause of the initial typecheck failure documented in section C. It is build output only and is gitignored.
5. **Dangling blobs.** `git fsck --lost-found` reports more than 20 dangling blobs (output truncated after 20). These are unreferenced objects, not checked-out work.
6. **No leftover route for `/register/institute` in the build.** `next build` does not emit `/register/institute` (see C.3).

### A.6 Grep sweep for CR-02/CR-03 terms

Command pattern: recursive `Select-String` over `*.ts,*.tsx,*.mjs,*.json,*.md,*.yml,*.yaml`, excluding `node_modules`, `.next`, `dist`, `.git`, and `package-lock.json`.

**`registrationType` — 28 files:**

```
backend/src/common/constants/registration.ts
backend/src/database/schemas.spec.ts
backend/src/scripts/migrate-cr02.ts
backend/src/trainer-applications/dto/create-trainer-application.dto.ts
backend/src/trainer-applications/dto/list-trainer-applications.dto.ts
backend/src/trainer-applications/schemas/trainer-application.schema.ts
backend/src/trainer-applications/trainer-applications.service.ts
backend/test/trainer-applications.e2e-spec.ts
docs/DECISIONS.md
frontend/src/app/(public)/register/trainer/page.tsx
frontend/src/components/admin/AdminApplicationDetail.test.tsx
frontend/src/components/admin/AdminApplicationDetail.tsx
frontend/src/components/admin/AdminApplicationsList.test.tsx
frontend/src/components/admin/AdminApplicationsList.tsx
frontend/src/components/admin/FilterBar.tsx
frontend/src/components/admin/index.ts
frontend/src/components/admin/RegistrationTypeBadge.tsx
frontend/src/components/forms/index.ts
frontend/src/components/forms/PartnerRegistrationForm.test.tsx
frontend/src/components/forms/PartnerRegistrationForm.tsx
frontend/src/components/forms/RegistrationTypeSelector.tsx
frontend/src/lib/api/public.test.ts
frontend/src/lib/validation/schemas.test.ts
frontend/src/lib/validation/schemas.ts
frontend/src/lib/admin-list-state.test.ts
frontend/src/lib/admin-list-state.ts
frontend/src/types/admin.ts
PROJECT_BLUEPRINT.md
```

**`passwordHash` — 18 files:**

```
backend/src/admin/schemas/admin.schema.ts
backend/src/admin/admins.service.ts
backend/src/auth/auth.service.spec.ts
backend/src/auth/auth.service.ts
backend/src/auth/password-policy.ts
backend/src/common/schemas/to-json.plugin.ts
backend/src/database/schemas.spec.ts
backend/src/seed/reset-admin-password.ts
backend/src/seed/seed-admin.ts
backend/src/trainer-applications/schemas/trainer-application.schema.ts
backend/src/trainer-applications/trainer-applications.service.ts
backend/test/auth.e2e-spec.ts
backend/test/business-applications.e2e-spec.ts
backend/test/contact-messages.e2e-spec.ts
backend/test/dashboard.e2e-spec.ts
backend/test/trainer-applications.e2e-spec.ts
docs/DECISIONS.md
PROJECT_BLUEPRINT.md
```

**`institute`:** the same registration files as above plus `backend/src/trainer-applications/...`, `frontend/src/components/admin/RegistrationTypeBadge.tsx`, and docs/blueprint. **Not found:** any `/admin/institutes` route, any `/register/institute` page, any `institutes` collection, any institute auth strategy.

**`business`:** `business_applications` collection, `BusinessRegistrationForm`, `/register/business`, `/admin/business`, business module/DTO/service/controller/schema, dashboard `businessApplications` counters. Business is **not** a third `registrationType` value.

**Programs routes/collections:** `grep -i program` in `backend/src` matches only sample sentence text in `backend/src/database/schemas.spec.ts`. **Not found:** a programs module, controller, service, schema, collection, or admin route.

### A.7 File inventory

`git ls-files` → **401 tracked files**.

| Area | Tracked files |
|------|---------------|
| Repository root | 6 (`.editorconfig`, `.gitignore`, `.nvmrc`, `PROJECT_BLUEPRINT.md`, `README.md`, `docker-compose.dev.yml`) |
| `backend/` (total) | 125 |
| `backend/src/` | 101 |
| `backend/test/` | 9 |
| `frontend/` (total) | 262 |
| `frontend/src/` | 197 |
| `frontend/public/` | 46 (branding, hero poster, 29 program images, trainer image, calendar PDF, `.gitkeep` files) |
| `docs/` | 7 |
| `scripts/` | 1 (`smoke-test.mjs`) |

**Complete frontend route surface (`frontend/src/app`):**

```
frontend/src/app/layout.tsx
frontend/src/app/error.tsx
frontend/src/app/not-found.tsx
frontend/src/app/globals.css
frontend/src/app/robots.ts
frontend/src/app/sitemap.ts
frontend/src/app/(public)/layout.tsx
frontend/src/app/(public)/page.tsx
frontend/src/app/(public)/about/page.tsx
frontend/src/app/(public)/contact/page.tsx
frontend/src/app/(public)/privacy-policy/page.tsx
frontend/src/app/(public)/terms/page.tsx
frontend/src/app/(public)/programs/page.tsx
frontend/src/app/(public)/programs/[slug]/page.tsx
frontend/src/app/(public)/register/business/page.tsx
frontend/src/app/(public)/register/trainer/page.tsx
frontend/src/app/admin/layout.tsx
frontend/src/app/admin/login/page.tsx
frontend/src/app/admin/(panel)/layout.tsx
frontend/src/app/admin/(panel)/page.tsx
frontend/src/app/admin/(panel)/account/page.tsx
frontend/src/app/admin/(panel)/trainers/page.tsx
frontend/src/app/admin/(panel)/trainers/[id]/page.tsx
frontend/src/app/admin/(panel)/business/page.tsx
frontend/src/app/admin/(panel)/business/[id]/page.tsx
frontend/src/app/admin/(panel)/messages/page.tsx
frontend/src/app/admin/(panel)/messages/[id]/page.tsx
```

**Backend source modules (`backend/src`), by directory:**

| Directory | Files |
|-----------|-------|
| `admin/` | `admin.module.ts`, `admins.constants.ts`, `admins.service.ts`, `schemas/admin.schema.ts`, `dashboard/dashboard.controller.ts`, `dashboard/dashboard.service.ts` |
| `auth/` | `auth.module.ts`, `auth.controller.ts`, `auth.service.ts`, `auth-cookie.ts`, `auth.constants.ts`, `password-policy.ts`, `dto/login.dto.ts`, `dto/change-password.dto.ts`, `guards/jwt-auth.guard.ts`, `strategies/jwt.strategy.ts` |
| `business-applications/` | module, public + admin controllers, service, 3 DTOs, schema |
| `contact/` | module, public + admin controllers, service, 3 DTOs, schema |
| `trainer-applications/` | module, public + admin controllers, service, 3 DTOs, schema |
| `common/` | constants (`rate-limits`, `regex`, `registration`, `status`), decorators (`current-admin`, `normalize-email`, `strip-html`), dto (`pagination-query`), filters, guards (`origin`, `app-throttler`), interceptors (logging, response-envelope), pipes (`parse-object-id`, `validation-exception.factory`), schemas (`to-json.plugin`), utils (`build-list-query`, `escape-regex`, `mongo-error`, `pagination`) |
| `config/` | `configuration.ts`, `env.validation.ts` |
| `database/` | `database.module.ts` |
| `health/` | `health.module.ts`, `health.controller.ts` |
| `scripts/` | `migrate-cr02.ts`, `sync-indexes.ts` |
| root | `main.ts`, `app.module.ts`, `app.setup.ts` |
| `seed/` | `seed-admin.ts`, `reset-admin-password.ts`, `seed-utils.ts` |

**Complete test inventory:**

Frontend unit (42 files):
```
src/app/admin/(panel)/account/page.test.tsx
src/app/admin/login/page.test.tsx
src/components/about/AboutHero.test.tsx
src/components/about/AchievementList.test.tsx
src/components/about/ExperienceCard.test.tsx
src/components/about/PhilosophyCallout.test.tsx
src/components/admin/AdminApplicationDetail.test.tsx
src/components/admin/AdminApplicationsList.test.tsx
src/components/admin/AdminShell.test.tsx
src/components/admin/DataTable.test.tsx
src/components/admin/SearchInput.test.tsx
src/components/admin/StatCard.test.tsx
src/components/admin/StatusBadge.test.tsx
src/components/forms/BusinessRegistrationForm.test.tsx
src/components/forms/ContactForm.test.tsx
src/components/forms/HoneypotField.test.tsx
src/components/forms/PartnerRegistrationForm.test.tsx
src/components/home/CalendarDownload.test.tsx
src/components/home/HeroSection.test.tsx
src/components/home/HomePrograms.test.tsx
src/components/home/StatsBar.test.tsx
src/components/programs/CategoryFilter.test.tsx
src/components/programs/ProgramCard.test.tsx
src/components/programs/ProgramSearch.test.tsx
src/components/ui/Button.test.tsx
src/components/ui/Pagination.test.tsx
src/data/about.test.ts
src/data/programs.test.ts
src/data/site-stats.test.ts
src/hooks/useAdminSession.test.tsx
src/lib/admin-list-state.test.ts
src/lib/api/admin.test.ts
src/lib/api/client.test.ts
src/lib/api/public.test.ts
src/lib/calendar.test.ts
src/lib/hero-video.test.ts
src/lib/no-admin-links.test.ts
src/lib/placeholders.test.ts
src/lib/programs.test.ts
src/lib/seo.test.ts
src/lib/utils.test.ts
src/lib/validation/schemas.test.ts
```
Frontend Playwright: `frontend/e2e/smoke.spec.ts` (2 tests).

Backend unit (15 files):
```
src/auth/auth.service.spec.ts
src/auth/password-policy.spec.ts
src/common/decorators/sanitization.decorators.spec.ts
src/common/dto/pagination-query.dto.spec.ts
src/common/filters/all-exceptions.filter.spec.ts
src/common/guards/origin.guard.spec.ts
src/common/interceptors/logging.interceptor.spec.ts
src/common/interceptors/response-envelope.interceptor.spec.ts
src/common/pipes/parse-object-id.pipe.spec.ts
src/common/utils/build-list-query.spec.ts
src/common/utils/escape-regex.spec.ts
src/common/utils/pagination.spec.ts
src/config/env.validation.spec.ts
src/database/schemas.spec.ts
src/health/health.controller.spec.ts
```
Backend e2e (6 files + 3 support files):
```
test/app.e2e-spec.ts
test/auth.e2e-spec.ts
test/business-applications.e2e-spec.ts
test/contact-messages.e2e-spec.ts
test/dashboard.e2e-spec.ts
test/trainer-applications.e2e-spec.ts
test/support/create-test-app.ts
test/support/test-throttle.controller.ts
test/support/test-validation.controller.ts
```

**`docs/audit/` did not exist before this phase.** `Test-Path docs/audit` → `False`. This file is the first file in that directory.

---

## B. Versions and configuration

### B.1 Runtime and toolchain

| Item | Value | Source |
|------|-------|--------|
| Node.js (running) | `v26.13.0` | `node -v` |
| Node.js (pinned) | `26` | root `.nvmrc` |
| Frontend TypeScript | `5.9.3` | `frontend/package.json` |
| Backend TypeScript | `6.0.3` | `backend/package.json` |
| Frontend framework | Next.js `16.4.6` (Turbopack) | `frontend/package.json`, build banner |
| React | `19.3.0` (`react`, `react-dom`) | `frontend/package.json` |
| Backend framework | NestJS `12.4.2` (`@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`) | `backend/package.json` |
| Mongoose | `9.12.1` | `backend/package.json` |
| MongoDB driver test harness | `mongodb-memory-server` `11.3.0` | `backend/package.json` |
| Validation | Zod `4.6.7` (frontend), class-validator `0.15.1` + Joi `18.3.2` (backend) | both `package.json` |
| Auth | `@nestjs/jwt` `12.0.4`, `@nestjs/passport` `12.0.1`, `passport-jwt` `4.0.1`, `argon2` `0.45.2` | `backend/package.json` |
| Styling | Tailwind CSS `4.3.3`, `@tailwindcss/turbopack` `4.3.3` | `frontend/package.json` |
| Testing | Vitest `5.1.0`, Testing Library `16.3.3`, Playwright `^1.55.1` | both `package.json` |
| Lint | ESLint `9.39.5` + `eslint-config-next` `16.4.6` (frontend); oxlint `1.93.0` (backend) | both `package.json` |
| HTTP client (frontend) | SWR `2.5.1` | `frontend/package.json` |

### B.2 `frontend/next.config.ts`

File: `frontend/next.config.ts`

| Setting | Value | Effect |
|---------|-------|--------|
| `cacheComponents` | `true` | Next.js Cache Components enabled (build banner: “Cache Components enabled”) |
| `partialPrefetching` | `true` | Build banner: “Partial Prefetching enabled” |
| `poweredByHeader` | `false` | Removes `X-Powered-By` |
| `turbopack.rules['*.css']` | `@tailwindcss/turbopack`, `as: '*.css'` | Turbopack Tailwind pipeline |
| `rewrites()` | `/api/v1/:path*` → `${BACKEND_INTERNAL_URL}/api/v1/:path*` | Same-origin API; default backend `http://localhost:4000` |
| `headers()` global | `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(), microphone=(), geolocation=()` | Security headers on every route |
| `headers()` for `/admin/:path*` | `X-Robots-Tag: noindex, nofollow` | Admin de-indexing (would **not** cover an `/institute` portal) |
| `images.formats` | `['image/avif', 'image/webp']` | Image optimisation |

`frontend/src/middleware.ts` exports `ADMIN_COOKIE_NAME = 'rd_admin_token'` and a `middleware()` that redirects `/admin/*` (except `/admin/login`) to `/admin/login` when the cookie is absent. Its `config.matcher` is `['/admin/:path*']`. The build warns:

```
⚠ The "middleware" file convention is deprecated. Please use "proxy" instead.
```

`next build` still reports `ƒ Proxy (Middleware)`.

### B.3 Environment variables

**Frontend** — `.env`, `.env.example`, `.env.production.example` exist on disk:

| Variable | Purpose |
|----------|---------|
| `NEXT_PUBLIC_SITE_URL` | Canonical site URL for metadata, canonical links, sitemap |
| `BACKEND_INTERNAL_URL` | Server-side backend origin for the `/api/v1/*` rewrite |
| `NEXT_PUBLIC_SHOW_PLACEHOLDERS` | Review mode: sample cities, “PDF pending”, placeholder badge |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Optional Cloudflare Turnstile site key |

**Backend** — `.env`, `.env.example`, `.env.local`, `.env.production.example` exist on disk:

| Variable | Purpose |
|----------|---------|
| `NODE_ENV`, `PORT` | Runtime |
| `MONGODB_URI`, `MONGODB_DB_NAME` | Database (Joi requires `mongodb://` or `mongodb+srv://`; default db `redefine_dev`) |
| `JWT_SECRET` | HS256 secret; Joi requires **min 32 chars** outside `test` |
| `JWT_EXPIRES_IN` | Default `8h` |
| `COOKIE_SECURE`, `COOKIE_NAME` | Cookie flags; default name `rd_admin_token` |
| `FRONTEND_ORIGINS`, `TRUST_PROXY_HOPS` | CORS allow-list and proxy trust |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME`, `SEED_ADMIN_PASSWORD` | One-time admin seeding |
| `ADMIN_RESET_EMAIL`, `ADMIN_RESET_PASSWORD` (commented) | One-off password reset fallback |
| `TURNSTILE_ENABLED`, `TURNSTILE_SECRET` | Optional Turnstile |

**Important finding:** **no `.env*` file is tracked by Git.** Commit `86008f7 exclude environment files from git tracking` added ignore rules; `git check-ignore -v` confirms:

```
.gitignore:18:.env.*                  "backend\.env.example"
frontend/.gitignore:34:.env*          "frontend\.env.example"
.gitignore:18:.env.*                  "backend\.env.production.example"
frontend/.gitignore:34:.env*          "frontend\.env.production.example"
.gitignore:18:.env.*                  "backend\.env.local"
```

`git ls-files | Select-String '\.env'` returns nothing. The example/production templates therefore exist only on this machine; a fresh clone has no environment template. This is a deployment/reproducibility risk (see Top 10 risks).

---

## C. Baseline health

All commands were run at `2cd8438` before any file was created.

| # | Command | Working directory | Exit | Result |
|---|---------|-------------------|------|--------|
| C.1 | `npm run lint` | `frontend` | `0` | ESLint clean |
| C.2 | `npm run typecheck` (first run) | `frontend` | `2` | **Failed on stale `.next` artifacts** (exact text below) |
| C.3 | `npm run build` | `frontend` | `0` | Build succeeded; 45 static pages generated; route table below |
| C.4 | `npm run typecheck` (after build) | `frontend` | `0` | Clean |
| C.5 | `npm run test` | `frontend` | `0` | **42 test files / 213 tests passed** |
| C.6 | `npm run check:content` | `frontend` | `0` | Warnings only (list below) |
| C.7 | `npm run test:e2e` | `frontend` | `1` | **2 tests failed: Playwright browsers not installed** |
| C.8 | `npm run lint` | `backend` | `0` | oxlint clean |
| C.9 | `npm run build` | `backend` | `0` | `nest build` clean |
| C.10 | `npm run test` | `backend` | `1` | **60 passed, 18 skipped, 1 suite failed** (MongoMemoryServer) |
| C.11 | `npm run test:e2e` | `backend` | `1` | **6 suites failed, 101 tests skipped** (same MongoMemoryServer cause) |

### C.1 Initial frontend typecheck failure (exact text)

```
> frontend@0.1.0 typecheck
> tsc --noEmit

.next/types/validator.ts(166,39): error TS2307: Cannot find module '../../src/app/(public)/register/institute/page.js' or its corresponding type declarations.
.next/types/validator.ts(174,69): error TS2344: Type '__InvalidParamMatchingKeys' does not satisfy the constraint 'never'.
  Type 'string' is not assignable to type 'never'.
TYPECHECK_EXIT=2
```

This is **stale build output**, not a source error: the file it references exists only in the abandoned agent checkpoint (section A.5). After `next build` regenerated `.next`, `npm run typecheck` exited `0`. A fresh clone (no `.next`) would not hit this. CI must run `next build` (or delete `.next`) before `tsc --noEmit` to avoid this class of false failure.

### C.2 Backend test failure (exact text)

`npm run test`:

```
Starting the MongoMemoryServer Instance failed, enable debug log for more information. Error:
 UnexpectedCloseError: Instance closed unexpectedly with code "3221225781" and signal "null"
Exit Code is large, commonly meaning that vc_redist is not installed, the latest vc_redist can be found at
https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist?view=msvc-170
    at MongoInstance.closeHandler
(C:\Users\arsal\Desktop\re-define\backend\node_modules\mongodb-memory-server-core\lib\util\MongoInstance.js:335:58)
...
 ❯ src/database/schemas.spec.ts (18 tests | 18 skipped)
 Test Files  1 failed | 14 passed (15)
      Tests  60 passed | 18 skipped (78)
```

`npm run test:e2e`:

```
Starting the MongoMemoryServer Instance failed ... UnexpectedCloseError: Instance closed unexpectedly with code "3221225781" ...
 ❯ test/app.e2e-spec.ts            (5 tests | 5 skipped)
 ❯ test/contact-messages.e2e-spec.ts (26 tests | 26 skipped)
 ❯ test/dashboard.e2e-spec.ts      (3 tests | 3 skipped)
 ❯ test/trainer-applications.e2e-spec.ts (38 tests | 38 skipped)
 ❯ test/business-applications.e2e-spec.ts (12 tests | 12 skipped)
 ❯ test/auth.e2e-spec.ts           (17 tests | 17 skipped)
 Test Files  6 failed (6)
      Tests  101 skipped (101)
```

**Interpretation:** every failure is environmental (the bundled MongoDB binary cannot start because the Microsoft Visual C++ Redistributable is missing on this Windows machine). **No backend unit test assertion failed.** The 18 skipped schema tests and all 101 e2e tests are unverified at baseline; CR-03 must not claim backend verification until this is fixed.

### C.3 Frontend build route table (verbatim)

```
Route (app)                         Revalidate  Expire
┌ ○ /                                      15m      1y
├ ○ /_not-found
├ ○ /about                                 15m      1y
├ ○ /admin
├ ○ /admin/account
├ ○ /admin/business
├   /admin/business/[id]
│ └ ◐ /admin/business/[id]
├ ○ /admin/login
├ ○ /admin/messages
├   /admin/messages/[id]
│ └ ◐ /admin/messages/[id]
├ ○ /admin/trainers
├   /admin/trainers/[id]
│ └ ◐ /admin/trainers/[id]
├ ○ /contact                               15m      1y
├ ○ /privacy-policy                        15m      1y
├ ○ /programs                              15m      1y
├   /programs/[slug]                       15m      1y
│ ├ ◐ /programs/[slug]                     15m      1y
│ ├ ○ /programs/ai-digital-fluency         15m      1y
│ ├ ○ /programs/hse                        15m      1y
│ └ ◐ [+21 more paths]
├ ○ /register/business                     15m      1y
├ ƒ /register/trainer                      15m      1y
├ ○ /robots.txt
├ ƒ /sitemap.xml
└ ○ /terms                                 15m      1y

ƒ Proxy (Middleware)
```

Observations:
- **No `/admin/institutes` route** and **no `/register/institute` route**.
- `/register/trainer` is dynamic (`ƒ`) because the page reads `?type=individual|institute`.
- `/programs/[slug]` is prerendered from `generateStaticParams` (`[+21 more paths]` = 23 total program pages).
- **No Next.js admin `[id]` build error exists at HEAD.** The historical commit `fdab223 phase-14: fix admin detail build` addressed that class of issue; the current `[id]` routes build and prerender successfully (`◐` partial prerender).
- Build warning: the `middleware` file convention is deprecated in favour of `proxy`.
- Build warning: `[CR-01] Hero video missing: public/videos/hero.mp4. Add the approved desktop video, or the hero will show the poster image only.`

### C.4 Frontend content check (`npm run check:content`)

Exit `0`. Warnings (abridged; the full list is 20+ lines):

- `Placeholder domain value` in `.env.production.example`, `scripts/check-content.mjs`, several test files, `src/config/site.ts`.
- `TODO(CONTENT)` in `scripts/check-content.mjs`, `scripts/generate-hero-poster.mjs`, `src/config/site.ts`, `src/data/about.ts`, `src/data/calendar.ts`, `src/data/program-locations.placeholder.ts`, `src/data/site-stats.ts`.
- `Missing client asset: Hero video (desktop) (public/videos/hero.mp4)`.
- `Owner-supplied homepage statistics ... (56+ Programs / 9+ Experts / 5+ Cities): confirm with the client before launch`.
- `Sample program locations present: src/data/program-locations.placeholder.ts (review mode only)`.

**Not warned about:** the 2026 OEP calendar PDF — it exists at `frontend/public/files/re-define-2026-oep-calendar.pdf` (176,495 bytes).

### C.5 Frontend Playwright e2e failure (exact text)

```
Error: browserType.launch: Executable doesn't exist at
C:\Users\arsal\AppData\Local\ms-playwright\chromium_headless_shell-1193\chrome-win\headless_shell.exe
...
  2 failed
```

Both tests in `frontend/e2e/smoke.spec.ts` failed before executing because the Chromium binary is not installed (`npx playwright install` has not been run). Environmental, not an application failure. Note that the Playwright `webServer` did start `npm run dev` and printed the hero-video warning.

---

## D. Backend

### D.1 Module graph

File: `backend/src/app.module.ts`

Imported modules: `ConfigModule.forRoot({ isGlobal: true, cache: true, envFilePath: '.env', load: [configuration], validate: validateEnv })`, `DatabaseModule`, `ThrottlerModule.forRoot([...])`, `HealthModule`, `AdminModule`, `AuthModule`, `TrainerApplicationsModule`, `BusinessApplicationsModule`, `ContactModule`.

Global providers (applied to every route):
- `APP_GUARD` → `OriginGuard`
- `APP_GUARD` → `AppThrottlerGuard`

Global HTTP configuration (`backend/src/app.setup.ts`):
- `app.setGlobalPrefix('api/v1')`
- `helmet()`
- `cookieParser()`
- JSON body limit `100kb`
- CORS with `origin: FRONTEND_ORIGINS`, `credentials: true`
- `trust proxy` = `TRUST_PROXY_HOPS`
- `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, stopAtFirstError: false, exceptionFactory: validationExceptionFactory })`
- `AllExceptionsFilter`
- `LoggingInterceptor` + `ResponseEnvelopeInterceptor`

Throttler buckets (`backend/src/common/constants/rate-limits.ts`):

| Bucket | TTL | Limit |
|--------|-----|-------|
| `default` | 15 min | 100 |
| `form` | 60 min | 5 |
| `login` | 15 min | 5 |
| `admin` | 60 s | 120 |

### D.2 Complete route table

All paths are under the global prefix `/api/v1`.

| Method | Path | Controller | Auth guard | Route throttle |
|--------|------|------------|------------|----------------|
| `GET` | `/health` | `HealthController` | none | `default` (global) |
| `POST` | `/trainer-applications` | `TrainerApplicationsController` | none | `form` |
| `POST` | `/business-applications` | `BusinessApplicationsController` | none | `form` |
| `POST` | `/contact-messages` | `ContactController` | none | `form` |
| `POST` | `/auth/login` | `AuthController` | none | `login` |
| `POST` | `/auth/logout` | `AuthController` | none | `default` (global) |
| `GET` | `/auth/me` | `AuthController` | `JwtAuthGuard` | `default` (global) |
| `POST` | `/auth/change-password` | `AuthController` | `JwtAuthGuard` | `admin` |
| `GET` | `/admin/dashboard/stats` | `DashboardController` | `JwtAuthGuard` (controller) | `admin` |
| `GET` | `/admin/trainer-applications` | `AdminTrainerApplicationsController` | `JwtAuthGuard` (controller) | `admin` |
| `GET` | `/admin/trainer-applications/:id` | `AdminTrainerApplicationsController` | `JwtAuthGuard` | `admin` |
| `PATCH` | `/admin/trainer-applications/:id` | `AdminTrainerApplicationsController` | `JwtAuthGuard` | `admin` |
| `GET` | `/admin/business-applications` | `AdminBusinessApplicationsController` | `JwtAuthGuard` (controller) | `admin` |
| `GET` | `/admin/business-applications/:id` | `AdminBusinessApplicationsController` | `JwtAuthGuard` | `admin` |
| `PATCH` | `/admin/business-applications/:id` | `AdminBusinessApplicationsController` | `JwtAuthGuard` | `admin` |
| `GET` | `/admin/contact-messages` | `AdminContactController` | `JwtAuthGuard` (controller) | `admin` |
| `GET` | `/admin/contact-messages/:id` | `AdminContactController` | `JwtAuthGuard` | `admin` |
| `PATCH` | `/admin/contact-messages/:id` | `AdminContactController` | `JwtAuthGuard` | `admin` |

**Not found:** any `/programs`, `/institutes`, `/institute-auth`, `/register`, or role-management route. There is no delete endpoint anywhere (consistent with the blueprint and `docs/DECISIONS.md` retention note).

### D.3 Mongoose schemas

All schemas use `timestamps: true`, `toJSONPlugin` (`_id`→`id`, strips `_id`, `__v`, `passwordHash`, `companyNameKey`), and `sanitizeFilter: true` at connection level.

#### `admins` — `backend/src/admin/schemas/admin.schema.ts`

| Field | Type / rules |
|-------|--------------|
| `email` | string, required, trimmed, lowercase, max 254, `EMAIL_REGEX` |
| `name` | string, required, 2–100 |
| `passwordHash` | string, required, `select: false` |
| `isActive` | boolean, required, default `true` |
| `tokenVersion` | number, required, default `0` |
| `failedLoginAttempts` | number, required, default `0` |
| `lockUntil` | date, optional |
| `lastLoginAt` | date, optional |
| timestamps | `createdAt`, `updatedAt` |

Indexes: `email` unique (declared in the schema; see file lines 43–51).
**No `role` field.** **No institute identity.**

#### `trainer_applications` — `backend/src/trainer-applications/schemas/trainer-application.schema.ts`

Collection: `trainer_applications`. This is the CR-02 discriminator collection.

| Field | Type / rules |
|-------|--------------|
| `registrationType` | enum `['individual','institute']`, required, default `individual` |
| `fullName` | string, 2–100, required only when **not** institute |
| `email` | string, required, trimmed, lowercase, max 254, `EMAIL_REGEX` |
| `phone` | string, required, `PHONE_REGEX` |
| `city` | string, 2–100, required for new documents (`isNew`) |
| `professionalTitle` | string, max 100 |
| `expertise` | string, 2–200 (Primary Specialization) |
| `yearsOfExperience` | integer 0–60 |
| `keySkills` | `[String]`, default `[]`, max 20 items × 50 chars |
| `qualifications` | legacy string, 2–1000 (rejected from new submissions) |
| `introduction` | string, required, 30–1500 (bio / company overview) |
| `organizationName` | string, max 150, required when institute |
| `industryFocus` | string, max 100 |
| `organizationSize` | enum `['1-10','11-50','51-200','201-500','500+']` |
| `registrationNumber` | string, max 50 (SECP/NTN) |
| `passwordHash` | string, `select: false`, institute only |
| `profileUrl` | legacy string, max 300, `HTTP_URL_REGEX` (rejected from new submissions) |
| `consentAccepted` | boolean, required, must be `true` |
| `status` | enum `['pending','contacted','approved','rejected']`, default `pending` |
| `adminNotes` | string, max 2000 |
| `statusUpdatedAt` | date |
| `statusUpdatedBy` | ObjectId ref `Admin` |
| timestamps | `createdAt`, `updatedAt` |

Indexes:
- `{ email: 1, registrationType: 1 }` **unique**
- `{ registrationType: 1, status: 1, createdAt: -1 }`
- `{ status: 1, createdAt: -1 }`
- `{ createdAt: -1 }`

**No account/activation/login fields.** **No program references.**

#### `business_applications` — `backend/src/business-applications/schemas/business-application.schema.ts`

Collection: `business_applications`.

| Field | Type / rules |
|-------|--------------|
| `companyName` | string, required, 2–150 |
| `companyNameKey` | string, required, lowercase, `select: false`, server-set in `pre('validate')` |
| `contactPersonName` | string, required, 2–100 |
| `businessEmail` | string, required, lowercase, max 254, `EMAIL_REGEX` |
| `phone` | string, required, `PHONE_REGEX` |
| `industry` | string, required, 2–100 |
| `requirements` | string, required, 20–2000 |
| `message` | string, max 2000 |
| `consentAccepted` | boolean, required, must be `true` |
| `status` | enum `['pending','contacted','approved','rejected']`, default `pending` |
| `adminNotes` | string, max 2000 |
| `statusUpdatedAt` | date |
| `statusUpdatedBy` | ObjectId ref `Admin` |

Indexes: `{ businessEmail: 1, companyNameKey: 1 }` **unique**, `{ status: 1, createdAt: -1 }`, `{ createdAt: -1 }`.

#### `contact_messages` — `backend/src/contact/schemas/contact-message.schema.ts`

Collection: `contact_messages`.

| Field | Type / rules |
|-------|--------------|
| `name` | string, required, 2–100 |
| `email` | string, required, lowercase, max 254, `EMAIL_REGEX` |
| `phone` | string, optional, `PHONE_REGEX` |
| `subject` | string, required, 3–150 |
| `message` | string, required, 10–3000 |
| `consentAccepted` | boolean, required, must be `true` |
| `status` | enum `['new','handled']`, default `new` |
| `handledAt` | date |
| `handledBy` | ObjectId ref `Admin` |

Indexes: `{ status: 1, createdAt: -1 }`, `{ createdAt: -1 }`.

**Collection count: exactly four.** **Not found:** `programs`, `institutes`, `institute_users`, `sessions`, `audit_logs`, `settings`.

### D.4 Authentication implementation

| Concern | Implementation | File |
|---------|----------------|------|
| Cookie | `rd_admin_token` (env `COOKIE_NAME`), `httpOnly: true`, `sameSite: 'lax'`, `path: '/'`, `maxAge` 8 h, `secure` from `COOKIE_SECURE` | `backend/src/auth/auth-cookie.ts`, `auth.constants.ts` |
| JWT | HS256, `sub` = admin id, `tv` = `tokenVersion`, lifetime `JWT_EXPIRES_IN` (default 8 h) | `backend/src/auth/auth.service.ts`, `auth.constants.ts` |
| Secret | `JWT_SECRET`, Joi min 32 chars outside `test` | `backend/src/config/env.validation.ts` |
| Extraction | Custom `jwtFromRequest` reads the cookie only (never `Authorization`) | `backend/src/auth/strategies/jwt.strategy.ts` |
| Validation | `JwtStrategy` loads the admin, rejects missing/inactive admin and `payload.tv !== admin.tokenVersion` | `backend/src/auth/strategies/jwt.strategy.ts` |
| Guard | `JwtAuthGuard extends AuthGuard('jwt')`; used per-controller or per-route | `backend/src/auth/guards/jwt-auth.guard.ts` |
| Lockout | 5 failed attempts → 15-minute `lockUntil`; `MAX_FAILED_LOGIN_ATTEMPTS = 5`, `LOCKOUT_DURATION_MS = 15 min` | `backend/src/admin/admins.constants.ts`, `auth.service.ts` |
| Timing | Verifies against `DUMMY_PASSWORD_HASH` when the e-mail is unknown | `backend/src/auth/auth.constants.ts`, `auth.service.ts` |
| Password hashing | argon2id, memory 64 MiB, time 3, parallelism 4; policy 12–128 chars and ≥3 of 4 character classes | `backend/src/auth/password-policy.ts` |
| `tokenVersion` | Incremented on password change/reset; checked on every authenticated request | `auth.service.ts`, `seed/reset-admin-password.ts` |
| Logout | Clears the cookie only; it does **not** increment `tokenVersion` | `backend/src/auth/auth.controller.ts` lines 44–49 |
| Registration | **Not found** — no `/auth/register` or `/admin/register`; e2e asserts 404 | `backend/test/auth.e2e-spec.ts` lines 399–411 |
| Roles | **Not found** — no `role`, `isAdmin`, or permission checks anywhere in `backend/src` | grep |

**Consequence:** a stolen admin token remains valid until its 8-hour expiry even after logout (only password change revokes it). This is existing behaviour, not introduced by CR-03, but it matters when institute sessions are added.

### D.5 Scripts and seeds

| Script | Command | Behaviour |
|--------|---------|-----------|
| `sync-indexes` | `npm run db:sync-indexes` | Builds, connects with `MONGODB_URI`/`MONGODB_DB_NAME`, creates/updates indexes for the four schemas |
| `migrate-cr02` | `npm run db:migrate-cr02` | Idempotent: sets missing `registrationType` to `individual`, drops old unique `{email}` index, creates `{email, registrationType}` unique index; warns to take an Atlas backup |
| `seed:admin` | `npm run seed:admin` | Requires `SEED_ADMIN_EMAIL/NAME/PASSWORD`; validates password strength; upserts one admin with argon2id hash |
| `admin:reset-password` | `npm run admin:reset-password` | Requires `ADMIN_RESET_*` (fallback `SEED_ADMIN_*`); sets new hash and increments `tokenVersion` |

**Not found:** institute seeding, program seeding, or any CR-03 migration.

---

## E. Registration state

### E.1 Current registration types and routes

| Registration path | Public route | API endpoint | Storage |
|-------------------|--------------|--------------|---------|
| Individual trainer | `/register/trainer` (default `?type=individual`) | `POST /api/v1/trainer-applications` with `registrationType: 'individual'` | `trainer_applications` |
| Training institute | `/register/trainer?type=institute` (same page) | `POST /api/v1/trainer-applications` with `registrationType: 'institute'` | `trainer_applications` |
| Business | `/register/business` | `POST /api/v1/business-applications` | `business_applications` |

- **There is no `/register/institute` page.** The directory exists but is empty; the abandoned checkpoint only added a redirect page that was never committed to a branch.
- **There is no third `registrationType`.** `REGISTRATION_TYPES = ['individual','institute']` in `backend/src/common/constants/registration.ts` and `frontend/src/lib/validation/schemas.ts` line 75. “Business” is a separate form, endpoint and collection.
- Navigation (`frontend/src/data/navigation.ts` lines 15–18) offers exactly two registration links: “Register as Trainer / Institute” → `/register/trainer`, “Register as Business” → `/register/business`.
- `frontend/src/app/sitemap.ts` lists `/register/trainer` and `/register/business`.

### E.2 Frontend validation and payload

File: `frontend/src/lib/validation/schemas.ts`

- `partnerRegistrationSchema` is a **discriminated union** on `registrationType` (lines 183–192).
- `individualRegistrationSchema` (lines 139–152): `registrationType`, shared fields, `fullName`, `professionalTitle?`, `expertise?`, `yearsOfExperience?`, `keySkills?` (comma-separated string in the form).
- `instituteRegistrationSchema` (lines 154–181): `registrationType`, shared fields, `organizationName`, `industryFocus?`, `organizationSize?`, `registrationNumber?`, `password` (min 8, max 128), `confirmPassword` with a match refinement.
- `buildPartnerRegistrationPayload` (lines ~257–300) trims values, converts `keySkills` to `string[]`, and **strips** `confirmPassword`, the honeypot `website`, and the other type's fields.
- Shared fields: `email`, `phone`, `city`, `introduction` (min 30), `consentAccepted`, honeypot `website`.

**Password-policy mismatch (finding):** institute registration requires only **8 characters** with no character-class rule (`schemas.ts` lines 172–176; backend DTO `@Length(8, 128)` at `create-trainer-application.dto.ts` lines 170–173). The admin policy is **12–128 characters and at least 3 of 4 classes** (`backend/src/auth/password-policy.ts`). `confirmPassword` is frontend-only; the API never receives it. If institute login is enabled in CR-03, existing institute hashes may be weaker than the admin policy and must be handled (e.g., re-hash on next login or force reset).

### E.3 Backend DTO and storage

File: `backend/src/trainer-applications/dto/create-trainer-application.dto.ts`

- `registrationType` optional, `@IsIn(REGISTRATION_TYPES)` (defaults to individual).
- Shared: `email`, `phone`, `city`, `introduction` (30–1500), `consentAccepted` (`@Equals(true)`), `website` honeypot.
- Individual-only (`@ValidateIf(isIndividual)`): `fullName` (required), `professionalTitle`, `expertise`, `yearsOfExperience`, `keySkills`.
- Institute-only (`@ValidateIf(isInstitute)`): `organizationName` (required), `industryFocus`, `organizationSize`, `registrationNumber`, `password` (required, 8–128).
- `qualifications`, `profileUrl` and any `passwordHash` field are intentionally absent, so `forbidNonWhitelisted` rejects them.

Service (`backend/src/trainer-applications/trainer-applications.service.ts`):
- Honeypot filled → returns `201` with the success message and saves nothing (lines 80–82).
- `assertTypeSpecificFields` rejects fields belonging to the other type with `422`.
- Institute → `passwordHash = await hashPassword(dto.password!)`; individual → `undefined` (lines 89–93).
- Duplicate key → `409` with the friendly trainer message (lines 131–136).
- Admin list search fields: `fullName`, `organizationName`, `email`, `expertise`, `phone`, `city` (lines 146–153).
- Legacy documents with no `registrationType` are queried as `{ registrationType: { $in: [null, 'individual'] } }`-style logic (lines 155–160).

### E.4 Admin labels

- Sidebar: “Trainer & Institute Applications” → `/admin/trainers` (`frontend/src/components/admin/Sidebar.tsx` line 24).
- Sidebar: “Business Applications” → `/admin/business` (line 25).
- Trainer list columns: type badge, name, e-mail, city, organization size, status, submitted (`AdminApplicationsList.tsx` lines 97–122).
- Type filter options: Individual / Institute (`AdminApplicationsList.tsx` line 53).
- Detail: institute branch shows “Company / Institute name”, “Industry focus”, “Organization size”; individual branch shows “Full name”, “Professional title”, “Primary specialization”, “Years of experience” (`AdminApplicationDetail.tsx` lines 293–366).
- Dashboard stat cards use `trainerApplications`, `businessApplications`, `contactMessages` (`frontend/src/app/admin/(panel)/page.tsx`; backend `dashboard.service.ts` lines 51–85).

### E.5 Password fields / `passwordHash`

| Location | Field | Handling |
|----------|-------|----------|
| `admins` | `passwordHash` | argon2id; `select: false`; never returned |
| `trainer_applications` (institute) | `password` (API) → `passwordHash` (DB) | argon2id; `select: false`; dormant |
| `trainer_applications` (individual) | none | Password fields rejected |
| Frontend institute form | `password`, `confirmPassword` | Both validated; `confirmPassword` stripped before submit |
| Admin reset/seed | `passwordHash` | argon2id; reset increments `tokenVersion` |

**Not found:** any read, verify, compare or return of the institute `passwordHash`. The `toJSON` plugin strips it defensively.

### E.6 Duplicate/overlapping form components

- `frontend/src/components/forms/PartnerRegistrationForm.tsx` — shared trainer/institute form (468 lines).
- `frontend/src/components/forms/BusinessRegistrationForm.tsx` — separate business form (248 lines).
- `frontend/src/components/forms/RegistrationTypeSelector.tsx` — two-option segmented control (`individual` / `institute`).
- **Not found:** `InstituteRegistrationForm`, `TrainerRegistrationForm`, or a second institute form. There is no duplicated institute UI.

---

## F. Admin UI

### F.1 Routes

| Route | File | Notes |
|-------|------|-------|
| `/admin/login` | `frontend/src/app/admin/login/page.tsx` | Public admin login; redirects to `/admin` if already authenticated |
| `/admin` | `frontend/src/app/admin/(panel)/page.tsx` | Dashboard: stat cards + recent lists |
| `/admin/trainers` | `.../trainers/page.tsx` | Trainer & institute applications list |
| `/admin/trainers/[id]` | `.../trainers/[id]/page.tsx` | Detail + status + notes |
| `/admin/business` | `.../business/page.tsx` | Business applications list |
| `/admin/business/[id]` | `.../business/[id]/page.tsx` | Detail + status + notes |
| `/admin/messages` | `.../messages/page.tsx` | Contact messages list |
| `/admin/messages/[id]` | `.../messages/[id]/page.tsx` | Detail + status |
| `/admin/account` | `.../account/page.tsx` | Admin profile + change password |

Layouts: `frontend/src/app/admin/layout.tsx` (metadata, `robots: noindex/nofollow`), `frontend/src/app/admin/(panel)/layout.tsx` (wraps `AdminShell`).

### F.2 Sidebar labels

`frontend/src/components/admin/Sidebar.tsx` lines 22–28:

```
Dashboard                        /admin
Trainer & Institute Applications /admin/trainers
Business Applications            /admin/business
Contact Messages                 /admin/messages
Account                          /admin/account
```

### F.3 Trainer/institute screens

- **List** (`AdminApplicationsList.tsx`, resource `trainers`): search input, status filter (pending/contacted/approved/rejected), registration-type filter, date range, page size (10/25/50), pagination, type badge, organization-size column. Search is URL-state-driven via `frontend/src/lib/admin-list-state.ts`.
- **Search**: server-side; backend `buildListQuery` over `fullName`, `organizationName`, `email`, `expertise`, `phone`, `city`; regex is escaped (`escape-regex.ts`).
- **Filter**: status + `registrationType`; legacy documents treated as individual.
- **Detail**: `AdminApplicationDetail.tsx`; shows type badge, all fields, consent, status audit (`statusUpdatedAt`, `statusUpdatedBy`), and an application-status editor.
- **Status**: `StatusSelect` + PATCH `{ status }`; statuses `pending`, `contacted`, `approved`, `rejected`.
- **Notes**: `NotesForm` + PATCH `{ adminNotes }` (max 2000).
- **Business screens**: analogous list/detail with company, contact person, business e-mail, industry, requirements, message.
- **Messages**: list/detail with `new`/`handled` status only; no notes.

**Not found:** institute accounts, institute approval/activation buttons, program management, role management, audit log, bulk actions, delete actions, export.

### F.4 Admin session

`frontend/src/hooks/useAdminSession.ts` calls `GET /auth/me` with SWR. `middleware.ts` performs a cookie-presence redirect only; real authorization is the backend `JwtAuthGuard`. The JWT is never read or stored by the browser.

---

## G. Programs

### G.1 Files that import the static catalogue

`grep` for `@/data/programs` / `@/lib/programs` found **18 matches**:

| File | Import |
|------|--------|
| `frontend/src/app/sitemap.ts` | `programs` |
| `frontend/src/app/(public)/page.tsx` | `getProgramList`, `getProgramLocations` |
| `frontend/src/app/(public)/programs/page.tsx` | `ProgramsExplorer` (which imports `programs`) |
| `frontend/src/app/(public)/programs/[slug]/page.tsx` | `programs`, `getCategory`, `getProgramBySlug`, `getRelatedPrograms` |
| `frontend/src/components/forms/ContactForm.tsx` | `getProgramEnquirySubject` |
| `frontend/src/components/programs/ProgramsExplorer.tsx` | `audienceGroups`, `isProgramCategorySlug`, `programs`, `filterPrograms` |
| `frontend/src/components/programs/ProgramDetail.tsx` | `getCategory` |
| `frontend/src/components/programs/ProgramGrid.tsx` / `ProgramCard.tsx` / `RelatedPrograms.tsx` / `ProgramSearch.tsx` / `CategoryFilter.tsx` | `Program` type / catalogue |
| `frontend/src/components/home/HomePrograms.tsx` | `programCategories`, `filterProgramList` |
| `frontend/src/lib/programs.ts` | `programCategories`, `programs` |
| `frontend/src/lib/programs.test.ts` | `programs` |
| `frontend/src/lib/placeholders.test.ts` | `programs`, `getProgramList`, `getProgramLocations`, `withProgramLocations` |
| `frontend/src/data/programs.test.ts` | `programs` |

### G.2 `Program` type

File: `frontend/src/types/program.ts`

```ts
export interface Program {
  id: string;
  title: string;
  slug: string;
  category: ProgramCategorySlug;   // 6 categories
  shortDescription: string;
  description: string;
  image: string;
  highlights?: string[];
  targetAudience?: string;
  locations?: string[];            // optional, sample-only in review mode
}
```

**Not found:** `date`, `startDate`, `price`, `fee`, `duration`, `deliveryMode`, `status`, `approval`, `instituteId`, `createdBy`. Programs have **no date or price fields**.

`ProgramCategory` adds `slug`, `name`, `tagline`, `audienceGroup`, `icon`, `image`.

### G.3 Catalogue size and content

- `frontend/src/data/programs.ts`: **6 categories**, **23 programs**, all static TypeScript.
- Program images: 23 individual `.webp` files + 6 category images under `frontend/public/images/programs/`.
- `programLocationPlaceholders` (`frontend/src/data/program-locations.placeholder.ts`) adds sample cities only when `NEXT_PUBLIC_SHOW_PLACEHOLDERS === 'true'`.

### G.4 Routes and rendering

- `/programs` (`frontend/src/app/(public)/programs/page.tsx`): static page, `Suspense` fallback, renders `ProgramsExplorer`. Client-side filters: `category`, `q`, `audience` (URL search params). **No location filter on this page.**
- `/programs/[slug]` (`.../[slug]/page.tsx`): `export const ensureStatic = 'navigation'` and `generateStaticParams()` returning every program slug. Renders `ProgramDetail` (image, title, description, highlights, target audience, category badge, “Enquire about this program” → `/contact?program=<slug>`) and `RelatedPrograms`.
- Homepage section: `HomePrograms` with filters **name**, **category**, **location**; 175 ms debounce on name; “Showing N of M programs”; location select disabled when no locations exist.
- `frontend/src/lib/programs.ts` filters: `category`, `q`, `audience`, `name`, `location`; `getProgramBySlug`, `getCategory`, `getRelatedPrograms`, `getProgramLocations`, `getProgramList`, `withProgramLocations`.

### G.5 Sitemap and SEO

`frontend/src/app/sitemap.ts` includes `/`, `/about`, `/programs`, `/contact`, `/register/trainer`, `/register/business`, `/privacy-policy`, `/terms`, plus every `programs.map(p => '/programs/' + p.slug)`. It is dynamic (`ƒ /sitemap.xml` in the build).

### G.6 Tests asserting static data

- `frontend/src/data/programs.test.ts:22` — “contains exactly six categories”.
- `frontend/src/data/programs.test.ts:29` — “contains exactly 23 programs with the Appendix A per-category counts”.
- `frontend/src/data/programs.test.ts:37` — unique ids/slugs.
- `frontend/src/data/programs.test.ts:42` — every program assigned to a published category.
- `frontend/src/data/programs.test.ts:47` — short descriptions ≤140 chars.
- `frontend/src/data/programs.test.ts:52` — local image file exists for every program/category.
- `frontend/src/lib/programs.test.ts` — filtering/lookup over the static array (category counts, audience counts, text search, AND semantics, related programs).
- `frontend/src/lib/placeholders.test.ts:27` — sample locations gated behind the flag.
- `frontend/src/components/home/HomePrograms.test.tsx:49` — renders every static program and announces the count.
- `frontend/src/components/programs/ProgramCard.test.tsx:36` — location chips render only when present.

**Not found:** any test for a programs API, program approval, or institute-owned programs.

---

## H. Homepage

Order is fixed in `frontend/src/app/(public)/page.tsx`:

```
HeroSection → StatsBar → CalendarDownload → HomePrograms
```

Shared `Navbar` and `Footer` come from `frontend/src/app/(public)/layout.tsx`.

| Section | State | Evidence |
|---------|-------|----------|
| **Hero video** | **Not working as video — degrades to poster.** `frontend/public/videos/` does not exist; `hero.mp4` and `hero-mobile.mp4` are absent. `hero-poster.webp` exists. `getHeroVideoAvailability()` returns `desktop: false`; `HeroSection` renders the poster only. Build prints the CR-01 warning. | `frontend/src/lib/public-assets.ts`, `frontend/src/components/home/HeroSection.tsx`, build output |
| **Stats cards** | **Working.** Three client-confirmed stats: 56+ Programs (“Verified & Approved”), 9+ Experts (“Certified Trainers”), 5+ Cities (“Across Pakistan”). `getVisibleStats()` hides only `status === 'placeholder'`; all three are `client-confirmed`, so all render. Values still carry `TODO(CONTENT)` confirmation. | `frontend/src/data/site-stats.ts`, `frontend/src/components/home/StatsBar.tsx` |
| **Calendar section** | **Working.** `frontend/public/files/re-define-2026-oep-calendar.pdf` exists (176,495 bytes), so `resolveCalendarState` returns `{ status: 'download' }` and renders a real download link with filename `RE-DEFINE-2026-OEP-Calendar.pdf`. | `frontend/src/lib/calendar.ts`, `frontend/src/data/calendar.ts`, `frontend/src/components/home/CalendarDownload.tsx` |
| **Footer** | **Present.** `Footer` renders `mainNav` + `registerLinks` + legal links + socials. No admin links. | `frontend/src/components/layout/Footer.tsx`, `frontend/src/data/navigation.ts` |
| **Programs section** | **Working, static.** Searchable/filterable list over the 23 static programs. | `frontend/src/components/home/HomePrograms.tsx` |

`HomePrograms` location filtering is effectively empty unless `NEXT_PUBLIC_SHOW_PLACEHOLDERS=true` (the checked-in `.env` sets `false`), in which case the select is disabled with an explanation.

---

## I. Tests

### I.1 Counts per app

| Suite | Files | Tests | Result |
|-------|-------|-------|--------|
| Frontend unit (`npm run test`) | 42 | 213 | **213 passed** |
| Frontend e2e (`npm run test:e2e`) | 1 | 2 | **2 failed** (Chromium not installed) |
| Backend unit (`npm run test`) | 15 | 78 | **60 passed, 18 skipped**, 1 suite failed (MongoMemoryServer) |
| Backend e2e (`npm run test:e2e`) | 6 | 101 | **101 skipped**, 6 suites failed (MongoMemoryServer) |
| **Total executed and passing at baseline** | | **273** | Frontend 213 + backend 60 |

### I.2 Tests that assert rules CR-03 will deliberately replace

These must be updated consciously, not “fixed” by deleting coverage.

| Rule being replaced | Test / assertion | File:line |
|---------------------|------------------|-----------|
| Programs are exactly a 23-item static catalogue | “contains exactly 23 programs with the Appendix A per-category counts” | `frontend/src/data/programs.test.ts:29` |
| Programs have exactly six static categories | “contains exactly six categories” | `frontend/src/data/programs.test.ts:22` |
| Every program has a local static image | “has a local image file for every program and category” | `frontend/src/data/programs.test.ts:52` |
| Static filtering is the only program search | `filterPrograms` / `filterProgramList` over `programs` | `frontend/src/lib/programs.test.ts` |
| Locations are sample-only and flag-gated | “gates sample program locations behind the flag” | `frontend/src/lib/placeholders.test.ts:27` |
| Homepage renders every static program | “renders every program and announces the count” | `frontend/src/components/home/HomePrograms.test.tsx:49` |
| Program cards render static location chips | “renders location chips and target audience only when present” | `frontend/src/components/programs/ProgramCard.test.tsx:36` |
| Every program slug is prerendered | `generateStaticParams()` + `export const ensureStatic = 'navigation'` | `frontend/src/app/(public)/programs/[slug]/page.tsx:18-22` |
| Sitemap enumerates static program slugs | `programs.map(...)` | `frontend/src/app/sitemap.ts:18` |
| MongoDB has exactly four collections/models | `AdminModel.init()`, `TrainerModel.init()`, `BusinessModel.init()`, `ContactModel.init()` — no programs/institutes | `backend/src/database/schemas.spec.ts:96-99` |
| No applicant/admin self-registration | 404 for `/api/v1/auth/register` and `/api/v1/admin/register` | `backend/test/auth.e2e-spec.ts:399-411` |
| Individual trainer never stores a password hash | “never stores a password hash for an individual application” | `backend/test/trainer-applications.e2e-spec.ts:314` |
| Institute password is stored but never used | “creates an institute application and stores an argon2id password hash” | `backend/test/trainer-applications.e2e-spec.ts:286` |
| Individual payload has no password | `expect(payload).not.toHaveProperty('password')` | `frontend/src/components/forms/PartnerRegistrationForm.test.tsx:122` |
| Public surface never links to `/admin` | “never reference the admin route” over `src/components`, `src/data`, `src/app/(public)` | `frontend/src/lib/no-admin-links.test.ts:22` |
| Admin routes require a cookie | `middleware` matcher `/admin/:path*`; e2e 401 checks on every admin list/detail | `frontend/src/middleware.ts:28-30`; `backend/test/dashboard.e2e-spec.ts:172`; `backend/test/trainer-applications.e2e-spec.ts:580` |
| Homepage has the CR-01 section order and static program count | “home page loads with the CR-01 sections in order” | `frontend/e2e/smoke.spec.ts:4` |
| Admin unauthenticated redirect | “admin routes redirect unauthenticated users to login” | `frontend/e2e/smoke.spec.ts:22` |
| Missing assets/placeholders are warnings, not failures | `check:content` script (not part of `npm test`) | `frontend/scripts/check-content.mjs` |

**Important:** `no-admin-links.test.ts` scans public source for the literal string `/admin`. If CR-03 adds an “Institute login” link to `/admin/...`, this test will fail. Put the institute portal under a different path (e.g. `/institute`) or update the test and the `X-Robots-Tag`/middleware coverage deliberately.

---

## J. Gap table for CR-03

Legend: **Present** = exists and works; **Partial** = some pieces exist but a CR-03 requirement is missing; **Missing** = not found.

| # | CR-03 capability | Status | Evidence | Gap |
|---|------------------|--------|----------|-----|
| 1 | **Institute registration with password** | **Partial** | `/register/trainer?type=institute` → `PartnerRegistrationForm`; `instituteRegistrationSchema` (`schemas.ts:154-181`); `POST /trainer-applications` (`create-trainer-application.dto.ts:141-173`); argon2id hash stored in `trainer_applications.passwordHash` (`service.ts:89-93`, `schema.ts:137-146`) | No dedicated `/register/institute` route (only an empty dir); password policy is 8 chars with no complexity (vs admin 12+ / 3 classes); `confirmPassword` is frontend-only; no e-mail verification; no reset flow; no account is created |
| 2 | **Admin approval of institutes** | **Partial** | Application `status` enum includes `approved`/`rejected`; admin PATCH `/admin/trainer-applications/:id`; `StatusSelect` + `NotesForm`; audit fields `statusUpdatedAt`/`statusUpdatedBy` | “Approved” only changes an application row. There is no approval action that provisions/activates an institute account, no explicit “approve institute” workflow, no e-mail notification, no separate approval history, no program-approval concept |
| 3 | **Institute login** | **Missing** | `auth.controller.ts` exposes only admin login/logout/me/change-password; `JwtStrategy` loads `AdminsService`; cookie `rd_admin_token`; `passwordHash` is never read | No institute credential lookup, no institute JWT/session, no institute lockout/tokenVersion, no institute login UI, no reset/verification |
| 4 | **Institute dashboard** | **Missing** | `frontend/src/app` has only `(public)` and `admin` route groups; no `/institute`, `/portal`, or `/dashboard` route | No shell, navigation, profile, programs list, or status screens for institutes |
| 5 | **Institute program creation** | **Missing** | No programs module/controller/service/schema; no `/programs` write endpoint; `Program` is a frontend type only | No data model, API, validation, image handling, draft/submit state, or ownership link to an institute |
| 6 | **Admin program management** | **Missing** | No `/admin/programs` route, sidebar item, controller, service, or collection | No create/edit/approve/reject/unpublish, no list/filter/search, no audit trail |
| 7 | **Public approved-only programs** | **Missing** | All 23 programs are public from `frontend/src/data/programs.ts`; `/programs`, `/programs/[slug]`, homepage and sitemap read the static array; no `status`/`approved` field | No visibility filter, no draft privacy, no DB-backed queries, no ISR/caching strategy for changing data |
| 8 | **Trainer workflow preserved** | **Present** | Individual registration, admin list/detail, status/notes, duplicate rule, tests (`trainer-applications.e2e-spec.ts`, `PartnerRegistrationForm.test.tsx`, `AdminApplicationsList.test.tsx`) | Must not regress when the same collection/endpoint gains institute-account behaviour; tests currently cannot run (MongoMemoryServer) |

---

## K. Conflicts with blueprint decisions, risks and recommended phase order

### K.1 Direct conflicts

| Reference | Current decision | CR-03 requirement | Conflict |
|-----------|------------------|-------------------|----------|
| **AD-02** (`docs/DECISIONS.md` line 14; `PROJECT_BLUEPRINT.md` line 152) | “Programs and public trainers are static TS data … **Zero DB/API/admin surface for them**” | Institutes create programs; admin approves; public reads approved programs | **Direct conflict.** CR-03 must supersede AD-02 with a new ADR |
| **AD-03** (`docs/DECISIONS.md` line 15; blueprint line 153) | “MongoDB holds only **4 collections** (`admins`, `trainer_applications`, `business_applications`, `contact_messages`)” | Needs at least a `programs` collection and an institute identity store (or a role/discriminator strategy) | **Direct conflict.** Collection count and schema spec must change |
| **“Applicants never get accounts, logins or dashboards”** (blueprint lines 21, 55, 1318, 1585) | Applicants are applications only; no accounts | Institute login + dashboard after admin approval | **Direct conflict.** The rule must be narrowed to “individual trainers and businesses never get accounts”; institutes become the exception |
| **FR-07** (blueprint line 71) | After registration: thank-you confirmation stating the team will contact them | Institute registration now leads to an approval + account + login journey | **Partial conflict.** FR-07 wording remains valid for trainers/businesses; the institute path needs additional copy (“pending approval”, “approved — sign in”) and must not promise an account before approval |
| **AD-18** (`docs/DECISIONS.md` line 30) | Institute password is “dormant until an institute login phase”; enabling it requires a login endpoint, identity/session model, password verification + rate limiting, reset flow, and a migration/verification pass | CR-03 is that phase | **Anticipated, not contradicted.** AD-18’s stated prerequisites are all currently missing (see J.3) |
| **AD-09** (`docs/DECISIONS.md` line 21) | “No Programs search backend: search/filter is client-side over static data” | DB-backed programs with approval state | **Conflict** for public programs. Either keep client-side filtering over an approved-only payload, or add a server query; decide explicitly |
| **AD-05 / AD-06 / AD-08 / AD-16** | Single admin cookie/JWT, `tokenVersion` on `admins`, middleware only for `/admin`, frontend never reads the JWT | Institute sessions | **Extension required.** `JwtStrategy` hard-codes `AdminsService`; `CurrentAdminUser` is admin-shaped; `middleware` matcher and `X-Robots-Tag` cover `/admin` only |
| **AD-17** | Homepage is hero → stats → calendar → **static** searchable program listing | Approved programs may change at runtime | **Partial conflict.** Homepage/sitemap/`generateStaticParams` must move to a revalidated or dynamic data source |
| **Q-19** | Organization-size ranges are provisional | Institute profile/approval UI will display them | **Open question**, not a blocker |

**No CR-03 entry exists** in `PROJECT_BLUEPRINT.md` or `docs/DECISIONS.md`. The only mentions of a future institute login are the CR-02 notes (`PROJECT_BLUEPRINT.md` lines 282–304; `docs/DECISIONS.md` AD-18). A written ADR is required **before** implementation.

### K.2 Architectural risks introduced by the requirement

1. **Identity model ambiguity.** Institutes currently live as rows in `trainer_applications`, keyed by `{email, registrationType}`. That index deliberately allows the same e-mail to be both an individual and an institute. If login is by e-mail alone, the system cannot know which identity is signing in. Options: (a) new `institutes` collection with a 1:1 link to an approved application; (b) add a `role`/`account` discriminator to a shared identity collection; (c) require `registrationType` at login. Each has migration and uniqueness consequences.
2. **Admin/institute privilege separation.** `admins` has `isActive` and `tokenVersion` but no roles. Reusing it for institutes risks privilege escalation (an institute token could satisfy `JwtAuthGuard` on `/admin/*`). A separate collection or an explicit role claim checked by a role guard is mandatory.
3. **Approval ≠ activation.** `status: 'approved'` is currently a label on an application. CR-03 needs a defined state machine (applied → under review → approved → account active → suspended) with who/what/when audit fields, reversibility, and a rule for what happens to programs when an institute is suspended.
4. **Password quality and lifecycle.** Institute passwords are 8+ chars with no complexity, no verification, and no reset. Enabling login without fixing this creates weak credentials and an unrecoverable-account problem. Existing hashes must be migrated or force-reset.
5. **Public/private program leakage.** Today every static program is public. A DB-backed model must guarantee that drafts, rejected and unpublished programs never appear in `/programs`, `/programs/[slug]`, the homepage, the sitemap, JSON-LD, or search engines. `generateStaticParams` and `ensureStatic` currently assume a closed static set.
6. **Caching and freshness.** `cacheComponents: true`, `partialPrefetching: true`, and 15-minute revalidation are configured. Approval changes must invalidate the public program pages and sitemap; otherwise an approved program stays invisible (or an unpublished one stays visible) for up to 15 minutes.
7. **Test suite currently cannot verify backend behaviour.** All auth/database e2e tests are skipped because MongoMemoryServer cannot start. CR-03 touches exactly those areas; shipping without fixing the environment means no regression safety.
8. **`no-admin-links` and middleware scope.** A public “Institute login” link under `/admin` breaks `no-admin-links.test.ts`; an `/institute` portal needs its own middleware matcher, `X-Robots-Tag`, and guard.
9. **Static SEO assets.** `sitemap.ts`, `generateStaticParams`, program slugs, images and metadata are all derived from the TS array. Migration must preserve URLs (23 slugs) or add redirects, or existing links/SEO break.
10. **Environment templates are untracked.** A fresh clone cannot configure either app without recreating `.env.example`/`.env.production.example` by hand. This will bite the CR-03 deployment phase.

### K.3 Recommended CR-03 phase order (adjustments to the current plan)

The current plan jumps from Phase 0 (audit) to implementation. Recommended order:

| Phase | Work | Why this order |
|-------|------|----------------|
| **0** | **This audit** (done) | Baseline facts and blockers |
| **1** | **Decisions and blueprint amendment** — owner signs off on: institutes as accounts; which collections are added (`programs`, `institutes` or a role-based identity); approval state machine; program visibility rules; whether AD-02/AD-03 are superseded; Q-19; password policy for institutes. Record as AD-19+ in `docs/DECISIONS.md` and update `PROJECT_BLUEPRINT.md` | Every later phase depends on these answers; building first creates code/doc drift and rework |
| **2** | **Data model + migrations** — `programs` collection (fields, status, `instituteId`, audit, indexes, slug uniqueness); institute identity/account model linked to `trainer_applications`; role/claim design; migrate existing 23 static programs (or seed them) and existing approved/institute applications; `db:sync-indexes` update | Schema is the contract for auth, APIs and UI; migration must run before any UI |
| **3** | **Auth extension** — role-aware JWT (`role` claim or separate strategy), institute login/logout/me/change-password, lockout + `tokenVersion` for institutes, rate limits, password-policy parity, reset flow, e-mail verification decision. Fix the backend test environment first | Auth is the security boundary; UI must not be built against unverified auth |
| **4** | **Approval + program APIs** — admin approve/reject/suspend institute; institute program CRUD (draft → submit → approved/rejected/unpublished); admin program CRUD; public approved-only read endpoints; audit fields | APIs unblock both dashboards and the public site |
| **5** | **Public programs migration** — replace `src/data/programs.ts` reads in `/programs`, `/programs/[slug]`, homepage, sitemap, SEO; preserve 23 slugs or add redirects; revalidation/invalidation; remove `generateStaticParams` assumptions | Public behaviour must be switched only after the approved-only query exists |
| **6** | **Institute dashboard UI** — shell, login, profile, application status, program list/create/edit/submit, empty/error states | Depends on phases 3–4 |
| **7** | **Admin program + institute management UI** — `/admin/programs`, `/admin/institutes`, approval queues, filters, audit display | Depends on phase 4 |
| **8** | **Regression and test updates** — update the tests listed in I.2; add auth/approval/program tests; run frontend + backend suites; fix MongoMemoryServer/CI | Tests must change deliberately, not be deleted |
| **9** | **Deployment and runbook** — env templates in git, migration runbook, rollback, index sync, smoke tests | Operational readiness |

**Minimum changes to the existing plan:** insert a decisions/ADR gate (Phase 1) and a data-model/migration phase (Phase 2) before any auth or UI work, and move the test-environment fix ahead of Phase 3.

---

## Top 10 risks

| # | Risk | Severity | Why | Mitigation |
|---|------|----------|-----|------------|
| 1 | **Blueprint conflict is unresolved** (AD-02 static programs, AD-03 four collections, “applicants never get accounts”, FR-07) | **Critical** | Code built now would contradict the documented source of truth and require rework; the client may not have approved the account model | Phase 1 ADR + owner sign-off before any implementation |
| 2 | **Institute identity model is undefined** (same e-mail may be individual and institute; `admins` has no roles) | **Critical** | Wrong choice causes login ambiguity, duplicate accounts, or privilege escalation into `/admin` | Decide separate `institutes` collection vs role-based identity; enforce role guard; define login key |
| 3 | **Dormant institute passwords are weak and unverifiable** (8 chars, no complexity, no reset, no e-mail verification) | **High** | Enabling login with these credentials is a security and support incident waiting to happen | Raise policy to admin parity; force reset or re-hash on first login; add reset + verification |
| 4 | **Approval state machine is undefined** (`approved` is only an application label) | **High** | No rule for activation, suspension, re-approval, or what happens to programs; audit is limited to `statusUpdatedAt/By` | Define states/transitions, add audit fields and an approval history, specify program behaviour on suspension |
| 5 | **Static→DB program migration can break public URLs and SEO** (23 slugs, `generateStaticParams`, sitemap, images) | **High** | Lost/renamed slugs break links; drafts can leak; approved programs can stay invisible due to caching | Preserve slugs or add redirects; approved-only query enforced at every read path; revalidate on approval |
| 6 | **Backend tests cannot run** (MongoMemoryServer `3221225781`) | **High** | Auth, approval and program changes would ship unverified; the existing e2e suite is the main regression net | Install VC++ redistributable or use a real Mongo/CI service; verify 101 e2e tests pass before Phase 3 |
| 7 | **Test suite encodes the old rules** (static programs, no accounts, no admin links, four collections) | **Medium** | Temptation to delete failing tests instead of updating them; hidden regressions | Treat I.2 as a checklist; update assertions with new behaviour; keep trainer/business coverage |
| 8 | **Admin/institute UI separation and indexing** (`/admin` middleware, `X-Robots-Tag`, `no-admin-links`) | **Medium** | An institute portal under `/admin` either breaks tests or exposes institute pages to admin assumptions; a new path needs its own guard and noindex | Use a distinct `/institute` route group; add matcher/headers; update `no-admin-links` only if the link is intentionally public |
| 9 | **Logout does not revoke tokens** (cookie cleared only; 8 h JWT lifetime) | **Medium** | A stolen institute/admin token survives logout; more sessions mean more exposure | Consider incrementing `tokenVersion` on logout, shortening lifetimes, or adding a session store for institutes |
| 10 | **Environment/reproducibility gaps** (`.env*` untracked, middleware→proxy deprecation, Playwright browsers missing, stale `.next`) | **Medium** | Fresh clones and CI cannot reproduce the baseline; Next.js 16 deprecations may break later | Track `.env.example`/`.env.production.example`; migrate `middleware.ts` → `proxy`; install Playwright browsers; run `next build` before `tsc` in CI |

---

## Audit conclusion

- **Baseline is green for source quality:** frontend lint/typecheck/build and backend lint/build pass; 213 frontend unit tests and 60 backend unit tests pass.
- **Baseline is not fully verified:** backend unit schema tests (18) and all backend e2e tests (101) are skipped because MongoMemoryServer cannot start; frontend Playwright e2e cannot launch Chromium. These are environment failures, not code failures.
- **CR-03 is almost entirely greenfield:** there is no programs collection/API/admin UI, no institute identity/login/dashboard, no roles, and no approval workflow beyond an application `status` label. Only institute registration with a dormant password hash exists.
- **The requirement conflicts with three recorded decisions** (AD-02, AD-03, “applicants never get accounts”). A written ADR and owner approval are prerequisites, not paperwork.
- **The most important next action is not code:** amend the blueprint/decisions, choose the institute identity model, and fix the backend test environment.

---

## Phase 14 status addendum (2026-11-19)

This report remains the historical, read-only **Phase 0** audit. The “Missing” and
“planned” statements above describe the `pre-cr03-baseline` state and must not be read as
the current implementation status.

CR-03 was implemented in Phases 6–13 at `808c2bb` (`cr03-phase-13: public dynamic programs`)
and verified/documented in Phase 14 on `cr03/phase-14-qa-security`:

- Gap-table items 3–7 (institute login, dashboard, program creation, admin program
  management, approved-only public programs) are now **implemented**; item 2 (approval)
  now includes account activation, temporary passwords and suspension. Item 1 is
  implemented at `/register/institute`, with the deprecated `/register/business` alias
  removed in Phase 14.
- The identity model chosen was the existing `institute_applications` collection rather
  than a separate `institutes` collection; program data lives in `programs` (five active
  collections). AD-02, AD-03, AD-09, AD-16 and AD-19 were amended in `docs/DECISIONS.md`.
- Session isolation uses separate JWT secrets/cookies, exact-path forced password change,
  lockout, `tokenVersion` revocation on sensitive account changes, and global origin/rate
  limit/validation guards.
- The Phase 0 worry about untestable backend behaviour was resolved on this host: backend
  e2e runs with `--no-file-parallelism`, producing 257 passes and one known pre-existing
  ampersand-sanitization failure. The full browser regression suite reports 19 passes.
- Residual risks accepted in Phase 14: institute password policy remains 8–128 with no
  complexity rule, logout does not increment `tokenVersion`, and there is no self-service
  institute reset/e-mail verification. See `docs/SECURITY_REVIEW.md` for details and
  deployment requirements.
