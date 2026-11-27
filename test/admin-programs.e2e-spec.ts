import type { NestExpressApplication } from '@nestjs/platform-express';
import argon2 from 'argon2';
import request from 'supertest';
import { ARGON2_OPTIONS } from '../src/auth/password-policy.js';
import { ApplicationStatus } from '../src/common/constants/status.js';
import { INSTITUTE_AUTH_COOKIE_NAME } from '../src/institute-auth/institute-auth.constants.js';
import {
  PROGRAM_PUBLISH_STATUS_MESSAGE,
  ProgramSource,
  ProgramStatus,
} from '../src/programs/programs.constants.js';
import {
  SQL_PROGRAM_MODEL,
  type SqlProgramTestModel,
} from './support/sql-program-model.js';
import { createTestApp, closeTestApp } from './support/create-test-app.js';
import {
  SQL_CATEGORY_MODEL,
  SQL_LOCATION_MODEL,
  type SqlCategoryTestModel,
  type SqlLocationTestModel,
} from './/support/sql-reference-model.js';
import { fixtureToken, nonexistentId } from './support/ids.js';
import { SQL_ADMIN_MODEL, type SqlAdminTestModel } from './support/sql-admin-model.js';
import {
  SQL_INSTITUTE_MODEL,
  type SqlInstituteTestDocument,
  type SqlInstituteTestModel,
} from './support/sql-institute-model.js';

interface RouteCase {
  method: 'get' | 'post' | 'patch' | 'delete';
  path: string;
  body?: unknown;
}

let fixtureCategoryId: string;
let fixtureLocationId: string;
let secondCategoryId: string;

function isoDate(daysFromToday: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + daysFromToday);
  return date.toISOString().slice(0, 10);
}

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    title: 'Leadership Foundations Workshop',
    categoryId: fixtureCategoryId,
    description:
      'A practical leadership development workshop for junior and mid-level managers across corporate teams.',
    startDate: isoDate(-7),
    startTime: '09:30',
    locationId: fixtureLocationId,
    totalSeats: 40,
    totalDays: 2,
    price: 45000,
    ...overrides,
  };
}

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*-[a-z0-9]{6}$/;

describe('Admin programs (e2e)', () => {
  let app: NestExpressApplication | undefined;
  let programModel: SqlProgramTestModel;
  let categoryModel: SqlCategoryTestModel;
  let locationModel: SqlLocationTestModel;
  let instituteModel: SqlInstituteTestModel;
  let adminModel: SqlAdminTestModel;
  let instituteA: SqlInstituteTestDocument;
  let instituteB: SqlInstituteTestDocument;
  let adminCookie: string;
  let instituteCookie: string;
  let adminId: string;
  let institutePasswordHash: string;
  let adminPasswordHash: string;
  let ipCounter = 0;

  const institutePassword = 'InstitutePass1!';
  const adminPassword = 'CorrectHorse9!';
  const otherId = nonexistentId('program');

  function nextIp(): string {
    ipCounter += 1;
    return `10.96.${Math.floor(ipCounter / 250) % 250}.${(ipCounter % 250) + 1}`;
  }

  function getCookie(response: request.Response, name: string): string {
    const setCookie = response.headers['set-cookie'] as
      string[] | string | undefined;
    const cookies = setCookie
      ? Array.isArray(setCookie)
        ? setCookie
        : [setCookie]
      : [];
    const cookie = cookies.find((entry) => entry.startsWith(`${name}=`));

    if (!cookie) {
      throw new Error(`Cookie ${name} missing from response`);
    }

    return cookie.split(';')[0];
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
    institutePasswordHash = await argon2.hash(
      institutePassword,
      ARGON2_OPTIONS,
    );
    adminPasswordHash = await argon2.hash(adminPassword, ARGON2_OPTIONS);
  }, 120_000);

  afterAll(async () => {
    await closeTestApp(app);
  }, 30_000);

  beforeEach(async () => {
    await programModel.deleteMany({});
    await categoryModel.deleteMany({});
    await locationModel.deleteMany({});
    await instituteModel.deleteMany({});
    await adminModel.deleteMany({});

    const [category, location, secondCategory] = await Promise.all([
      categoryModel.create({ name: 'Open Enrollment', nameKey: 'open enrollment', slug: 'open-enrollment' }),
      locationModel.create({ name: 'Lahore', nameKey: 'lahore', slug: 'lahore' }),
      categoryModel.create({ name: 'Customized Corporate Training', nameKey: 'customized corporate training', slug: 'customized-corporate-training' }),
    ]);
    fixtureCategoryId = category.id;
    fixtureLocationId = location.id;
    secondCategoryId = secondCategory.id;

    instituteA = await seedInstitute(
      'admin-programs-owner-a@example.com',
      'Approved Industries Ltd',
    );
    instituteB = await seedInstitute(
      'admin-programs-owner-b@example.com',
      'Other Approved Institute',
    );

    const login = await request(app!.getHttpServer())
      .post('/api/v1/institute/auth/login')
      .set('X-Forwarded-For', nextIp())
      .send({ email: instituteA.email, password: institutePassword })
      .expect(200);
    instituteCookie = getCookie(login, INSTITUTE_AUTH_COOKIE_NAME);

    const admin = await adminModel.create({
      email: 'admin-programs@example.com',
      name: 'Programs Admin',
      passwordHash: adminPasswordHash,
      isActive: true,
    });
    adminId = String(admin.id);
    adminCookie = await loginAdmin();
  });

  async function seedInstitute(
    email: string,
    companyName: string,
  ): Promise<SqlInstituteTestDocument> {
    return instituteModel.create({
      companyName,
      contactPersonName: 'Institute Contact',
      email,
      phone: '+92 21 00000000',
      industry: 'Manufacturing',
      requirements:
        'We need leadership training for 200 staff across multiple departments.',
      consentAccepted: true,
      status: ApplicationStatus.Approved,
      isActive: true,
      mustChangePassword: false,
      tokenVersion: 0,
      passwordHash: institutePasswordHash,
    });
  }

  async function loginAdmin(): Promise<string> {
    const response = await request(app!.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', nextIp())
      .send({ email: 'admin-programs@example.com', password: adminPassword })
      .expect(200);

    return getCookie(response, 'rd_admin_token');
  }

  function get(path: string, cookie?: string, query?: Record<string, string>) {
    const suffix = query ? `?${new URLSearchParams(query).toString()}` : '';
    let test = request(app!.getHttpServer())
      .get(`/api/v1${path}${suffix}`)
      .set('X-Forwarded-For', nextIp());

    if (cookie) {
      test = test.set('Cookie', cookie);
    }

    return test;
  }

  function post(path: string, cookie?: string, body?: unknown) {
    let test = request(app!.getHttpServer())
      .post(`/api/v1${path}`)
      .set('X-Forwarded-For', nextIp());

    if (cookie) {
      test = test.set('Cookie', cookie);
    }

    return test.send(body ?? {});
  }

  function patch(path: string, cookie?: string, body?: unknown) {
    let test = request(app!.getHttpServer())
      .patch(`/api/v1${path}`)
      .set('X-Forwarded-For', nextIp());

    if (cookie) {
      test = test.set('Cookie', cookie);
    }

    return test.send(body ?? {});
  }

  function remove(path: string, cookie?: string) {
    let test = request(app!.getHttpServer())
      .delete(`/api/v1${path}`)
      .set('X-Forwarded-For', nextIp());

    if (cookie) {
      test = test.set('Cookie', cookie);
    }

    return test;
  }

  function callRoute(route: RouteCase, cookie?: string) {
    if (route.method === 'get') {
      return get(route.path, cookie);
    }
    if (route.method === 'post') {
      return post(route.path, cookie, route.body);
    }
    if (route.method === 'patch') {
      return patch(route.path, cookie, route.body);
    }
    return remove(route.path, cookie);
  }

  async function createAdminProgram(
    overrides: Record<string, unknown> = {},
  ): Promise<string> {
    const response = await post(
      '/admin/programs',
      adminCookie,
      validBody(overrides),
    ).expect(201);

    return response.body.data.id as string;
  }

  async function seedProgram(
    overrides: Record<string, unknown> = {},
  ): Promise<string> {
    const values: Record<string, unknown> = {
      ...validBody(),
      slug: `seed-${fixtureToken()}`,
      shortDescription: 'Seeded program short description',
      currency: 'PKR',
      source: ProgramSource.Admin,
      status: ProgramStatus.Approved,
      isPublished: true,
      ...overrides,
    };

    if (values.category !== undefined) {
      delete values.categoryId;
    } else if (values.categoryId !== undefined) {
      values.category = values.categoryId;
      delete values.categoryId;
    }
    if (values.location !== undefined) {
      delete values.locationId;
    } else if (values.locationId !== undefined) {
      values.location = values.locationId;
      delete values.locationId;
    }
    if (typeof values.startDate === 'string') {
      values.startDate = new Date(values.startDate);
    }

    const program = await programModel.create(values);
    return program._id.toString();
  }

  function adminRoutes(): RouteCase[] {
    return [
      { method: 'get', path: '/admin/programs' },
      { method: 'get', path: `/admin/programs/${otherId}` },
      { method: 'post', path: '/admin/programs', body: validBody() },
      {
        method: 'patch',
        path: `/admin/programs/${otherId}`,
        body: { totalSeats: 20 },
      },
      {
        method: 'patch',
        path: `/admin/programs/${otherId}/review`,
        body: { status: 'approved' },
      },
      {
        method: 'patch',
        path: `/admin/programs/${otherId}/publish`,
        body: { isPublished: false },
      },
      { method: 'delete', path: `/admin/programs/${otherId}` },
    ];
  }

  describe('POST /api/v1/admin/programs', () => {
    it('creates an approved, published admin program and accepts a past start date', async () => {
      const response = await post(
        '/admin/programs',
        adminCookie,
        validBody({ startDate: isoDate(-30) }),
      ).expect(201);
      const data = response.body.data;

      expect(data).toMatchObject({
        title: 'Leadership Foundations Workshop',
        category: { id: fixtureCategoryId, name: 'Open Enrollment' },
        startTime: '09:30',
        location: { id: fixtureLocationId, name: 'Lahore' },
        totalSeats: 40,
        totalDays: 2,
        price: 45000,
        currency: 'PKR',
        source: 'admin',
        institute: null,
        status: 'approved',
        isPublished: true,
      });
      expect(data.slug).toMatch(SLUG_PATTERN);
      expect(data.shortDescription.length).toBeLessThanOrEqual(140);
      expect(data.startDate).toContain(isoDate(-30));

      const saved = await programModel.findById(data.id);
      expect(saved).toMatchObject({
        source: ProgramSource.Admin,
        status: ProgramStatus.Approved,
        isPublished: true,
        currency: 'PKR',
      });
      expect(saved?.institute).toBeUndefined();
    });

    it('honours an explicit unpublished default override', async () => {
      const response = await post(
        '/admin/programs',
        adminCookie,
        validBody({ isPublished: false }),
      ).expect(201);

      expect(response.body.data).toMatchObject({
        source: 'admin',
        status: 'approved',
        isPublished: false,
      });
    });

    it('strips HTML and derives the short description like institute programs', async () => {
      const description = `  <p>${'Detailed leadership training for managers. '.repeat(8)}</p>  `;
      const response = await post(
        '/admin/programs',
        adminCookie,
        validBody({
          title: '<b>Leadership</b> <script>alert(1)</script> Foundations',
          description,
        }),
      ).expect(201);

      expect(response.body.data.title).toBe('Leadership Foundations');
      expect(response.body.data.description).not.toContain('<');
      expect(response.body.data.description).not.toContain('alert(1)');
      expect(
        response.body.data.description.startsWith(
          response.body.data.shortDescription,
        ),
      ).toBe(true);
    });

    it('rejects server-owned fields with 422', async () => {
      const forbidden = {
        institute: instituteB._id.toString(),
        source: 'institute',
        status: 'pending',
        slug: 'client-chosen-slug',
        shortDescription: 'client short text',
        currency: 'USD',
        reviewNote: 'client note',
        reviewedAt: new Date().toISOString(),
        reviewedBy: adminId,
      };
      const response = await post('/admin/programs', adminCookie, {
        ...validBody(),
        ...forbidden,
      }).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        message: 'Validation failed',
      });
      expect(
        (response.body.details ?? []).map(
          (detail: { field: string }) => detail.field,
        ),
      ).toEqual(expect.arrayContaining(Object.keys(forbidden)));
      expect(await programModel.countDocuments()).toBe(0);
    });

    it.each([
      { label: 'short title', field: 'title', value: 'A' },
      { label: 'long title', field: 'title', value: 'x'.repeat(151) },
      { label: 'short description', field: 'description', value: 'Too short' },
      {
        label: 'long description',
        field: 'description',
        value: 'x'.repeat(2001),
      },
      {
        label: 'impossible date',
        field: 'startDate',
        value: '2026-02-30',
      },
      {
        label: 'wrong date format',
        field: 'startDate',
        value: '07/08/2026',
      },
      { label: 'hour 24', field: 'startTime', value: '24:00' },
      { label: 'minute 60', field: 'startTime', value: '09:60' },
      { label: 'zero seats', field: 'totalSeats', value: 0 },
      { label: 'fractional seats', field: 'totalSeats', value: 1.5 },
      { label: 'zero days', field: 'totalDays', value: 0 },
      { label: 'negative price', field: 'price', value: -1 },
      { label: 'non-numeric price', field: 'price', value: 'free' },
      { label: 'invalid categoryId', field: 'categoryId', value: 'unknown' },
      { label: 'unknown categoryId', field: 'categoryId', value: nonexistentId('category') },
      { label: 'invalid locationId', field: 'locationId', value: 'unknown' },
      { label: 'unknown locationId', field: 'locationId', value: nonexistentId('location') },
      { label: 'non-boolean publication', field: 'isPublished', value: 'yes' },
    ])('returns 422 for $label', async ({ field, value }) => {
      const response = await post(
        '/admin/programs',
        adminCookie,
        validBody({ [field]: value }),
      ).expect(422);

      expect(
        (response.body.details ?? []).some(
          (detail: { field: string }) => detail.field === field,
        ),
      ).toBe(true);
      expect(await programModel.countDocuments()).toBe(0);
    });
  });

  describe('GET /api/v1/admin/programs', () => {
    it('supports filters, escaped title search, sorting and pagination', async () => {
      const oldAdmin = await seedProgram({
        title: 'Leadership (Core) Basics',
        startDate: isoDate(-10),
        status: ProgramStatus.Approved,
      });
      const pendingAdmin = await seedProgram({
        title: 'Project Management Basics',
        category: secondCategoryId,
        startDate: isoDate(-2),
        status: ProgramStatus.Pending,
      });
      const instituteProgram = await seedProgram({
        title: 'Vendor Leadership Overview',
        startDate: isoDate(-5),
        source: ProgramSource.Institute,
        institute: instituteA._id,
        status: ProgramStatus.Pending,
      });
      const retreatCategory = await categoryModel.create({
        name: 'Executive & Team Retreats',
        nameKey: 'executive team retreats',
        slug: 'executive-team-retreats',
      });
      await seedProgram({
        title: 'Retreat Planning',
        category: retreatCategory.id,
        startDate: isoDate(-1),
        source: ProgramSource.Institute,
        institute: instituteB._id,
        status: ProgramStatus.Rejected,
      });

      const search = await get('/admin/programs', adminCookie, {
        search: 'Leadership (Core)',
      }).expect(200);
      expect(search.body.data.map((item: { id: string }) => item.id)).toEqual([
        oldAdmin,
      ]);
      expect(search.body.meta.total).toBe(1);

      const regexSearch = await get('/admin/programs', adminCookie, {
        search: '.*',
      }).expect(200);
      expect(regexSearch.body.data).toEqual([]);

      const adminApproved = await get('/admin/programs', adminCookie, {
        status: 'approved',
        source: 'admin',
      }).expect(200);
      expect(
        adminApproved.body.data.map((item: { id: string }) => item.id),
      ).toEqual([oldAdmin]);

      const pending = await get('/admin/programs', adminCookie, {
        status: 'pending',
      }).expect(200);
      expect(
        pending.body.data.map((item: { id: string }) => item.id).sort(),
      ).toEqual([instituteProgram, pendingAdmin].sort());

      const byInstitute = await get('/admin/programs', adminCookie, {
        source: 'institute',
        institute: instituteA._id.toString(),
      }).expect(200);
      expect(byInstitute.body.data).toHaveLength(1);
      expect(byInstitute.body.data[0]).toMatchObject({
        id: instituteProgram,
        source: 'institute',
        institute: instituteA._id.toString(),
        instituteCompanyName: 'Approved Industries Ltd',
      });
      expect(byInstitute.body.data[0]).not.toHaveProperty('passwordHash');
      expect(JSON.stringify(byInstitute.body)).not.toContain(
        institutePasswordHash,
      );

      const byCategory = await get('/admin/programs', adminCookie, {
        category: secondCategoryId,
      }).expect(200);
      expect(
        byCategory.body.data.map((item: { id: string }) => item.id),
      ).toEqual([pendingAdmin]);

      const byLocation = await get('/admin/programs', adminCookie, {
        location: fixtureLocationId,
      }).expect(200);
      expect(byLocation.body.meta.total).toBe(4);

      const paged = await get('/admin/programs', adminCookie, {
        page: '2',
        limit: '1',
      }).expect(200);
      expect(paged.body.data).toHaveLength(1);
      expect(paged.body.meta).toMatchObject({
        page: 2,
        limit: 1,
        total: 4,
        totalPages: 4,
      });

      const sorted = await get('/admin/programs', adminCookie, {
        sortBy: 'startDate',
        order: 'asc',
        limit: '4',
      }).expect(200);
      expect(sorted.body.data.map((item: { id: string }) => item.id)).toEqual([
        oldAdmin,
        instituteProgram,
        pendingAdmin,
        expect.any(String),
      ]);

      await get('/admin/programs', adminCookie, { status: 'unknown' }).expect(
        422,
      );
      await get('/admin/programs', adminCookie, {
        source: 'unknown',
      }).expect(422);
      await get('/admin/programs', adminCookie, {
        institute: 'not-a-valid-id',
      }).expect(422);
      await get('/admin/programs', adminCookie, {
        category: 'unknown',
      }).expect(422);
      await get('/admin/programs', adminCookie, {
        sortBy: 'updatedAt',
      }).expect(422);
    });
  });

  describe('GET /api/v1/admin/programs/:id', () => {
    it('returns full admin-created detail with a null institute', async () => {
      const id = await createAdminProgram({ startDate: isoDate(-3) });

      const response = await get(`/admin/programs/${id}`, adminCookie).expect(
        200,
      );
      expect(response.body.data).toMatchObject({
        id,
        title: 'Leadership Foundations Workshop',
        category: { id: fixtureCategoryId, name: 'Open Enrollment' },
        description: validBody().description,
        shortDescription: expect.any(String),
        startDate: expect.any(String),
        startTime: '09:30',
        location: { id: fixtureLocationId, name: 'Lahore' },
        totalSeats: 40,
        totalDays: 2,
        price: 45000,
        currency: 'PKR',
        source: 'admin',
        institute: null,
        status: 'approved',
        isPublished: true,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
    });

    it('returns the institute id and company name for institute programs', async () => {
      const id = await seedProgram({
        source: ProgramSource.Institute,
        institute: instituteB._id,
        status: ProgramStatus.Approved,
      });

      const response = await get(`/admin/programs/${id}`, adminCookie).expect(
        200,
      );
      expect(response.body.data).toMatchObject({
        id,
        source: 'institute',
        institute: instituteB._id.toString(),
        instituteCompanyName: 'Other Approved Institute',
      });
      expect(response.body.data).not.toHaveProperty('passwordHash');
    });

    it('returns 404 for an unknown id and 400 for a malformed id', async () => {
      await get(`/admin/programs/${otherId}`, adminCookie).expect(404);
      await get('/admin/programs/not-a-valid-id', adminCookie).expect(400);
    });
  });

  describe('PATCH /api/v1/admin/programs/:id', () => {
    it('edits content without changing status, publication, source or ownership', async () => {
      const reviewedAt = new Date('2026-01-01T00:00:00.000Z');
      const id = await seedProgram({
        source: ProgramSource.Institute,
        institute: instituteA._id,
        status: ProgramStatus.Approved,
        isPublished: true,
        reviewNote: 'Approved earlier',
        reviewedAt,
        reviewedBy: adminId,
      });
      const before = await programModel.findById(id);

      const response = await patch(`/admin/programs/${id}`, adminCookie, {
        title: 'Advanced Leadership Workshop',
        startDate: isoDate(-20),
        totalSeats: 55,
      }).expect(200);

      expect(response.body.data).toMatchObject({
        id,
        title: 'Advanced Leadership Workshop',
        totalSeats: 55,
        source: 'institute',
        institute: instituteA._id.toString(),
        instituteCompanyName: 'Approved Industries Ltd',
        status: 'approved',
        isPublished: true,
        reviewNote: 'Approved earlier',
      });
      expect(response.body.data.slug).toContain('advanced-leadership-workshop');
      expect(response.body.data.slug).not.toBe(before?.slug);
      expect(response.body.data.startDate).toContain(isoDate(-20));

      const saved = await programModel.findById(id);
      expect(saved).toMatchObject({
        source: ProgramSource.Institute,
        institute: instituteA._id,
        status: ProgramStatus.Approved,
        isPublished: true,
      });
    });

    it('keeps a rejected institute program rejected', async () => {
      const id = await seedProgram({
        source: ProgramSource.Institute,
        institute: instituteA._id,
        status: ProgramStatus.Rejected,
        isPublished: false,
      });

      const response = await patch(`/admin/programs/${id}`, adminCookie, {
        price: 5000,
      }).expect(200);

      expect(response.body.data).toMatchObject({
        status: 'rejected',
        isPublished: false,
        price: 5000,
      });
    });

    it('rejects ownership, source and server-owned fields with 422', async () => {
      const id = await seedProgram({
        source: ProgramSource.Institute,
        institute: instituteA._id,
      });
      const forbidden = {
        source: 'admin',
        institute: instituteB._id.toString(),
        status: 'approved',
        isPublished: true,
        slug: 'client-slug',
        shortDescription: 'client short',
        reviewNote: 'client note',
        reviewedAt: new Date().toISOString(),
        reviewedBy: adminId,
      };

      const response = await patch(
        `/admin/programs/${id}`,
        adminCookie,
        forbidden,
      ).expect(422);

      expect(
        (response.body.details ?? []).map(
          (detail: { field: string }) => detail.field,
        ),
      ).toEqual(expect.arrayContaining(Object.keys(forbidden)));
      const saved = await programModel.findById(id);
      expect(saved).toMatchObject({
        source: ProgramSource.Institute,
        institute: instituteA._id,
        status: ProgramStatus.Approved,
      });
    });

    it('requires at least one editable field and validates edits', async () => {
      const id = await seedProgram();

      await patch(`/admin/programs/${id}`, adminCookie, {}).expect(422);
      await patch(`/admin/programs/${id}`, adminCookie, {
        title: 'A',
      }).expect(422);
      await patch(`/admin/programs/${id}`, adminCookie, {
        startDate: 'not-a-date',
      }).expect(422);
    });

    it('returns 404 and 400 for unknown and malformed ids', async () => {
      await patch(`/admin/programs/${otherId}`, adminCookie, {
        price: 1,
      }).expect(404);
      await patch('/admin/programs/not-a-valid-id', adminCookie, {
        price: 1,
      }).expect(400);
    });
  });

  describe('PATCH /api/v1/admin/programs/:id/review', () => {
    it('approves an institute program and records review audit fields', async () => {
      const id = await seedProgram({
        source: ProgramSource.Institute,
        institute: instituteA._id,
        status: ProgramStatus.Pending,
        isPublished: false,
      });
      const before = new Date();

      const response = await patch(
        `/admin/programs/${id}/review`,
        adminCookie,
        { status: 'approved', reviewNote: 'Meets the programme standards' },
      ).expect(200);

      const data = response.body.data;
      expect(data).toMatchObject({
        id,
        source: 'institute',
        status: 'approved',
        isPublished: true,
        reviewNote: 'Meets the programme standards',
        reviewedBy: adminId,
      });
      expect(new Date(data.reviewedAt).getTime()).toBeGreaterThanOrEqual(
        before.getTime(),
      );

      const saved = await programModel.findById(id);
      expect(saved).toMatchObject({
        status: ProgramStatus.Approved,
        isPublished: true,
        reviewedBy: adminId,
      });
    });

    it('can approve without publishing', async () => {
      const id = await seedProgram({
        source: ProgramSource.Institute,
        institute: instituteA._id,
        status: ProgramStatus.Pending,
      });

      const response = await patch(
        `/admin/programs/${id}/review`,
        adminCookie,
        { status: 'approved', isPublished: false },
      ).expect(200);

      expect(response.body.data).toMatchObject({
        status: 'approved',
        isPublished: false,
      });
    });

    it('rejects an institute program and unpublishes it', async () => {
      const id = await seedProgram({
        source: ProgramSource.Institute,
        institute: instituteA._id,
        status: ProgramStatus.Approved,
        isPublished: true,
      });

      const response = await patch(
        `/admin/programs/${id}/review`,
        adminCookie,
        {
          status: 'rejected',
          reviewNote: 'Needs more detail',
          isPublished: true,
        },
      ).expect(200);

      expect(response.body.data).toMatchObject({
        status: 'rejected',
        isPublished: false,
        reviewNote: 'Needs more detail',
        reviewedBy: adminId,
      });
    });

    it('refuses to review an admin-created program', async () => {
      const id = await createAdminProgram();

      const response = await patch(
        `/admin/programs/${id}/review`,
        adminCookie,
        { status: 'approved' },
      ).expect(422);

      expect(response.body.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'source' })]),
      );
    });

    it('validates the review payload', async () => {
      const id = await seedProgram({
        source: ProgramSource.Institute,
        institute: instituteA._id,
      });

      await patch(`/admin/programs/${id}/review`, adminCookie, {}).expect(422);
      await patch(`/admin/programs/${id}/review`, adminCookie, {
        status: 'pending',
      }).expect(422);
      await patch(`/admin/programs/${id}/review`, adminCookie, {
        status: 'approved',
        reviewNote: 'x'.repeat(1001),
      }).expect(422);
      await patch(`/admin/programs/${id}/review`, adminCookie, {
        status: 'approved',
        isPublished: 'false',
      }).expect(422);
      await patch(`/admin/programs/${otherId}/review`, adminCookie, {
        status: 'approved',
      }).expect(404);
    });
  });

  describe('PATCH /api/v1/admin/programs/:id/publish', () => {
    it('publishes and unpublishes an approved program', async () => {
      const id = await seedProgram({
        status: ProgramStatus.Approved,
        isPublished: false,
      });

      const published = await patch(
        `/admin/programs/${id}/publish`,
        adminCookie,
        { isPublished: true },
      ).expect(200);
      expect(published.body.data).toMatchObject({
        id,
        status: 'approved',
        isPublished: true,
      });

      const unpublished = await patch(
        `/admin/programs/${id}/publish`,
        adminCookie,
        { isPublished: false },
      ).expect(200);
      expect(unpublished.body.data.isPublished).toBe(false);
    });

    it.each([ProgramStatus.Pending, ProgramStatus.Rejected])(
      'returns 409 for a %s program',
      async (status) => {
        const id = await seedProgram({ status, isPublished: false });

        const response = await patch(
          `/admin/programs/${id}/publish`,
          adminCookie,
          { isPublished: true },
        ).expect(409);

        expect(response.body.message).toBe(PROGRAM_PUBLISH_STATUS_MESSAGE);
        const saved = await programModel.findById(id);
        expect(saved?.isPublished).toBe(false);
      },
    );

    it('validates the publication payload and identifiers', async () => {
      const id = await seedProgram();

      await patch(`/admin/programs/${id}/publish`, adminCookie, {}).expect(422);
      await patch(`/admin/programs/${id}/publish`, adminCookie, {
        isPublished: 'true',
      }).expect(422);
      await patch(`/admin/programs/${otherId}/publish`, adminCookie, {
        isPublished: true,
      }).expect(404);
      await patch('/admin/programs/not-a-valid-id/publish', adminCookie, {
        isPublished: true,
      }).expect(400);
    });
  });

  describe('DELETE /api/v1/admin/programs/:id', () => {
    it('hard-deletes an approved admin program', async () => {
      const id = await createAdminProgram();

      const response = await remove(
        `/admin/programs/${id}`,
        adminCookie,
      ).expect(200);

      expect(response.body.data).toEqual({ id, deleted: true });
      expect(await programModel.findById(id)).toBeNull();
    });

    it('hard-deletes an approved institute program', async () => {
      const id = await seedProgram({
        source: ProgramSource.Institute,
        institute: instituteA._id,
        status: ProgramStatus.Approved,
        isPublished: true,
      });

      await remove(`/admin/programs/${id}`, adminCookie).expect(200);
      expect(await programModel.findById(id)).toBeNull();
    });

    it('returns 404 and 400 for unknown and malformed ids', async () => {
      await remove(`/admin/programs/${otherId}`, adminCookie).expect(404);
      await remove('/admin/programs/not-a-valid-id', adminCookie).expect(400);
    });
  });

  describe('authorization', () => {
    it('requires an admin cookie on every admin program route', async () => {
      for (const route of adminRoutes()) {
        const response = await callRoute(route).expect(401);
        expect(response.body.statusCode).toBe(401);
      }
    });

    it('rejects an institute cookie on every admin program route', async () => {
      for (const route of adminRoutes()) {
        const response = await callRoute(route, instituteCookie).expect(401);
        expect(response.body.statusCode).toBe(401);
      }
    });

    it('exposes public program routes without admin authentication', async () => {
      const list = await get('/programs').expect(200);
      expect(list.body.success).toBe(true);
      await get(`/programs/${otherId}`).expect(404);
    });
  });
});
