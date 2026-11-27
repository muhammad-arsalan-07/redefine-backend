# Regression checklist (CR-03 through Phase 14)

Project: **RE-DEFINE Corporate Training & Consulting Website** (historical project context).
Baseline: `pre-cr03-baseline` (CR-03 Phase 1). Historical branch: `cr03/phase-14-qa-security`.

This repository contains only the backend. Run commands from this repository root. The frontend is maintained and deployed in a separate repository, communicates with this API over HTTP under `/api/v1`, and owns its Playwright suites, smoke/content checks and browser UI checks.

This document is the safety net for CR-03: it records how to prove that the pre-CR-03 backend behaviour still works, how the implemented institute/program API flow is verified end to end, and which checks remain manual or external. Phase 14 added dedicated lifecycle/security suites and a shared disposable regression environment; the original v1 checks below remain part of the gate.

## M13 final gate

The Phase 14 command counts below remain historical. For the current SQL compatibility gate, use the results in `docs/DATABASE_COMPATIBILITY.md`: backend unit/live-SQL/e2e/contract suites and, as historical cross-repository evidence, the external frontend repository's regression suite were run on MySQL 8.4.13, MariaDB 10.11.19 and MariaDB 11.4.13. The live SQL suite now also asserts exact ENUM value sets, `max_allowed_packet` and one-connection pool exhaustion; login injection and direct self-service status-change attempts are covered in the backend e2e suite.

---

## 1. Backend regression wrapper

### 1.1 What it covers

`npm run regression:stack` owns the disposable backend used by the external frontend's E2E suite: a uniquely named local regression database, reviewed Prisma migrations, a backend build, an admin seed and a running backend. It does not run Playwright; all browser specs and their commands are external-repository work.

Historical Phase 14 browser-suite coverage (four Playwright specs, 21 tests in the former combined repository):

- `frontend/e2e/regression.spec.ts` — 13 pre-CR-03 + registration coverage tests.
- `frontend/e2e/cr03-flow.spec.ts` — 1 full lifecycle test.
- `frontend/e2e/cr03-security.spec.ts` — 6 browser-level security tests.
- `frontend/e2e/cr04-flow.spec.ts` — 1 catalog, image, reference and visibility test.

The original regression spec covers:

| # | Area | Test |
|---|------|------|
| 1 | Public pages | Home page sections: hero heading and CTAs, stats bar, calendar heading, program search and listing |
| 2 | Public pages | About, Programs, Contact and registration pages render their heading |
| 3 | Public pages | Registration routes preselect the requested type |
| 4 | Public pages | Deprecated `/register/business` alias returns `404` with no `Location` |
| 5 | Public pages | No public page links to `/admin`; `/admin/*` and `/institute/*` carry `X-Robots-Tag: noindex, nofollow` |
| 6 | Programs | Search updates the URL, category filter works, filters clear, program detail page opens |
| 7 | Forms | Trainer registration shows every client-side validation message on an empty submit |
| 8 | Forms | Trainer registration succeeds and a duplicate e-mail returns the friendly 409 message |
| 9 | Forms | Institute registration succeeds and a duplicate company is rejected |
| 10 | Forms | Contact form submission succeeds |
| 11 | Admin | Admin login works, logout clears the session, `/admin` redirects to login afterwards |
| 12 | Admin | Trainer application review: search, detail, status and notes persistence |
| 13 | Admin | Institute application review: search, detail, status and notes persistence |

Phase 14 and later additions:

| # | Area | Test |
|---|------|------|
| 14 | CR-03 flow | Institute registration → admin approval → temporary password → forced change → program creation → admin approval/publish → public catalogue detail |
| 15 | Security | Every protected admin/institute route redirects without its cookie |
| 16 | Security | Foreign `Origin` state changes are rejected without changing server state |
| 17 | Security | Operator-style injection objects and regex metacharacters are rejected/escaped |
| 18 | Security | Program content is sanitized before public rendering |
| 19 | Security | Errors are structured and contain no stack traces or database internals |
| 20 | Security | Stored category and location names are sanitized before public rendering |
| 21 | CR-04 flow | Catalog, image, reference, visibility and baseline flows on SQL |

### 1.2 How it runs

Run from this repository root:

```bash
npm run regression:stack
```

`TEST_DATABASE_ADMIN_URL` is required; it supplies a **local** SQL admin URL and is checked by the shared local/test-database guards before anything destructive happens. The wrapper creates a `redefine_regression_<random>` database, applies Prisma migrations, builds and seeds the backend, and boots `scripts/start-regression-backend.mjs` on `REGRESSION_BACKEND_PORT` (default `4100`). It sets `FRONTEND_ORIGINS=http://localhost:3100`, `TRUST_PROXY_HOPS=1` and `COOKIE_SECURE=false` for the disposable backend.

The wrapper prints exactly these four E2E variable names for the external frontend's suite:

- `E2E_BACKEND_URL` — `http://localhost:<REGRESSION_BACKEND_PORT>`
- `E2E_FRONTEND_URL` — `http://localhost:3100`
- `E2E_ADMIN_EMAIL` — `e2e-admin@redefine.test`
- `E2E_ADMIN_PASSWORD` — random per run

The admin email is `e2e-admin@redefine.test`; the admin password and both JWT secrets (`JWT_SECRET`, `INSTITUTE_JWT_SECRET`) are random per run and are not documented or reused. Ports 4100 and 3100 are deliberately different from the development stack (4000/3000), so a dev server can keep running. Stop the wrapper with Ctrl+C: it stops the backend, removes `e2e`-prefixed rows and drops the disposable database.

Frontend Playwright commands, config and browser fixtures are external-repository work. Use the four printed values as the fixed variable contract there; do not hardcode credentials, secrets or frontend paths in this repository.

### 1.3 Test data and cleanup

- The disposable regression database is recreated from reviewed Prisma migrations before the run; no development or production data is touched.
- `scripts/regression-cleanup.mjs` uses parameterized SQL deletes in dependency order and removes only rows whose identifying e-mail/name/title/slug starts with `e2e`, including approved test programs. It requires `--yes`, a local host and a database name containing `test` or `regression`. The wrapper then drops the whole disposable database on exit.
- Public form routes are rate limited to 5 requests per hour per route; login is limited to 5 requests per 15 minutes per IP. Do not raise POST counts without checking `RATE_LIMITS.form`.
- The external suite uses unique `X-Forwarded-For` values, so the wrapper defaults
  `TRUST_PROXY_HOPS=1` for the disposable backend; production must use its real hop count.

### 1.4 Prerequisites

- Node.js 26 as declared in `.nvmrc` and `package.json` engines, with `npm install` from this repository root.
- A local MySQL/MariaDB server from `docker-compose.db.yml` must be running; set a local-only `TEST_DATABASE_ADMIN_URL` in the root `.env` or in the process environment. No SQL credential is hardcoded in any script.
- Playwright browsers, browser fixtures and their commands belong to the external frontend repository; no Playwright setup is run here.

### 1.5 Expected result

The wrapper keeps the backend running until it is stopped. Verify this backend with the curl checks in section 2; frontend suite results (historically `21 passed`) are recorded in the external frontend repository.

---

## 2. Backend baseline commands

Run these from this repository root. The counts below are historical Phase 14 results, not a current frontend gate:

| App | Command | Historical result |
|-----|---------|--------|
| Backend | `npm run lint` | blocked on this Windows host by Device Guard (`tsgolint.exe` spawn `UNKNOWN`) |
| Backend | `npx oxlint src/ test/` | exit 0 (fallback lint) |
| Backend | `npx tsc --noEmit -p tsconfig.build.json` | exit 0 (source-only typecheck) |
| Backend | `npm run build` | exit 0 |
| Backend | `npm run test` | 19 files, 100 tests passed |
| Backend | `npm run test:e2e -- --no-file-parallelism` | 257 passed, 1 known baseline failure (see section 4) |
| Backend | `npm audit --omit=dev` | 0 vulnerabilities |

`npm run test:e2e` must use `--no-file-parallelism`; parallel execution causes unrelated fixture/admin interference on this machine in addition to the known assertion below. The whole-project backend `tsc -p tsconfig.json` still reports pre-existing test typing errors that are outside the build tsconfig; source typechecking is green.

Frontend lint/typecheck/test/build, content checks and Playwright smoke/regression commands belong to the external frontend repository; there is no `scripts/smoke-test.mjs` or `check:content` script in this backend repository.

Current backend verification from this repository root:

```bash
curl -i http://<backend-host>/api/v1/health
curl -i -H 'Cookie: rd_admin_token=<valid-admin-cookie>' http://<backend-host>/api/v1/auth/me
```

The health check must return HTTP 200 with `status: "ok"` and `database: "up"`; the authenticated check must return the admin profile.

---

## 3. Manual checks

Automation cannot cover everything. Check these by hand before and after any CR-03 phase. Sections 3.1–3.3 are browser checks in the external frontend repository; the server-side assertions in sections 3.4–3.5 apply to this backend.

### 3.1 Public site (external frontend repository)

- [ ] `/` shows hero (poster or video), statistics, calendar download and program search in that order.
- [ ] Navbar and footer links work; no link points to `/admin` or the institute panel.
- [ ] `/programs` filters by category, audience and keyword; the result count matches the cards.
- [ ] A newly approved/published program appears in `/programs` after the short cache window; a draft, rejected or unpublished program never appears.
- [ ] A program detail page renders and the breadcrumb links back to `/programs`.
- [ ] `/register/business` returns `404`; `/register/institute` still renders the institute form.
- [ ] `/about`, `/contact`, `/privacy-policy`, `/terms` render without layout breakage.
- [ ] Keyboard-only navigation reaches every interactive element; focus is always visible.
- [ ] No console errors on a normal page load.

### 3.2 Public forms (external frontend repository)

- [ ] Trainer (individual) registration succeeds and shows the thank-you panel.
- [ ] Institute registration succeeds, including the password and confirm-password fields.
- [ ] A duplicate e-mail shows the friendly duplicate message, not a raw API error.
- [ ] Institute registration succeeds and a duplicate company shows the friendly message. The legacy business intake still works, but registration uses `/register/institute`.
- [ ] Contact form succeeds (see the known defect in section 4.2).
- [ ] Honeypot field left filled rejects the submission silently.
- [ ] The sixth submission within an hour returns the rate-limit message.

### 3.3 Admin (external frontend repository)

- [ ] `/admin` redirects to `/admin/login` when there is no cookie.
- [ ] Login, logout and change-password work; a wrong password shows the generic error.
- [ ] Trainer/institute list: search, status filter, registration-type filter, date range, paging, page size.
- [ ] Trainer/institute detail: all fields, status update, notes save, values persist after reload.
- [ ] Institute account actions: issue temporary password, deactivate/reactivate; old tokens stop working after either action.
- [ ] Program review: approve/reject, publish/unpublish and audit fields; public visibility follows those changes.
- [ ] Contact messages list and detail: status `new`/`handled`, notes.
- [ ] Dashboard statistics match the lists.
- [ ] Admin and institute pages send `X-Robots-Tag: noindex, nofollow`.

### 3.4 Security (must stay server-side)

- [ ] Calling `/api/v1/admin/*` or `/api/v1/institute/*` without its own cookie returns `401`, regardless of the frontend.
- [ ] An admin cookie never opens an institute route, and an institute cookie never opens an admin route.
- [ ] A tampered or expired cookie returns `401`.
- [ ] A temporary-password institute can call only `me`, `logout` and `change-password`; a suffixed path such as `/institute/auth/change-password/evil` is still blocked.
- [ ] State-changing requests from a foreign `Origin` are rejected on `/api/v1/auth`, `/api/v1/admin` and `/api/v1/institute`.
- [ ] Operator-style injection objects and regex metacharacters are rejected or safely escaped.
- [ ] The JWT is never present in `localStorage`, `sessionStorage` or any response body.
- [ ] Validation and duplicate rules are enforced by the API, not only by the browser.
- [ ] Response envelopes stay `{ success, data, meta? }` for success and
      `{ success: false, statusCode, error, message, details?, path }` for errors, with no
      stack trace or database internals.

### 3.5 Data

- [ ] New submissions appear in SQL (`trainer_applications`, `contact_messages`) with
      `consent_accepted = 1`.
- [ ] `passwordHash` is never returned by any API response, including institute/admin detail.
- [ ] Status changes record `statusUpdatedAt` and `statusUpdatedBy`.
- [ ] e2e records, including `e2e-` programs, are removed by `scripts/regression-cleanup.mjs`; the wrapper drops its disposable database on exit.

---

## 4. Known pre-existing failures and deliberate non-changes

These items were present in the tagged baseline. Phase 14 did not change feature logic for
them because that is outside the QA/security scope; they are listed so they are not
mistaken for regressions and still need an owner decision.

### 4.1 Ampersands are HTML-escaped on input

`src/common/decorators/strip-html.decorator.ts` runs `sanitize-html`, which
HTML-escapes `&`. Submitting `Learning & Development Consultant` stores
`Learning &amp; Development Consultant`.

- Failing test: `test/trainer-applications.e2e-spec.ts` (assertion around line 248).
- Effect: `npm run test:e2e -- --no-file-parallelism` reports **257 passed, 1 failed** on Phase 14.
- The regression suite does not submit text containing `&`, so it stays green.

### 4.2 Contact form rejects an empty optional phone number

The external frontend's browser schema (`frontend/src/lib/validation/schemas.ts`, historical path in the combined repository) allows an empty optional phone
and sends `phone: ''`. The backend DTO marks the field `@IsOptional()` with a
phone regex, but `@IsOptional()` does not skip an empty string, so the API returns a phone
validation error and the form cannot be submitted without a phone number.

- The regression test fills the phone number and documents the workaround inline.
- Fixing it is a feature change (payload or DTO) and is out of scope for Phase 14.

### 4.3 Other accepted residual behaviour

- Institute passwords are 8–128 characters with no character-class requirement; this
  preserves the CR-02 registration contract.
- Institute logout clears the cookie but does not increment `tokenVersion`. Password
  change, temporary-password issue, deactivation and leaving approved state do rotate it.
- `.env` files remain untracked/local; placeholder or test credentials in examples and
  e2e helpers are not production secrets.
- Next.js dev/build warnings about `middleware` deprecation, the missing hero video and
  `scroll-behavior: smooth` are non-fatal and pre-existing (external frontend repository).

---

## 5. Deliberate rule/test changes in Phase 14

Only two existing tests were changed because they asserted a rule that was deliberately
replaced (historical, in the former combined repository):

1. `frontend/src/lib/redirects.test.ts` — the deprecated `/register/business` →
   `/register/institute` `308` redirect was removed; the test now expects `404` with no
   `Location` header (AD-21).
2. `frontend/e2e/regression.spec.ts` — the `/register/business` assertion was changed from
   a successful redirect to `404`; all other regression assertions were preserved.

No regression coverage was deleted. Additional lifecycle/security tests were added in
`frontend/e2e/cr03-flow.spec.ts`, `frontend/e2e/cr03-security.spec.ts`,
`test/cr03-security.e2e-spec.ts` and `frontend/src/lib/regression-harness.test.ts`.

---

## 6. Rule for later phases

- A red suite is a blocker. Fix the code, not the test.
- Only change a test when it asserts a rule the phase deliberately replaces. List every
  such test in the phase report.
- When a rule changes (for example "programs are static"), update `docs/DECISIONS.md` in the
  same phase and extend this checklist with the new behaviour.
- Never delete regression coverage to make a phase pass.
