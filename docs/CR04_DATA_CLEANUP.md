# CR-04 Program Data Cleanup (historical)

**Historical note:** This file records the pre-split/combined-project state or phase evidence. Paths, counts and commands referring to `frontend/` or `backend/` are retained only as historical context and are not current setup instructions for this backend-only repository.

> **M10 status:** This document records the original CR-04 proposal and its
> legacy document-store tooling. The `programs:inventory`, `programs:backup`,
> `programs:wipe` and `programs:restore` npm scripts were removed in M10, together
> with their source files and specs. The commands below are **not runnable** against
> the current SQL-only codebase and must not be attempted against any database.
> Old data from the retired store was discarded at cutover. Live SQL images are
> covered by provider backups; local cleanup uses the guarded `db:reset:dev` and
> regression helpers described in `docs/DATABASE.md`.

This document describes the **planned** program-data cleanup tooling for CR-04. It is documentation and tooling only. **No destructive command has been run as part of this phase.**

## Scope and safety

- Scripts default to **dry-run**. No write happens unless you explicitly pass `--apply`.
- Never run `--apply`, `drop`, `deleteMany`, or any write against a real database without explicit owner approval.
- Use the development database only for approved runs. **Never contact or modify production.**
- The wipe/restore tools operate only on program data collections listed below. They do **not** touch admins, institutes/institute applications, trainer applications, contact messages, categories, or locations.

## Exact deletion scope

### Database collections (approved scope per `docs/audit/CR04_AUDIT.md` section M)

| Collection | Action | Notes |
|---|---|---|
| `programs` | Deleted by wipe tool (only with guards) | Development `redefine_dev` had **1 document** at audit time: `hbl-program-c9awar` (`source: institute`, `status: approved`, `isPublished: true`, institute `6afef82a13397271193a419b`). Owner decision required before treating it as disposable. |
| `program_images` | Deleted by wipe tool only if the collection exists | Not present in the CR-04 audit inventory; tool handles it if created later. |

### Collections that must never be touched

- `admins`
- `trainer_applications`
- `institute_applications` (and legacy `business_applications` — do not touch)
- `contact_messages`
- `categories`
- `locations`

### Frontend files to be removed in Phase 9 (proposal from audit section M, not executed)

These static program files are **not removed in Phase 4**. They are listed here as the Phase 9 deletion scope proposal:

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

`frontend/public/images/programs/.gitkeep` is not proposed for deletion if the folder is retained.

## Tools (historical, removed in M10)

The following commands are preserved only as a historical record. The scripts
and npm entries no longer exist. They previously ran from `backend/` against the
retired document store; no legacy connection or database-name variables are part
of the current configuration (`DATABASE_URL` is the only required database setting).

### Inventory (read-only)

```bash
npm run programs:inventory
```

Prints program counts by `source`, `status`, and `institute`, and whether program image data/collection exists. Prints no sensitive data.

### Backup

```bash
npm run programs:backup
```

- Writes a timestamped JSON backup to `backend/migration-backups/` (gitignored).
- Backs up `programs` documents and `program_images` metadata/documents if that collection exists.
- Verifies the backup file document count equals the collection count before reporting success.
- Prints backup path and counts.

### Wipe (dry-run by default)

```bash
# Dry run - prints exactly which collection(s) and how many documents would be deleted
npm run programs:wipe

# Actual wipe - requires ALL guards
npm run programs:wipe -- --apply --confirm=<N>
```

Guards required for `--apply`:

1. `--apply`
2. `--confirm=<N>` where `<N>` exactly equals the current `programs` collection count
3. A backup file in `backend/migration-backups/` created within the last 24 hours whose programs count matches the current `programs` count

Behavior:

- Deletes **only** documents in `programs` and `program_images` (if `program_images` exists).
- Never touches admins, institute applications, trainer applications, contact messages, categories, or locations.
- Idempotent: a second run after successful wipe deletes nothing (count becomes 0; rerun requires `--confirm=0` and a matching fresh backup).

## Warning

**Institute-created programs will also be deleted.** The wipe scope is the `programs` collection (and `program_images` if present), regardless of `source`. This includes admin-created and institute-created programs. Review inventory and backup before any approved apply.

## Operating order

1. **Inventory** - run `npm run programs:inventory` and review counts/sources.
2. **Backup** - run `npm run programs:backup`; confirm the printed path and verified count.
3. **Review wipe dry-run** - run `npm run programs:wipe`; confirm it reports only `programs` (and `program_images` if present) with expected counts.
4. **Apply wipe (owner-approved only)** - run `npm run programs:wipe -- --apply --confirm=<N>` where `<N>` is the current programs count from inventory/dry-run.
5. **Verify** - run `npm run programs:inventory` again; confirm `programs` count is 0 and other collections were not affected. Run application smoke checks as appropriate.

## Recovery procedure

### Restore (dry-run by default)

```bash
# Dry run
npm run programs:restore -- --file=<backup.json>

# Apply restore
npm run programs:restore -- --file=<backup.json> --apply
```

Restore behavior:

- Reads the backup JSON created by `programs:backup`.
- Dry-run reports how many documents would be inserted/skipped.
- With `--apply`, re-inserts documents with their **original `_id`**.
- Skips ids that already exist; **never overwrites** existing documents.
- Restores `program_images` only if present in the backup.

### Recovery steps

1. Locate the backup JSON in `backend/migration-backups/` (or the path printed by backup).
2. Run restore dry-run with `--file=<backup.json>` and review inserted/skipped counts.
3. Run restore with `--apply` only after owner approval.
4. Run `npm run programs:inventory` to verify restored counts.
5. If partial data already exists, restore is safe because it skips existing ids and does not overwrite; review skipped counts carefully.

## Verification status

- Phase 4 adds tooling/docs/tests only.
- No destructive command or `--apply` was run by the agent.
- Backend lint/typecheck/tests/build should be run for this phase; report pre-existing lint toolchain failures if the known `tsgolint.exe` issue recurs.
