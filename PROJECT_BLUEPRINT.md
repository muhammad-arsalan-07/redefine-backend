# PROJECT_BLUEPRINT.md — RE-DEFINE Backend

> **Version:** 2.0 · **Date:** 2026-11-27 · **Status:** backend design/specification for this repository.
> **Scope:** this repository contains only the NestJS backend. The frontend is maintained and deployed in a separate repository and consumes this API over HTTP under `/api/v1`. There is no frontend source here.
> **Purpose:** describe the backend's architecture, data model, contracts and operating constraints. This is not a phase-by-phase implementation prompt.

---

## 1. Scope and source of truth

- This document describes **this backend repository only**. All commands run from this repository root.
- The frontend repository owns all browser UI, static content and public routes. It calls this API under `/api/v1`; it is an external HTTP consumer, not a folder in this repository.
- `docs/API.md` is the full endpoint catalogue and transport contract. It is generated from controllers/DTOs and checked by contract/e2e suites. This blueprint summarizes cross-cutting rules and points to that document rather than repeating every route.
- Business facts must come from owner-supplied source material. Do not invent achievements, clients, testimonials, contact details, dates or statistics.

## 2. Business context

RE-DEFINE is the consultancy brand of Mehnaz Majeed, a Karachi-based learning-and-development and organizational-change specialist serving corporate, professional and institutional clients. The API supports that business by:

- accepting contact enquiries and trainer/institute applications;
- giving approved institutes accounts to manage their programs;
- giving admins review, status-management and dashboard capabilities;
- serving only approved, published programs with approved, active owners to public callers;
- maintaining reference data (categories and locations) and program imagery;
- exposing a health endpoint for deployment monitoring.

Out of scope here: frontend pages, design system, static marketing content, payments, enrollment/LMS features, and applicant dashboards for individual trainers. Approved institutes are the deliberate account exception.

## 3. Architecture

```
 Separate frontend repository                 This repository
┌───────────────────────────────┐       ┌──────────────────────────────────┐
│ Browser → frontend application│       │ NestJS HTTP API  /api/v1         │
│ (separate repo/deployment)    │─HTTP─▶│ guards · validation · envelopes  │
└───────────────────────────────┘       │ admin · institute · public APIs  │
                                        └───────────────┬──────────────────┘
                                                        │ Prisma / DATABASE_URL
                                                        ▼
                                              MySQL / MariaDB database
```

Public form and program requests need no cookie. Protected admin and institute requests carry their own HttpOnly cookie; authorization is enforced by backend guards, never by an external UI.

## 4. Repository layout (root only)

```text
.
├─ src/                    # NestJS application source (modules, common, config, seed)
├─ prisma/                 # schema and reviewed migrations
├─ scripts/                # local/ops helper scripts
├─ test/                   # unit, e2e and contract suites
├─ docs/                   # API, database, deployment, security and decision records
├─ Dockerfile
├─ docker-compose.db.yml   # local database helper
├─ .nvmrc                  # 26
├─ package.json            # engines.node >=26.0.0
├─ .env.example
├─ .env.production.example
├─ PROJECT_BLUEPRINT.md
└─ ...config files
```

There is no `frontend/` or `backend/` subdirectory in this repository.

## 5. Database architecture

- Runtime store: **MySQL/MariaDB through Prisma**. `DATABASE_URL` is required.
- Runtime tables include: `admins`, `trainer_applications`, `trainer_application_skills`, `institute_applications`, `contact_messages`, `programs`, `categories`, `locations`, `program_images`.
- Internal numeric IDs are serialized as strings where the API does so. Never return `passwordHash` or other internal fields.
- Use parameterized Prisma queries only; keep enums lowercase, maintain creation/update timestamps, and validate IDs and free text at the API boundary.
- Reviewed migrations: `20261126113713_init`, `20261126114500_engine_innodb`, `20261126130000_trainer_port`.
  - `npm run db:migrate` applies migrations (`prisma migrate deploy`) in production.
  - `npm run db:migrate:dev` and `npm run db:reset:dev` are **local-only**.
  - `npm run db:generate` regenerates the Prisma client; `npm run db:seed:categories` seeds reference categories.
- `npm run db:info` checks server/table engines, collations and `max_allowed_packet`; it warns below the 4-image requirement of **409,600 bytes**.
- Detailed schema and operations notes: `docs/DATABASE.md`, `docs/DATABASE_OPERATIONS.md`, `docs/IMAGE_STORAGE.md`.

## 6. Backend modules and cross-cutting concerns

Feature areas under `src/` include admin/auth, trainer applications, contact messages, institute applications, institute auth, programs, categories, locations, health, Prisma access, configuration, common helpers and seed scripts. Keep controllers thin and put persistence/rules in services.

| Concern | Backend rule |
|---|---|
| Global prefix | `/api/v1` |
| Validation | Global `ValidationPipe`: `whitelist`, `forbidNonWhitelisted`, `transform`, `stopAtFirstError: false`; validation failures use `422` with field `details` |
| Success envelope | `{ success: true, data, meta? }`; `meta` only for paginated results |
| Error envelope | `{ success: false, statusCode, error, message, details?, path, timestamp }`; no stack traces or database driver text |
| Named throttlers | `default` 100/15m, `form` 5/1h, `login` 5/15m, `admin` 120/1m, `upload` 20/1h |
| OriginGuard | Applies to state-changing requests under `/api/v1/auth`, `/api/v1/admin`, `/api/v1/institute` when an `Origin` header is present and not allow-listed |
| Transport security | Helmet, cookie-parser, CORS exact-origin allow-list with credentials, JSON body limit 100 KB, `TRUST_PROXY_HOPS` for real client IPs |
| Prisma error mapping | Conflicts/not-found/invalid-ID conditions map to the documented HTTP statuses |
| Input hygiene | Strip HTML from free text, normalize emails, escape search metacharacters, honeypot field on public forms, server-owned fields never accepted from clients |
| Program images | Image endpoints return bytes directly and bypass the JSON envelope; uploads are throttled separately |
| Logging | Log request metadata only; never log bodies, passwords or tokens |

The complete route list, request shapes, response shapes and error tables live in **`docs/API.md`**. Do not duplicate that catalogue here.

## 7. Authentication and session rules

- Admin cookie: `rd_admin_token`; institute cookie: `rd_institute_token`.
- Both cookies are `HttpOnly`, `SameSite=Lax`, `Path=/`, expire after **8 hours**, and are `Secure` when `COOKIE_SECURE=true`. Tokens are never returned in JSON bodies.
- `JWT_SECRET` (admin) and `INSTITUTE_JWT_SECRET` (institute) must be **distinct** and at least **32 characters**.
- Revocation uses `tokenVersion`: password changes, temporary-password issuance, deactivation and loss of approval invalidate previously issued tokens.
- Admin routes require an active admin and matching `tokenVersion`. Institute routes require an approved, active institute and matching `tokenVersion`, enforced by separate guards. Neither cookie satisfies the other role.
- An institute with a temporary password may call only its `/me`, `/logout` and `/change-password` routes until the password is changed.
- There is no public admin registration endpoint. Admin creation/password recovery are script-driven; see `docs/ADMIN_SETUP.md`.

## 8. API and security contract

- Base URL: `/api/v1`. JSON unless an endpoint returns image bytes.
- Envelopes, pagination, status codes, throttler names and every route are defined in **`docs/API.md`**.
- Current corrections that must not be reintroduced:
  - `POST /business-applications` is **not registered** and returns `404`. Institute intake uses the registered institute-application routes.
  - Dashboard count group is **`instituteApplications`**, not `businessApplications`.
  - Public programs are DB-backed and visible only when `status: approved`, `isPublished: true`, and the owning institute is approved and active.
- Keep protected prefixes guarded, keep public responses free of review/internal fields, and preserve generic login errors that do not reveal whether an email exists.
- Security review and regression expectations: `docs/SECURITY_REVIEW.md`, `docs/REGRESSION_CHECKLIST.md`.

## 9. Environment and configuration

- The complete variable inventory is in **`.env.example`** and **`.env.production.example`**. These are tracked placeholder templates.
- Actual `.env` files are git-ignored. Never commit real values, credentials or host-specific connection details to this repository.
- Required/important configuration includes the database connection (`DATABASE_URL`), distinct JWT secrets, cookie security flag, browser origin allow-list and proxy-hop setting. Consult the example files for the exact names and any optional integrations.
- Runtime version discrepancy to resolve with the host: `.nvmrc` and `package.json` declare **Node 26** (`>=26.0.0`), while the `Dockerfile` currently uses `node:22-bookworm-slim`. The production Node version is **not yet confirmed**.

## 10. Local verification

Run from this repository root. Use an isolated local MySQL/MariaDB instance for database-backed checks.

```bash
npm run lint
npm run typecheck
npm run typecheck:all
npm run build
npm run test
npm run test:e2e
npm run db:generate
npm run db:migrate:dev   # local only
npm run db:info          # requires a configured database
npm run regression:stack
```

Available scripts also include `start:dev`, `start:prod`, `db:migrate`, `db:reset:dev` (local only), `seed:admin`, `admin:reset-password` and `db:seed:categories`.

There is **no** `scripts/smoke-test.mjs` and **no** `check:content` npm script in this repository. Historical documents that mention them are not describing current commands here.

## 11. Deployment and operations pointers

- Deploy this repository as the backend service; build and start with the scripts in `package.json` or the supplied `Dockerfile`.
- Apply reviewed migrations with `npm run db:migrate`, then verify database settings with `npm run db:info`.
- Health path: `/api/v1/health`.
- Supply environment values on the host from the placeholder inventory; do not place real values in the repository.
- Seed the initial admin once via `npm run seed:admin` and follow `docs/ADMIN_SETUP.md`; rotate the seeded password immediately.
- Confirm the production Node runtime before choosing between the declared Node 26 baseline and the current Node 22 container image.
- Operational references: `docs/DEPLOYMENT.md`, `docs/DEPLOYMENT_CPANEL.md`, `docs/RUNBOOK.md`, `docs/LOCAL_DEVELOPMENT.md`, `docs/DATABASE_OPERATIONS.md`.

## 12. Assumptions and host questions

### Assumptions

- One admin role; no applicant accounts for individual trainers or businesses.
- Approved institutes are the only applicant-derived accounts and can manage their own programs.
- Public program reads are server-filtered; unapproved, unpublished or inactive-owner records are never exposed.
- The API contract is defined by `docs/API.md`, not by older phase text or by external UI behavior.

### Host-to-confirm items (no answers assumed)

| ID | Question |
|---|---|
| Q-20 | What exact MariaDB/MySQL version does the production host provide? |
| Q-21 | Which Node.js versions are available on the host, and which can run this backend? The Node 26 repository baseline and the Node 22 Docker image do not establish the host runtime. |
| Q-22 | Is SSH access available for deployment/script execution, or must deployment use the host UI only? |
| Q-23 | Is Remote MySQL required, and what host/IP allow-list applies? Can the app use a local database host? |
| Q-24 | What memory and process limits apply to the backend process? |
| Q-25 | What disk/database quota applies, including backup retention for `program_images`? |
| Q-26 | What is the server `max_allowed_packet`, and can it be raised to at least 409,600 bytes? |

## 13. Historical phase-record note

Older "Section 13" phase prompts, and any `frontend/` or `backend/` paths in this document's earlier versions or imported records, describe the **former combined project**. They are historical records only and are **not current setup instructions** for this backend-only repository. Treat `docs/API.md` and the current root-level structure as authoritative for implementation and verification here.
