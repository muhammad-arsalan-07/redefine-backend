# CR-03 Phase 14 — Security Review

**Historical note:** This file records the pre-split/combined-project state or phase evidence. Paths, counts and commands referring to `frontend/` or `backend/` are retained only as historical context and are not current setup instructions for this backend-only repository.

**Project:** RE-DEFINE Corporate Training & Consulting Website

**Branch:** `cr03/phase-14-qa-security`

**Implementation baseline:** `808c2bb` (`cr03-phase-13: public dynamic programs`)

**Comparison baseline:** `pre-cr03-baseline` (`77ab20f`)

**Review date:** 2026-11-19

**Scope:** CR-03 Phase 14 QA, security and documentation work. No new features were added.

---

## 1. Security model

CR-03 introduces two authenticated roles alongside the unchanged public surfaces:

| Surface | Authentication | Cookie | Secret |
|---------|----------------|--------|--------|
| Admin panel and `/api/v1/admin*`, `/api/v1/auth*` | `JwtAuthGuard` | `rd_admin_token` (configurable via `COOKIE_NAME`) | `JWT_SECRET` |
| Institute panel and `/api/v1/institute*` | `InstituteJwtAuthGuard` | `rd_institute_token` | `INSTITUTE_JWT_SECRET` |
| Public forms and `/api/v1/programs*` | none | none | none |

Implemented controls:

- **Audience isolation.** Institute tokens carry `role: 'institute'` and are signed with a
  different secret. The admin and institute JWT strategies/cookies are separate; a cookie
  from one role is rejected by the other role's guard. Environment validation fails fast
  if `JWT_SECRET === INSTITUTE_JWT_SECRET`.
- **Cookie safety.** Both cookies are `httpOnly`, `SameSite=Lax`, `Path=/`, 8-hour lifetime,
  and `Secure` when `COOKIE_SECURE=true` (mandatory in production). Tokens are never placed
  in `localStorage`, response bodies or URLs.
- **Institute account state.** Every authenticated institute request reloads the account
  and rejects pending/rejected status, inactive accounts, and `tokenVersion` mismatches.
  Five failed logins lock the account for 15 minutes; a dummy argon2 hash keeps login
  timing similar for unknown e-mails.
- **Forced password change.** An admin-issued temporary password sets
  `mustChangePassword`. Only `/institute/auth/me`, `/logout` and `/change-password` are
  reachable until it is changed. Those paths are matched **exactly** after stripping the
  `/api/v1` prefix.
- **Revocation.** Password change, temporary-password issue, deactivation, and leaving
  approved state increment `tokenVersion`. Logout only clears the cookie (see residual
  risks).
- **CSRF defence-in-depth.** `OriginGuard` rejects state-changing requests under
  `/api/v1/auth`, `/api/v1/admin` and `/api/v1/institute` when an `Origin` header is present
  but not in `FRONTEND_ORIGINS`. `SameSite=Lax` remains the primary browser defence.
- **Rate limiting.** Named throttlers are opt-in via `@Throttle`: default 100/15 min,
  forms 5/hour/IP, login 5/15 min/IP, admin/institute APIs 120/min. `TRUST_PROXY_HOPS`
  must be set correctly behind a proxy so clients do not share a bucket.
- **Input hardening.** Global `ValidationPipe` uses `whitelist`,
  `forbidNonWhitelisted` and transformation; request bodies are limited to 100 KB;
  all data access uses parameterized Prisma/SQL calls; IDs pass numeric pipes and
  sort/order values are allow-listed; `LIKE` wildcards are escaped; stored HTML is
  stripped by `sanitize-html`. Helmet, strict CORS allow-list and a stable error
  envelope are applied globally.
- **Public program visibility.** Public list/detail aggregations require
  `status: approved`, `isPublished: true`, a supported source, and (for institute
  programs) an approved + active owner. Unknown or ineligible slugs return `404`;
  ownership and review fields are not projected into public responses.
- **Portal discovery.** `/admin/:path*` and `/institute/:path*` send
  `X-Robots-Tag: noindex, nofollow`; neither panel is linked from public navigation. This
  is defence-in-depth, not authorization.

---

## 2. Verified Phase 14 fixes

1. **Forced-password path bypass.** `InstituteJwtAuthGuard` previously used suffix-style
   matching, so a path ending in an allowed route could bypass the password-change block.
   It now strips `/api/v1` and performs exact membership testing against
   `MUST_CHANGE_PASSWORD_ALLOWED_PATHS`. Regression coverage was added to
   `backend/test/institute-auth.e2e-spec.ts` and a supporting test controller.
2. **Regression program leakage.** `backend/scripts/regression-cleanup.mjs` only removed
   e-mail-prefixed records, leaving approved `e2e-` programs behind. It now removes SQL
   rows whose identifying e-mail/name/title/slug starts with `e2e`, in dependency-safe
   order, with parameterized deletes and local/test-database/`--yes` guards. Covered by
   `frontend/src/lib/regression-harness.test.ts`.
3. **Incomplete regression auth configuration.** The regression backend previously lacked
   `INSTITUTE_JWT_SECRET`. `frontend/playwright.regression.config.ts` now supplies a
   distinct regression-only secret, and all stack constants live in
   `frontend/e2e/regression.env.ts` so config and teardown cannot drift.
4. **Rate-limit cross-talk in browser tests.** `TRUST_PROXY_HOPS=1` is set for the
   disposable backend and each browser context sends a unique `X-Forwarded-For`, isolating
   login buckets. This is test configuration only; production must use its actual hop count.
5. **Deprecated route removal.** `/register/business` no longer redirects to
   `/register/institute`; it returns `404` with no `Location` header (AD-21). The two
   existing tests that asserted the old rule were deliberately updated (see section 6).
6. **Test race, not an app defect.** A public program detail click failed intermittently
   because debounced search `router.replace` navigations had not settled. The test now
   waits for the `?q=` URL and uses `.first()` for duplicated description text. The
   temporary production `instant = false` experiment was reverted and no debug spec remains.

---

## 3. Test evidence

These are historical Phase 14 results from the combined repository; frontend
commands and content checks belong to the external frontend repository.

| Gate | Result |
|------|--------|
| `frontend: npm run lint` | exit 0 |
| `frontend: npm run typecheck` | exit 0 |
| `frontend: npm run test` | 73 files / 396 tests passed |
| `frontend: npm run build` | exit 0; only middleware/hero-video/static warnings |
| `frontend: npm run check:content` | warnings only, no errors |
| `frontend: npm run test:regression` | **19 passed** (13 original/registration, 1 flow, 5 security) |
| `backend: npm run build` | exit 0 |
| `backend: npm run test` | 19 files / 100 tests passed |
| `backend: npx oxlint src/ test/` | exit 0 |
| `backend: npx tsc --noEmit -p tsconfig.build.json` | exit 0 |
| `backend: npm run test:e2e -- --no-file-parallelism` | **257 passed, 1 known baseline failure** |
| `backend: npm audit --omit=dev` | 0 vulnerabilities |
| `frontend: npm audit --omit=dev` | 0 vulnerabilities |

The known backend e2e failure is the pre-existing ampersand sanitization assertion at
`backend/test/trainer-applications.e2e-spec.ts:248`:
`Learning & Development Consultant` is stored as `Learning &amp; Development Consultant`.
It is unchanged by Phase 14 and documented in `docs/REGRESSION_CHECKLIST.md`.

`backend: npm run lint` cannot complete on this Windows host because the type-aware helper
spawns `tsgolint.exe` and Device Guard returns `UNKNOWN`. The equivalent non-type-aware
`oxlint` run and the source-only TypeScript check both pass. The whole-project
`tsc -p tsconfig.json` still reports pre-existing test typing errors outside the build
tsconfig; no new diagnostic remains after widening `RouteCase.body` in the new security spec.

### New security coverage

- `backend/test/cr03-security.e2e-spec.ts` — 13 server-side tests: route enumeration,
  session isolation and cookie flags, origin/CORS, NoSQL/regex/HTML/body-size/lockout
  input hardening, and error envelopes.
- `frontend/e2e/cr03-security.spec.ts` — 5 browser-level tests: portal route guards,
  foreign origins, NoSQL/regex input, sanitized public rendering, and error responses.
- `frontend/e2e/cr03-flow.spec.ts` — 1 full institute-to-public-program lifecycle test.
- `frontend/src/lib/regression-harness.test.ts` — 4 tests for shared SQL config, distinct
  secrets, credential-source guards, and e2e row cleanup.
- Extended unit coverage in `frontend/src/middleware.test.ts`,
  `frontend/src/lib/no-admin-links.test.ts`, `frontend/src/lib/institute-portal.test.ts`,
  and the rewritten `frontend/src/lib/redirects.test.ts`.

---

## 4. Secret scan

A repository-wide scan of tracked and non-ignored untracked files (excluding binaries,
lockfiles, `node_modules`, `dist`, and coverage output) looked for AWS/GitHub/Slack tokens,
private-key blocks, JWT-shaped strings and `SECRET|PASSWORD|TOKEN|API_KEY` assignments with
long values. The only matches were placeholders or deliberate test constants:

- `backend/docs/ADMIN_SETUP.md:40` — `replace-with-a-strong-password`
- `frontend/e2e/regression.spec.ts:15` — import of `REGRESSION_ADMIN_PASSWORD`
- `frontend/playwright.regression.config.ts:27`, `:29` — imports of regression credentials/secrets
- `frontend/e2e/cr03-helpers.ts:85` — regression admin login payload
- `frontend/src/lib/regression-harness.test.ts:47` — regression institute secret assertion

No production credential or live token was found. `.env` files remain untracked/local.

---

## 5. Residual risks and accepted deviations

| Risk / deviation | Decision |
|------------------|----------|
| Institute password policy is 8–128 characters with no character-class rule | Accepted to preserve the CR-02 registration contract; document to institutes and consider tightening in a separate phase |
| Logout clears the cookie but does not increment `tokenVersion` | Accepted for this phase; a stolen token remains valid until expiry. Password change, temporary-password issue, deactivation and approval loss do revoke tokens |
| Temporary passwords are shown once in admin UI and copied manually | By design; no e-mail delivery exists. Admins must handle them as secrets |
| No public institute self-service password reset or e-mail verification | Existing CR-03 scope; admins issue temporary passwords |
| Public program reads use `s-maxage=60` and client SWR | Approval/publication changes are visible after the short cache window rather than through cross-request invalidation |
| `&` → `&amp;` sanitization and empty optional contact phone rejection | Pre-existing baseline defects deliberately not changed in Phase 14 |
| `npm run lint` type-aware helper fails on this host | Environment/tooling issue; `oxlint` and build tsconfig typecheck used as fallbacks |

---

## 6. Deliberate existing-test changes

1. `frontend/src/lib/redirects.test.ts` — replaced the `/register/business` →
   `/register/institute` `308` redirect expectation with `404` and no `Location` header.
2. `frontend/e2e/regression.spec.ts` — replaced the alias redirect assertion with the
   same `404` rule.

No other existing test was relaxed or deleted to make the suite pass.

---

## 7. Deployment requirements before approval

- Set two **different** secrets of at least 32 random bytes: `JWT_SECRET` and
  `INSTITUTE_JWT_SECRET`. Store both only in the host secret manager.
- Set `COOKIE_SECURE=true`, exact `FRONTEND_ORIGINS`, and the platform's real
  `TRUST_PROXY_HOPS`. Remove `SEED_ADMIN_*` after first admin login.
- After a snapshot, deploy reviewed schema changes with `npm run db:migrate`
  (`prisma migrate deploy`). Historical migration/index-sync scripts for the retired
  database were removed in M10 and must not be run.
- Verify `/institute/login` is `noindex`, unauthenticated institute program reads return
  `401`, public program reads expose only approved/published records, and
  `/register/business` returns `404`.
- Re-run the backend checks in `docs/REGRESSION_CHECKLIST.md` after deployment configuration
  changes: `curl -i http://<backend-host>/api/v1/health` and an authenticated API check.
  Frontend smoke/content checks belong to the external frontend repository. Deployment
  approval is still pending; this review does not authorize production release.
