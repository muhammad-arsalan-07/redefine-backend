import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { ApplicationStatus } from '../src/common/constants/status.js';
import {
  ProgramSource,
  ProgramStatus,
} from '../src/programs/programs.constants.js';
import {
  SQL_PROGRAM_MODEL,
  type SqlProgramTestModel,
  type SqlProgramTestDocument,
} from './support/sql-program-model.js';
import {
  SQL_CATEGORY_MODEL,
  SQL_LOCATION_MODEL,
  type SqlCategoryTestModel,
  type SqlLocationTestModel,
} from './support/sql-reference-model.js';
import { createTestApp } from './support/create-test-app.js';
import { fixtureToken } from './support/ids.js';
import { SQL_ADMIN_MODEL, type SqlAdminTestModel } from './support/sql-admin-model.js';
import {
  SQL_INSTITUTE_MODEL,
  type SqlInstituteTestDocument,
  type SqlInstituteTestModel,
} from './support/sql-institute-model.js';

const CACHE_CONTROL = 'public, s-maxage=60, stale-while-revalidate=300';

const PUBLIC_FIELDS = [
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

interface SeededProgram {
  id: string;
  slug: string;
}

let fixtureCategoryId: string;
let fixtureLocationId: string;
let secondCategoryId: string;
let karachiLocationId: string;

function dateInDays(days: number): Date {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

function programBody(overrides: Record<string, unknown> = {}) {
  return {
    title: 'Leadership Foundations Workshop',
    slug: `public-${fixtureToken()}`,
    category: fixtureCategoryId,
    description:
      'A practical leadership development workshop for junior and mid-level managers across corporate teams.',
    shortDescription: 'A practical leadership development workshop.',
    startDate: dateInDays(7),
    startTime: '09:30',
    location: fixtureLocationId,
    totalSeats: 40,
    totalDays: 2,
    price: 45000,
    currency: 'PKR',
    source: ProgramSource.Admin,
    status: ProgramStatus.Approved,
    isPublished: true,
    ...overrides,
  };
}

function stableError(body: Record<string, unknown>) {
  return {
    success: body.success,
    statusCode: body.statusCode,
    error: body.error,
    message: body.message,
  };
}

describe('Public programs (e2e)', () => {
  let app: NestExpressApplication | undefined;
  let programModel: SqlProgramTestModel;
  let categoryModel: SqlCategoryTestModel;
  let locationModel: SqlLocationTestModel;
  let instituteModel: SqlInstituteTestModel;
  let adminModel: SqlAdminTestModel;
  let ipCounter = 0;

  function nextIp(): string {
    ipCounter += 1;
    return `10.97.${Math.floor(ipCounter / 250) % 250}.${(ipCounter % 250) + 1}`;
  }

  function get(path: string, query?: Record<string, unknown>) {
    let test = request(app!.getHttpServer())
      .get(`/api/v1${path}`)
      .set('X-Forwarded-For', nextIp());

    if (query) {
      test = test.query(query as Record<string, string>);
    }

    return test;
  }

  async function seedProgram(
    overrides: Record<string, unknown> = {},
  ): Promise<SeededProgram> {
    const values = programBody(overrides);
    const program = (await programModel.create(
      values as never,
    )) as SqlProgramTestDocument;

    return { id: program._id.toString(), slug: program.slug };
  }

  async function seedInstitute(
    overrides: Record<string, unknown> = {},
  ): Promise<SqlInstituteTestDocument> {
    return instituteModel.create({
      companyName: 'Approved Industries Ltd',
      contactPersonName: 'Institute Contact',
      email: `public-${fixtureToken()}@example.com`,
      phone: '+92 21 00000000',
      industry: 'Manufacturing',
      requirements:
        'We need leadership training for 200 staff across multiple departments.',
      consentAccepted: true,
      status: ApplicationStatus.Approved,
      isActive: true,
      passwordHash: 'super-secret-institute-hash',
      ...overrides,
    });
  }

  async function expectVisible(program: SeededProgram): Promise<void> {
    const list = await get('/programs').expect(200);
    expect(list.headers['cache-control']).toBe(CACHE_CONTROL);
    expect(list.body.data.map((item: { id: string }) => item.id)).toContain(
      program.id,
    );

    const detail = await get(`/programs/${program.slug}`).expect(200);
    expect(detail.headers['cache-control']).toBe(CACHE_CONTROL);
    expect(detail.body.data.id).toBe(program.id);
  }

  async function expectHidden(slug: string): Promise<void> {
    const list = await get('/programs').expect(200);
    expect(list.body.data).toEqual([]);
    await get(`/programs/${slug}`).expect(404);
  }

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-only-jwt-secret-at-least-32-chars';
    process.env.INSTITUTE_JWT_SECRET =
      'test-only-institute-jwt-secret-at-least-32-chars';
    process.env.JWT_EXPIRES_IN = '8h';
    process.env.COOKIE_SECURE = 'false';
    process.env.FRONTEND_ORIGINS = 'http://localhost:3000';
    process.env.TRUST_PROXY_HOPS = '1';

    app = await createTestApp();
    programModel = app.get<SqlProgramTestModel>(SQL_PROGRAM_MODEL);
    categoryModel = app.get<SqlCategoryTestModel>(SQL_CATEGORY_MODEL);
    locationModel = app.get<SqlLocationTestModel>(SQL_LOCATION_MODEL);
    instituteModel = app.get<SqlInstituteTestModel>(SQL_INSTITUTE_MODEL);
    adminModel = app.get<SqlAdminTestModel>(SQL_ADMIN_MODEL);
  }, 120_000);

  afterAll(async () => {
    await app?.close();
  }, 30_000);

  beforeEach(async () => {
    await programModel.deleteMany({});
    await categoryModel.deleteMany({});
    await locationModel.deleteMany({});
    await instituteModel.deleteMany({});
    await adminModel.deleteMany({});

    const [category, location, secondCategory, karachi] = await Promise.all([
      categoryModel.create({ name: 'Open Enrollment', nameKey: 'open enrollment', slug: 'open-enrollment' }),
      locationModel.create({ name: 'Lahore', nameKey: 'lahore', slug: 'lahore' }),
      categoryModel.create({ name: 'Customized Corporate Training', nameKey: 'customized corporate training', slug: 'customized-corporate-training' }),
      locationModel.create({ name: 'Karachi', nameKey: 'karachi', slug: 'karachi' }),
    ]);
    fixtureCategoryId = category.id;
    fixtureLocationId = location.id;
    secondCategoryId = secondCategory.id;
    karachiLocationId = karachi.id;
  });

  describe('GET /api/v1/programs', () => {
    it('returns only approved, published programs of eligible owners', async () => {
      const eligible = await seedInstitute();
      const suspended = await seedInstitute({ isActive: false });
      const unapproved = await seedInstitute({
        status: ApplicationStatus.Pending,
      });

      await seedProgram({ status: ProgramStatus.Pending });
      await seedProgram({ status: ProgramStatus.Rejected });
      await seedProgram({ isPublished: false });
      const instituteProgram = await seedProgram({
        source: ProgramSource.Institute,
        institute: eligible._id,
        startDate: dateInDays(4),
      });
      await seedProgram({
        source: ProgramSource.Institute,
        institute: suspended._id,
      });
      await seedProgram({
        source: ProgramSource.Institute,
        institute: unapproved._id,
      });
      // SQL FKs forbid a dangling owner id. An institute-sourced program with
      // no resolved owner is still hidden, preserving the orphan-owner case.
      await seedProgram({ source: ProgramSource.Institute });
      const adminProgram = await seedProgram({ startDate: dateInDays(8) });

      const response = await get('/programs').expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.meta).toBeUndefined();
      expect(response.headers['cache-control']).toBe(CACHE_CONTROL);
      expect(response.body.data.map((item: { id: string }) => item.id)).toEqual([
        instituteProgram.id,
        adminProgram.id,
      ]);
    });

    it('sorts by startDate ascending then title', async () => {
      const sharedDate = dateInDays(3);
      const later = await seedProgram({ startDate: dateInDays(9) });
      const beta = await seedProgram({
        title: 'Beta Workshop',
        startDate: sharedDate,
      });
      const alpha = await seedProgram({
        title: 'Alpha Workshop',
        startDate: sharedDate,
      });

      const response = await get('/programs').expect(200);

      expect(response.body.data.map((item: { id: string }) => item.id)).toEqual([
        alpha.id,
        beta.id,
        later.id,
      ]);
    });

    it('caps the public feed at 500 items', async () => {
      const base = Date.now();
      const docs = Array.from({ length: 501 }, (_, index) =>
        programBody({
          slug: `cap-${index}-${fixtureToken()}`,
          title: `Program ${String(index).padStart(3, '0')}`,
          startDate: new Date(base + index * 24 * 60 * 60 * 1000),
        }),
      );
      const inserted = await programModel.insertMany(docs);

      const response = await get('/programs').expect(200);

      expect(response.body.data).toHaveLength(500);
      expect(response.body.data[0].id).toBe(inserted[0]._id.toString());
      expect(response.body.data[499].id).toBe(inserted[499]._id.toString());
      expect(
        response.body.data.some((item: { id: string }) =>
          inserted
            .slice(500)
            .some((excluded) => item.id === excluded._id.toString()),
        ),
      ).toBe(false);
    }, 60_000);

    it('keeps admin-source programs visible regardless of institute state', async () => {
      const deadInstitute = await seedInstitute({
        status: ApplicationStatus.Rejected,
        isActive: false,
      });
      const adminProgram = await seedProgram({ institute: deadInstitute._id });

      const response = await get('/programs').expect(200);
      expect(response.body.data.map((item: { id: string }) => item.id)).toEqual([
        adminProgram.id,
      ]);
      await get(`/programs/${adminProgram.slug}`).expect(200);
    });

    it('filters by category slug, escaped title search and location slug', async () => {
      const leadership = await seedProgram({
        title: 'Leadership (Core) Foundations',
        location: fixtureLocationId,
        category: fixtureCategoryId,
      });
      await seedProgram({
        title: 'Project Management Basics',
        location: karachiLocationId,
        category: secondCategoryId,
      });

      const byCategory = await get('/programs', {
        category: 'open-enrollment',
      }).expect(200);
      expect(
        byCategory.body.data.map((item: { id: string }) => item.id),
      ).toEqual([leadership.id]);

      const unknownCategory = await get('/programs', { category: 'unknown-slug' }).expect(200);
      expect(unknownCategory.body.data).toEqual([]);

      const bySearch = await get('/programs', {
        search: 'Leadership (Core)',
      }).expect(200);
      expect(bySearch.body.data.map((item: { id: string }) => item.id)).toEqual([
        leadership.id,
      ]);
      const regexSearch = await get('/programs', { search: '.*' }).expect(200);
      expect(regexSearch.body.data).toEqual([]);

      const byLocation = await get('/programs', { location: 'lahore' }).expect(200);
      expect(
        byLocation.body.data.map((item: { id: string }) => item.id),
      ).toEqual([leadership.id]);

      const unknownLocation = await get('/programs', { location: 'unknown-slug' }).expect(200);
      expect(unknownLocation.body.data).toEqual([]);

      await get('/programs', { location: '.*' }).expect(422);
      await get('/programs', { category: 'Bad Slug!' }).expect(422);
    });

    it.each(['search', 'location'])(
      'rejects a NoSQL payload in %s without exposing the catalogue',
      async (field) => {
        await seedProgram();

        const response = await get('/programs', {
          [field]: { $ne: null },
        });

        expect([400, 422]).toContain(response.status);
        expect(response.body.success).toBe(false);
        expect(response.body.data).toBeUndefined();
      },
    );

    it('uses the global default throttle', async () => {
      const ip = '10.199.77.7';
      const statuses: number[] = [];

      for (let index = 0; index < 101; index += 1) {
        const response = await request(app!.getHttpServer())
          .get('/api/v1/programs')
          .set('X-Forwarded-For', ip);
        statuses.push(response.status);
      }

      expect(statuses.filter((status) => status === 200)).toHaveLength(100);
      expect(statuses[100]).toBe(429);
    });

    it('adds the public cache header to no other program route', async () => {
      const admin = await get('/admin/programs').expect(401);
      const institute = await get('/institute/programs').expect(401);

      expect(admin.headers['cache-control']).not.toBe(CACHE_CONTROL);
      expect(institute.headers['cache-control']).not.toBe(CACHE_CONTROL);
    });
  });

  describe('GET /api/v1/programs/:slug', () => {
    it('returns visible admin and institute programs', async () => {
      const institute = await seedInstitute();
      const instituteProgram = await seedProgram({
        source: ProgramSource.Institute,
        institute: institute._id,
      });
      const adminProgram = await seedProgram();

      await expectVisible(instituteProgram);
      await expectVisible(adminProgram);
    });

    it('returns the same 404 for every hidden case and a missing slug', async () => {
      const eligible = await seedInstitute();
      const suspended = await seedInstitute({ isActive: false });
      const unapproved = await seedInstitute({
        status: ApplicationStatus.Rejected,
      });

      const hidden = [
        await seedProgram({ status: ProgramStatus.Pending }),
        await seedProgram({ status: ProgramStatus.Rejected }),
        await seedProgram({ isPublished: false }),
        await seedProgram({
          source: ProgramSource.Institute,
          institute: suspended._id,
        }),
        await seedProgram({
          source: ProgramSource.Institute,
          institute: unapproved._id,
        }),
        await seedProgram({
          source: ProgramSource.Institute,
          institute: eligible._id,
          isPublished: false,
        }),
      ];

      const responses = [];
      for (const program of hidden) {
        responses.push(stableError((await get(`/programs/${program.slug}`).expect(404)).body));
      }
      responses.push(
        stableError((await get('/programs/no-such-program').expect(404)).body),
      );

      for (const response of responses) {
        expect(response).toEqual(responses[0]);
      }
      expect(responses[0]).toEqual({
        success: false,
        statusCode: 404,
        error: 'Not Found',
        message: 'Program not found',
      });
    });

    it('reacts immediately to institute suspension and re-approval', async () => {
      const institute = await seedInstitute();
      const program = await seedProgram({
        source: ProgramSource.Institute,
        institute: institute._id,
      });

      await expectVisible(program);

      await instituteModel.findByIdAndUpdate(institute._id, {
        isActive: false,
      });
      await expectHidden(program.slug);

      await instituteModel.findByIdAndUpdate(institute._id, {
        isActive: true,
      });
      await expectVisible(program);

      await instituteModel.findByIdAndUpdate(institute._id, {
        status: ApplicationStatus.Pending,
      });
      await expectHidden(program.slug);

      await instituteModel.findByIdAndUpdate(institute._id, {
        status: ApplicationStatus.Approved,
      });
      await expectVisible(program);
    });
  });

  describe('response whitelist', () => {
    it('exposes exactly the public fields on list and detail routes', async () => {
      const institute = await seedInstitute({
        companyName: 'Secret Institute Ltd',
        passwordHash: 'super-secret-institute-hash',
      });
      const reviewer = await adminModel.create({
        email: `reviewer-${fixtureToken()}@example.com`,
        name: 'Secret Reviewer',
        passwordHash: 'super-secret-admin-hash',
        isActive: true,
      });
      const program = await seedProgram({
        source: ProgramSource.Institute,
        institute: institute._id,
        reviewNote: 'internal review note',
        reviewedAt: new Date(),
        reviewedBy: String(reviewer.id),
      });

      for (const path of ['/programs', `/programs/${program.slug}`]) {
        const response = await get(path).expect(200);
        const items =
          path === '/programs' ? response.body.data : [response.body.data];

        for (const item of items) {
          expect(Object.keys(item).sort()).toEqual(PUBLIC_FIELDS);
          expect(item.category).toEqual(
            expect.objectContaining({ id: expect.any(String), name: expect.any(String), slug: expect.any(String) }),
          );
          expect(item.location).toEqual(
            expect.objectContaining({ id: expect.any(String), name: expect.any(String), slug: expect.any(String) }),
          );
          for (const field of [
            'institute',
            'instituteCompanyName',
            'status',
            'isPublished',
            'reviewNote',
            'reviewedAt',
            'reviewedBy',
            'createdAt',
            'updatedAt',
            'passwordHash',
            'email',
            'companyName',
          ]) {
            expect(item).not.toHaveProperty(field);
          }
        }

        const json = JSON.stringify(response.body);
        expect(json).not.toContain('internal review note');
        expect(json).not.toContain('Secret Institute Ltd');
        expect(json).not.toContain('super-secret-institute-hash');
        expect(json).not.toContain(institute.email);
      }
    });
  });

  describe('GET /api/v1/programs/filter-options', () => {
    it('returns only categories/locations used by publicly visible programs', async () => {
      await seedInstitute();
      const suspended = await seedInstitute({ isActive: false });
      const unapproved = await seedInstitute({ status: ApplicationStatus.Pending });

      const hiddenCategory = await categoryModel.create({ name: 'Hidden Cat', nameKey: 'hidden cat', slug: 'hidden-cat' });
      const hiddenLocation = await locationModel.create({ name: 'Hidden Loc', nameKey: 'hidden loc', slug: 'hidden-loc' });

      await seedProgram({}); // visible admin, uses fixtureCategoryId/fixtureLocationId

      await seedProgram({ status: ProgramStatus.Pending, category: hiddenCategory.id, location: hiddenLocation.id });
      await seedProgram({ status: ProgramStatus.Rejected, category: hiddenCategory.id, location: hiddenLocation.id });
      await seedProgram({ isPublished: false, category: hiddenCategory.id, location: hiddenLocation.id });
      await seedProgram({ source: ProgramSource.Institute, institute: suspended._id, category: hiddenCategory.id, location: hiddenLocation.id });
      await seedProgram({ source: ProgramSource.Institute, institute: unapproved._id, category: hiddenCategory.id, location: hiddenLocation.id });

      const response = await get('/programs/filter-options').expect(200);
      expect(response.headers['cache-control']).toBe(CACHE_CONTROL);
      expect(response.body.data.categories).toEqual([
        { id: fixtureCategoryId.toString(), name: 'Open Enrollment', slug: 'open-enrollment' },
      ]);
      expect(response.body.data.locations).toEqual([
        { id: fixtureLocationId.toString(), name: 'Lahore', slug: 'lahore' },
      ]);
    });
  });

  it('hides programs with unresolvable reference filters or hidden detail cases', async () => {
    const visible = await seedProgram({});
    const hiddenCategory = await seedProgram({ category: secondCategoryId });
    const hiddenLocation = await seedProgram({ location: karachiLocationId });
    await programModel.findByIdAndUpdate(hiddenCategory.id, {
      status: ProgramStatus.Pending,
    });
    await programModel.findByIdAndUpdate(hiddenLocation.id, {
      isPublished: false,
    });

    for (const query of [
      { category: 'missing-category' },
      { location: 'missing-location' },
    ]) {
      const filtered = await get('/programs', query).expect(200);
      expect(filtered.body.data).toEqual([]);
    }

    const list = await get('/programs').expect(200);
    const ids = list.body.data.map((item: { id: string }) => item.id);
    expect(ids).toEqual([visible.id]);

    await get(`/programs/${hiddenCategory.slug}`).expect(404);
    await get(`/programs/${hiddenLocation.slug}`).expect(404);
  });
});
