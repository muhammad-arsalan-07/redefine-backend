# RE-DEFINE Backend — Project README

This repository contains the RE-DEFINE backend only: a NestJS REST API under `/api/v1`, backed by MySQL/MariaDB through Prisma. Run commands from this repository root. The frontend is maintained and deployed in a separate repository and consumes this API over HTTP; there is no frontend source here.

**Historical note:** This file records the pre-split/combined-project state or phase evidence. Paths, counts and commands referring to `frontend/` or `backend/` are retained only as historical context and are not current setup instructions for this backend-only repository.

## Current setup

- Run all commands from this repository root; there is no `backend/` subdirectory to enter.
- Environment files are the root `.env`, `.env.example` and `.env.production.example` (placeholders only). `DATABASE_URL` is required outside tests.
- Local development and migrations: `docs/LOCAL_DEVELOPMENT.md` and `docs/DATABASE.md`. Deployment and operations: `docs/DEPLOYMENT.md`, `docs/DEPLOYMENT_CPANEL.md` and `docs/RUNBOOK.md`. API surface: `docs/API.md`.
- Frontend builds, content checks and Playwright suites belong to the external frontend repository.

## Historical project context

Website for **RE-DEFINE**, the consultancy brand of **Mehnaz Majeed**, an organizational
growth catalyst and Learning & Development (L&D) strategist based in Karachi, Pakistan.
The site presents corporate training, organizational development, leadership development,
professional coaching and digital-transformation/change consulting services to Pakistani
and international corporate clients, professionals and institutions.

**Tagline:** Performance Through Reinvention

The project includes a public website with a backend-backed program catalogue, lead-capture
forms (contact, trainer and institute registration) and private, unlinked admin and institute
panels for managing submissions and programs.

> **Status:** Implementation is complete. MySQL/MariaDB through Prisma is the only runtime
> data store; final database, local-development, deployment and operations documentation is
> listed below.

## Historical repository layout (pre-split)

Monorepo layout (see `PROJECT_BLUEPRINT.md` §4):

```
redefine/
├─ PROJECT_BLUEPRINT.md       # Source of truth for architecture and phases
├─ README.md
├─ .env.production.example    # Committed placeholders only; split per app on the host
├─ docs/
│  ├─ DATABASE.md             # Final SQL schema reference
│  ├─ DATABASE_OPERATIONS.md  # Backup, restore, monitoring and local reset
│  ├─ DECISIONS.md            # Decisions, open questions, data retention
│  ├─ DEPLOYMENT.md           # General production deployment
│  ├─ DEPLOYMENT_CPANEL.md    # cPanel-specific host steps and open checks
│  ├─ LOCAL_DEVELOPMENT.md    # Local MySQL/MariaDB setup
│  ├─ RUNBOOK.md              # Routine operations and incidents
│  └─ source/                 # Original source assets (requirement DOCX, logo)
├─ .gitignore  .editorconfig  .nvmrc
├─ frontend/                  # Next.js (App Router)
└─ backend/                   # NestJS REST API
```

- `frontend/` — Next.js (App Router, TypeScript, Tailwind CSS). Public pages are statically
  generated from local TypeScript data; `/admin` is client-rendered and not publicly linked.
- `backend/` — NestJS REST API under `/api/v1`, backed by MySQL/MariaDB through Prisma.
  `DATABASE_URL` is required; the SQL base tables are `admins`,
  `trainer_applications`, `trainer_application_skills`, `institute_applications`,
  `contact_messages`, `programs`, `categories`, `locations` and `program_images`.
  Internal numeric SQL IDs are serialized as strings in the HTTP API.

## Historical prerequisites and phase workflow

- **Git**
- **Node.js LTS** — use the major version in `.nvmrc` (Node 26); `nvm use` or equivalent
- **npm** (ships with Node.js)
- **MySQL/MariaDB** database for backend runtime data (local containers via `docker-compose.db.yml`)
- **OpenCode** (or another coding agent) to implement the phases

Work **phase by phase** using `PROJECT_BLUEPRINT.md`. Do not start Phase N+1 until Phase N
meets its acceptance criteria.

1. Read `PROJECT_BLUEPRINT.md` completely, especially the architecture (§3–§12) and the
   phase definitions (§13).
2. Implement only the current phase. Do not build future-phase features.
3. Run the verification commands listed for that phase and fix any errors caused by the changes.
4. Commit each phase separately using `phase-NN: <summary>`.
5. Record any owner-approved deviation in `docs/DECISIONS.md`.
6. Never invent business facts. `Website_Requirement.docx` in `docs/source/` is the source of
   truth for business content; unresolved content questions are listed in `docs/DECISIONS.md`.

## Documentation

- `PROJECT_BLUEPRINT.md` — requirements, architecture, data model, API contracts, design
  system and the phase plan, with a final M12 amendment.
- `docs/DECISIONS.md` — architectural decisions, unresolved owner questions (Q-01–Q-26)
  and the data-retention policy.
- `docs/DATABASE.md` — final SQL-only schema, migrations, engine/client settings and testing.
- `docs/LOCAL_DEVELOPMENT.md` — local SQL containers, environment files and migrations.
- `docs/DATABASE_OPERATIONS.md` — backups, restore, monitoring and guarded local reset.
- `docs/DEPLOYMENT.md` — general production deployment and launch gate.
- `docs/DEPLOYMENT_CPANEL.md` — cPanel steps; host-specific facts are marked to confirm.
- `docs/RUNBOOK.md` — routine operations, incident response and secret rotation.
