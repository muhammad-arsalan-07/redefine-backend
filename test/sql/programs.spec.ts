import 'dotenv/config';
import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { randomBytes } from 'node:crypto';
import { DashboardService } from '../../src/admin/dashboard/dashboard.service.js';
import { ApplicationStatus } from '../../src/common/constants/status.js';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import type { ProgramImageStorage } from '../../src/programs/image-storage/program-image-storage.js';
import { CreateAdminProgramDto } from '../../src/programs/dto/create-admin-program.dto.js';
import { CreateProgramDto } from '../../src/programs/dto/create-program.dto.js';
import { PublishProgramDto } from '../../src/programs/dto/publish-program.dto.js';
import { ReviewProgramDto } from '../../src/programs/dto/review-program.dto.js';
import { UpdateAdminProgramDto } from '../../src/programs/dto/update-admin-program.dto.js';
import { UpdateProgramDto } from '../../src/programs/dto/update-program.dto.js';
import {
  ProgramSource,
  ProgramStatus,
  PUBLIC_PROGRAMS_MAX_ITEMS,
} from '../../src/programs/programs.constants.js';
import { ProgramReferencesService } from '../../src/programs/program-references.service.js';
import { ProgramsService } from '../../src/programs/programs.service.js';
import type { PrismaService } from '../../src/prisma/prisma.service.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createSqlTestDatabase,
  sqlAdminTargets,
  type SqlTestDatabase,
} from '../support/sql-test-db.js';

const DEFAULT_SHA = '0123456789abcdef0123456789abcdef';

const PUBLIC_KEYS = [
  'id',
  'slug',
  'title',
  'category',
  'description',
  'shortDescription',
  'startDate',
  'startTime',
  'location',
  'totalSeats',
  'totalDays',
  'price',
  'currency',
  'source',
  'imageUrl',
].sort();

function createClient(url: string): PrismaClient {
  const parsed = new URL(url);
  return new PrismaClient({
    adapter: new PrismaMariaDb({
      host: parsed.hostname,
      port: Number.parseInt(parsed.port || '3306', 10),
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database: decodeURIComponent(parsed.pathname.slice(1)),
      connectionLimit: 2,
      allowPublicKeyRetrieval: true,
      timezone: 'Z',
    }),
  });
}

function dateInDays(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

interface Refs {
  categoryId: number;
  locationId: number;
}

function programBody(refs: Refs, overrides: Record<string, unknown> = {}) {
  return {
    title: 'Leadership Foundations Workshop',
    categoryId: String(refs.categoryId),
    description:
      'A practical leadership development workshop for junior and mid-level managers across corporate teams.',
    startDate: dateInDays(7),
    startTime: '09:30',
    locationId: String(refs.locationId),
    totalSeats: 40,
    totalDays: 2,
    price: 45000,
    ...overrides,
  };
}

function sqlProgramData(refs: Refs, overrides: Record<string, unknown> = {}) {
  return {
    title: 'SQL Program',
    slug: `sql-program-${randomBytes(6).toString('hex')}`,
    categoryId: refs.categoryId,
    description: 'A long enough description for a direct SQL program row.',
    shortDescription: 'Short SQL description',
    startDate: new Date(`${dateInDays(7)}T00:00:00.000Z`),
    startTime: '09:30',
    locationId: refs.locationId,
    totalSeats: 40,
    totalDays: 2,
    price: 45000,
    source: ProgramSource.Admin,
    status: ProgramStatus.Approved,
    isPublished: true,
    ...overrides,
  };
}

async function seedRefs(prisma: PrismaClient): Promise<Refs> {
  const suffix = randomBytes(4).toString('hex');
  const category = await prisma.category.create({
    data: {
      name: `SQL Category ${suffix}`,
      nameKey: `sql category ${suffix}`,
      slug: `sql-category-${suffix}`,
    },
  });
  const location = await prisma.location.create({
    data: {
      name: `SQL Location ${suffix}`,
      nameKey: `sql location ${suffix}`,
      slug: `sql-location-${suffix}`,
    },
  });
  return { categoryId: category.id, locationId: location.id };
}

async function seedInstitute(
  prisma: PrismaClient,
  overrides: Record<string, unknown> = {},
) {
  const suffix = randomBytes(4).toString('hex');
  return prisma.instituteApplication.create({
    data: {
      companyName: `SQL Institute ${suffix}`,
      companyNameKey: `sql institute ${suffix}`,
      contactPersonName: 'SQL Contact',
      email: `sql-institute-${suffix}@example.com`,
      phone: '+92 21 00000000',
      industry: 'Manufacturing',
      requirements:
        'We need leadership training for 200 staff across multiple departments.',
      consentAccepted: true,
      status: ApplicationStatus.Approved,
      isActive: true,
      ...overrides,
    },
  });
}

async function seedAdmin(prisma: PrismaClient) {
  const suffix = randomBytes(4).toString('hex');
  return prisma.admin.create({
    data: {
      email: `sql-reviewer-${suffix}@example.com`,
      name: 'SQL Reviewer',
      passwordHash: 'test-only-hash',
    },
  });
}

function createImageStore() {
  return {
    save: vi.fn(async () => ({ programId: 'stub', sha256: DEFAULT_SHA })),
    get: vi.fn(async () => null),
    getMeta: vi.fn(async () => null),
    getMetas: vi.fn(async () => new Map<string, unknown>()),
    versionHashes: vi.fn(async () => new Map<string, string>()),
    remove: vi.fn(async (_programId: string) => undefined),
  };
}

type ImageStore = ReturnType<typeof createImageStore>;

describe.each(sqlAdminTargets())('SQL programs on $label', (target) => {
  let database: SqlTestDatabase;
  let prisma: PrismaClient;
  let programs: ProgramsService;
  let references: ProgramReferencesService;
  let dashboard: DashboardService;
  let imageStore: ImageStore;

  beforeAll(async () => {
    database = await createSqlTestDatabase(target.url, target.label);
    prisma = createClient(database.url);
    const servicePrisma = prisma as unknown as PrismaService;
    references = new ProgramReferencesService(servicePrisma);
    dashboard = new DashboardService(servicePrisma);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await database?.cleanup();
  });

  beforeEach(async () => {
    await prisma.programImage.deleteMany();
    await prisma.program.deleteMany();
    await prisma.category.deleteMany();
    await prisma.location.deleteMany();
    await prisma.instituteApplication.deleteMany();
    await prisma.admin.deleteMany();

    imageStore = createImageStore();
    programs = new ProgramsService(
      prisma as unknown as PrismaService,
      references,
      imageStore as unknown as ProgramImageStorage,
    );
  });

  it('creates pending, unpublished institute programs with generated fields', async () => {
    const refs = await seedRefs(prisma);
    const owner = await seedInstitute(prisma);
    const dto = Object.assign(
      new CreateProgramDto(),
      programBody(refs, { title: 'Team Leadership Lab' }),
    );

    const created = await programs.create(dto, String(owner.id));

    expect(created).toMatchObject({
      id: expect.stringMatching(/^\d+$/),
      title: 'Team Leadership Lab',
      status: ProgramStatus.Pending,
      isPublished: false,
      source: ProgramSource.Institute,
      institute: String(owner.id),
      currency: 'PKR',
      price: 45000,
      category: { id: String(refs.categoryId) },
      location: { id: String(refs.locationId) },
      imageUrl: null,
    });
    expect(created.slug).toMatch(/^team-leadership-lab-[a-z0-9]{6}$/);

    const saved = await prisma.program.findUniqueOrThrow({
      where: { id: Number(created.id) },
    });
    expect(saved.startDate.toISOString()).toBe(`${dto.startDate}T00:00:00.000Z`);
    expect(saved.reviewedById).toBeNull();
    expect(saved.isPublished).toBe(false);
  });

  it('rejects unknown numeric category and location references with 422', async () => {
    const refs = await seedRefs(prisma);
    const owner = await seedInstitute(prisma);

    await expect(
      programs.create(
        Object.assign(
          new CreateProgramDto(),
          programBody(refs, { categoryId: '999999995' }),
        ),
        String(owner.id),
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);

    await expect(
      programs.create(
        Object.assign(
          new CreateProgramDto(),
          programBody(refs, { locationId: '999999994' }),
        ),
        String(owner.id),
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(await prisma.program.count()).toBe(0);
  });

  it('creates approved, published admin programs and keeps ownership empty', async () => {
    const refs = await seedRefs(prisma);

    const created = await programs.adminCreate(
      Object.assign(
        new CreateAdminProgramDto(),
        programBody(refs, { title: 'Past Admin Program', startDate: '2020-01-01' }),
      ),
    );

    expect(created).toMatchObject({
      id: expect.stringMatching(/^\d+$/),
      status: ProgramStatus.Approved,
      isPublished: true,
      source: ProgramSource.Admin,
      institute: null,
      price: 45000,
    });
    expect(created.slug).toMatch(/^past-admin-program-[a-z0-9]{6}$/);
  });

  it('reviews institute programs, preserves admin edits and resets approval on institute edits', async () => {
    const refs = await seedRefs(prisma);
    const owner = await seedInstitute(prisma);
    const reviewer = await seedAdmin(prisma);
    const created = await programs.create(
      Object.assign(new CreateProgramDto(), programBody(refs)),
      String(owner.id),
    );

    const approved = await programs.adminReview(
      created.id,
      Object.assign(new ReviewProgramDto(), {
        status: ProgramStatus.Approved,
        reviewNote: 'Meets standards',
      }),
      String(reviewer.id),
    );
    expect(approved).toMatchObject({
      status: ProgramStatus.Approved,
      isPublished: true,
      reviewNote: 'Meets standards',
      reviewedBy: String(reviewer.id),
    });
    expect(approved.reviewedAt).toBeInstanceOf(Date);

    const adminEdited = await programs.adminUpdate(
      created.id,
      Object.assign(new UpdateAdminProgramDto(), { title: 'Admin Retitle' }),
    );
    expect(adminEdited).toMatchObject({
      status: ProgramStatus.Approved,
      isPublished: true,
      institute: String(owner.id),
      title: 'Admin Retitle',
    });

    const instituteEdited = await programs.update(
      created.id,
      Object.assign(new UpdateProgramDto(), { title: 'Fresh Leadership Title' }),
      String(owner.id),
    );
    expect(instituteEdited).toMatchObject({
      status: ProgramStatus.Pending,
      isPublished: false,
      title: 'Fresh Leadership Title',
    });
    expect(instituteEdited.slug).toMatch(/^fresh-leadership-title-[a-z0-9]{6}$/);
    expect(instituteEdited.slug).not.toBe(adminEdited.slug);

    const rejected = await programs.adminReview(
      created.id,
      Object.assign(new ReviewProgramDto(), {
        status: ProgramStatus.Rejected,
        reviewNote: 'Needs work',
      }),
      String(reviewer.id),
    );
    expect(rejected).toMatchObject({ status: ProgramStatus.Rejected, isPublished: false });

    const afterRejectedEdit = await programs.update(
      created.id,
      Object.assign(new UpdateProgramDto(), { totalSeats: 55 }),
      String(owner.id),
    );
    expect(afterRejectedEdit).toMatchObject({
      status: ProgramStatus.Pending,
      isPublished: false,
      totalSeats: 55,
    });
  });

  it('enforces ownership on every institute program query', async () => {
    const refs = await seedRefs(prisma);
    const owner = await seedInstitute(prisma);
    const stranger = await seedInstitute(prisma);
    const created = await programs.create(
      Object.assign(new CreateProgramDto(), programBody(refs)),
      String(owner.id),
    );

    await expect(
      programs.findOne(created.id, String(stranger.id)),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      programs.update(
        created.id,
        Object.assign(new UpdateProgramDto(), { totalSeats: 12 }),
        String(stranger.id),
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      programs.remove(created.id, String(stranger.id)),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      programs.getProgramImageForInstitute(created.id, String(stranger.id)),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(await prisma.program.count()).toBe(1);
  });

  it('does not select the image binary in normal program queries', async () => {
    const refs = await seedRefs(prisma);
    const owner = await seedInstitute(prisma);
    const reviewer = await seedAdmin(prisma);
    const created = await programs.create(
      Object.assign(new CreateProgramDto(), programBody(refs)),
      String(owner.id),
    );
    await programs.adminReview(
      created.id,
      Object.assign(new ReviewProgramDto(), { status: ProgramStatus.Approved }),
      String(reviewer.id),
    );

    const findManySpy = vi.spyOn(prisma.program, 'findMany');
    const findUniqueSpy = vi.spyOn(prisma.program, 'findUnique');
    const findFirstSpy = vi.spyOn(prisma.program, 'findFirst');

    await programs.findAll({} as never, String(owner.id));
    await programs.adminFindAll({} as never);
    await programs.publicFindAll({} as never);
    await programs.findOne(created.id, String(owner.id));
    await programs.adminFindById(created.id);
    await programs.publicFindBySlug(created.slug);

    const assertNoBinaryColumn = (args: unknown) => {
      expect(args).toHaveProperty('select');
      expect(args).not.toHaveProperty('include');
      const select = (args as { select: Record<string, unknown> }).select;
      expect(select).not.toHaveProperty('image');
      expect(select).not.toHaveProperty('data');
    };
    for (const spy of [findManySpy, findUniqueSpy, findFirstSpy]) {
      expect(spy.mock.calls.length).toBeGreaterThan(0);
      for (const call of spy.mock.calls) {
        assertNoBinaryColumn(call[0]);
      }
    }
  });

  it('applies review and publication rules and hard-deletes through the image interface', async () => {
    const refs = await seedRefs(prisma);
    const owner = await seedInstitute(prisma);
    const reviewer = await seedAdmin(prisma);
    const pending = await programs.create(
      Object.assign(new CreateProgramDto(), programBody(refs)),
      String(owner.id),
    );
    const approved = await programs.adminReview(
      pending.id,
      Object.assign(new ReviewProgramDto(), { status: ProgramStatus.Approved }),
      String(reviewer.id),
    );

    await expect(
      programs.remove(approved.id, String(owner.id)),
    ).rejects.toBeInstanceOf(ConflictException);

    const unpublished = await programs.adminPublish(
      approved.id,
      Object.assign(new PublishProgramDto(), { isPublished: false }),
    );
    expect(unpublished.isPublished).toBe(false);
    await programs.adminPublish(
      approved.id,
      Object.assign(new PublishProgramDto(), { isPublished: true }),
    );

    await expect(
      programs.adminReview(
        (
          await programs.adminCreate(
            Object.assign(new CreateAdminProgramDto(), programBody(refs)),
          )
        ).id,
        Object.assign(new ReviewProgramDto(), { status: ProgramStatus.Approved }),
        String(reviewer.id),
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);

    const deletablePending = await programs.create(
      Object.assign(
        new CreateProgramDto(),
        programBody(refs, { title: 'Deletable Pending Program' }),
      ),
      String(owner.id),
    );
    await programs.remove(deletablePending.id, String(owner.id));
    expect(imageStore.remove).toHaveBeenCalledWith(deletablePending.id);
    expect(
      await prisma.program.findUnique({
        where: { id: Number(deletablePending.id) },
      }),
    ).toBeNull();

    const deletable = await programs.adminCreate(
      Object.assign(new CreateAdminProgramDto(), programBody(refs)),
    );
    await programs.adminRemove(deletable.id);
    expect(imageStore.remove).toHaveBeenCalledWith(deletable.id);
    expect(
      await prisma.program.findUnique({ where: { id: Number(deletable.id) } }),
    ).toBeNull();
  });

  it('publishes only approved programs owned by eligible institutes', async () => {
    const refs = await seedRefs(prisma);
    const reviewer = await seedAdmin(prisma);
    const activeOwner = await seedInstitute(prisma);
    const pendingOwner = await seedInstitute(prisma, {
      status: ApplicationStatus.Pending,
    });
    const inactiveOwner = await seedInstitute(prisma, { isActive: false });

    const adminProgram = await programs.adminCreate(
      Object.assign(
        new CreateAdminProgramDto(),
        programBody(refs, {
          title: 'Visible Admin Program',
          startDate: dateInDays(3),
        }),
      ),
    );
    const instituteProgram = await programs.create(
      Object.assign(
        new CreateProgramDto(),
        programBody(refs, {
          title: 'Visible Institute Program',
          startDate: dateInDays(1),
        }),
      ),
      String(activeOwner.id),
    );
    await programs.adminReview(
      instituteProgram.id,
      Object.assign(new ReviewProgramDto(), { status: ProgramStatus.Approved }),
      String(reviewer.id),
    );

    const unpublished = await programs.create(
      Object.assign(
        new CreateProgramDto(),
        programBody(refs, { title: 'Hidden Unpublished Program' }),
      ),
      String(activeOwner.id),
    );
    await programs.adminReview(
      unpublished.id,
      Object.assign(new ReviewProgramDto(), {
        status: ProgramStatus.Approved,
        isPublished: false,
      }),
      String(reviewer.id),
    );

    const hiddenPending = await programs.create(
      Object.assign(
        new CreateProgramDto(),
        programBody(refs, { title: 'Hidden Pending Program' }),
      ),
      String(activeOwner.id),
    );
    const hiddenPendingInstitute = await programs.create(
      Object.assign(
        new CreateProgramDto(),
        programBody(refs, { title: 'Hidden Pending Owner Program' }),
      ),
      String(pendingOwner.id),
    );
    await programs.adminReview(
      hiddenPendingInstitute.id,
      Object.assign(new ReviewProgramDto(), { status: ProgramStatus.Approved }),
      String(reviewer.id),
    );
    const hiddenInactiveInstitute = await programs.create(
      Object.assign(
        new CreateProgramDto(),
        programBody(refs, { title: 'Hidden Inactive Owner Program' }),
      ),
      String(inactiveOwner.id),
    );
    await programs.adminReview(
      hiddenInactiveInstitute.id,
      Object.assign(new ReviewProgramDto(), { status: ProgramStatus.Approved }),
      String(reviewer.id),
    );

    const visible = await programs.publicFindAll({} as never);
    expect(visible.map((item) => item.id)).toEqual([
      instituteProgram.id,
      adminProgram.id,
    ]);
    expect(Object.keys(visible[0]).sort()).toEqual(PUBLIC_KEYS);
    expect(visible[0].price).toBe(45000);
    expect(visible[0].category).toMatchObject({
      id: expect.stringMatching(/^\d+$/),
    });

    expect(await programs.publicFilterOptions()).toEqual({
      categories: [
        expect.objectContaining({ id: expect.stringMatching(/^\d+$/) }),
      ],
      locations: [
        expect.objectContaining({ id: expect.stringMatching(/^\d+$/) }),
      ],
    });
    await expect(
      programs.publicFindBySlug(hiddenPending.slug),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      programs.publicFindBySlug(hiddenPendingInstitute.slug),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      programs.publicFindBySlug(hiddenInactiveInstitute.slug),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('treats SQL LIKE wildcards in public search as literal characters', async () => {
    const refs = await seedRefs(prisma);
    const percent = await programs.adminCreate(
      Object.assign(
        new CreateAdminProgramDto(),
        programBody(refs, { title: '50% Off Workshop', startDate: dateInDays(2) }),
      ),
    );
    const underscore = await programs.adminCreate(
      Object.assign(
        new CreateAdminProgramDto(),
        programBody(refs, { title: 'Team_Building Lab', startDate: dateInDays(3) }),
      ),
    );
    await programs.adminCreate(
      Object.assign(
        new CreateAdminProgramDto(),
        programBody(refs, { title: '500 Off Workshop', startDate: dateInDays(4) }),
      ),
    );
    await programs.adminCreate(
      Object.assign(
        new CreateAdminProgramDto(),
        programBody(refs, { title: 'Team Building Lab', startDate: dateInDays(5) }),
      ),
    );

    expect((await programs.publicFindAll({ search: '%' } as never)).map((p) => p.id)).toEqual([
      percent.id,
    ]);
    expect((await programs.publicFindAll({ search: '_' } as never)).map((p) => p.id)).toEqual([
      underscore.id,
    ]);
  });

  it('caps the public feed at 500 items sorted by start date then title', async () => {
    const refs = await seedRefs(prisma);
    const base = Date.UTC(2030, 0, 1);
    await prisma.program.createMany({
      data: Array.from({ length: PUBLIC_PROGRAMS_MAX_ITEMS + 1 }, (_, index) =>
        sqlProgramData(refs, {
          title: `Program ${String(index).padStart(3, '0')}`,
          startDate: new Date(base + index * 24 * 60 * 60 * 1000),
        }),
      ),
    });

    const visible = await programs.publicFindAll({} as never);

    expect(visible).toHaveLength(PUBLIC_PROGRAMS_MAX_ITEMS);
    expect(visible[0].title).toBe('Program 000');
    expect(visible[visible.length - 1].title).toBe('Program 499');
  });

  it('counts program statuses from SQL for the dashboard', async () => {
    const refs = await seedRefs(prisma);
    const owner = await seedInstitute(prisma);
    await programs.create(
      Object.assign(new CreateProgramDto(), programBody(refs)),
      String(owner.id),
    );
    await programs.adminCreate(
      Object.assign(new CreateAdminProgramDto(), programBody(refs)),
    );
    await prisma.program.create({
      data: sqlProgramData(refs, { status: ProgramStatus.Rejected, isPublished: false }),
    });

    expect((await dashboard.getStats()).programs).toEqual({
      total: 3,
      pending: 1,
      approved: 1,
      rejected: 1,
    });
  });
});
