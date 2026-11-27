import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import argon2 from 'argon2';
import request from 'supertest';
import { ARGON2_OPTIONS } from '../src/auth/password-policy.js';
import { ApplicationStatus } from '../src/common/constants/status.js';
import {
  DEFAULT_INSTITUTE_JWT_EXPIRES_IN,
  INSTITUTE_AUTH_COOKIE_NAME,
  INSTITUTE_JWT_ALGORITHM,
  INSTITUTE_JWT_SERVICE,
  INSTITUTE_ROLE,
  MUST_CHANGE_PASSWORD_ERROR,
} from '../src/institute-auth/institute-auth.constants.js';
import {
  APPROVED_PROGRAM_DELETE_MESSAGE,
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
import { nonexistentId } from './/support/ids.js';
import { SQL_ADMIN_MODEL, type SqlAdminTestModel } from './support/sql-admin-model.js';
import {
  SQL_INSTITUTE_MODEL,
  type SqlInstituteTestDocument,
  type SqlInstituteTestModel,
} from './support/sql-institute-model.js';

interface SeedInstituteOptions {
  email: string;
  companyName?: string;
  status?: ApplicationStatus;
  isActive?: boolean;
  mustChangePassword?: boolean;
  tokenVersion?: number;
}

interface RouteCase {
  method: 'get' | 'post' | 'patch' | 'delete';
  path: string;
  body?: unknown;
}

let fixtureCategoryId: string;
let fixtureLocationId: string;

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
    startDate: isoDate(7),
    startTime: '09:30',
    locationId: fixtureLocationId,
    totalSeats: 40,
    totalDays: 2,
    price: 45000,
    ...overrides,
  };
}

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*-[a-z0-9]{6}$/;

describe('Institute programs (e2e)', () => {
  let app: NestExpressApplication | undefined;
  let programModel: SqlProgramTestModel;
  let categoryModel: SqlCategoryTestModel;
  let locationModel: SqlLocationTestModel;
  let instituteModel: SqlInstituteTestModel;
  let adminModel: SqlAdminTestModel;
  let instituteJwt: JwtService;
  let institutePasswordHash: string;
  let adminPasswordHash: string;
  let instituteA: SqlInstituteTestDocument;
  let instituteB: SqlInstituteTestDocument;
  let cookieA: string;
  let cookieB: string;
  let adminCookie: string;
  let adminId: string;
  let ipCounter = 0;

  const institutePassword = 'InstitutePass1!';
  const adminPassword = 'CorrectHorse9!';
  const otherId = nonexistentId('program');

  function nextIp(): string {
    ipCounter += 1;
    return `10.95.${Math.floor(ipCounter / 250) % 250}.${(ipCounter % 250) + 1}`;
  }

  function getCookie(response: request.Response, name: string): string {
    const setCookie = response.headers['set-cookie'] as
      | string[]
      | string
      | undefined;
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
    instituteJwt = app.get<JwtService>(INSTITUTE_JWT_SERVICE);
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

    const [category, location] = await Promise.all([
      categoryModel.create({ name: 'Open Enrollment', nameKey: 'open enrollment', slug: 'open-enrollment' }),
      locationModel.create({ name: 'Lahore', nameKey: 'lahore', slug: 'lahore' }),
    ]);
    fixtureCategoryId = category.id;
    fixtureLocationId = location.id;

    instituteA = await seedInstitute({ email: 'program-owner-a@example.com' });
    instituteB = await seedInstitute({
      email: 'program-owner-b@example.com',
      companyName: 'Other Approved Institute',
    });
    cookieA = await loginInstitute(instituteA.email);
    cookieB = await loginInstitute(instituteB.email);

    const admin = await adminModel.create({
      email: 'program-admin@example.com',
      name: 'Program Admin',
      passwordHash: adminPasswordHash,
      isActive: true,
    });
    adminId = String(admin.id);
    adminCookie = await loginAdmin();
  });

  async function seedInstitute(
    options: SeedInstituteOptions,
  ): Promise<SqlInstituteTestDocument> {
    return instituteModel.create({
      companyName: options.companyName ?? 'Approved Industries Ltd',
      contactPersonName: 'Institute Contact',
      email: options.email,
      phone: '+92 21 00000000',
      industry: 'Manufacturing',
      requirements:
        'We need leadership training for 200 staff across multiple departments.',
      consentAccepted: true,
      status: options.status ?? ApplicationStatus.Approved,
      isActive: options.isActive ?? true,
      mustChangePassword: options.mustChangePassword ?? false,
      tokenVersion: options.tokenVersion ?? 0,
      passwordHash: institutePasswordHash,
    });
  }

  async function loginInstitute(email: string): Promise<string> {
    const response = await request(app!.getHttpServer())
      .post('/api/v1/institute/auth/login')
      .set('X-Forwarded-For', nextIp())
      .send({ email, password: institutePassword })
      .expect(200);

    return getCookie(response, INSTITUTE_AUTH_COOKIE_NAME);
  }

  async function loginAdmin(): Promise<string> {
    const response = await request(app!.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', nextIp())
      .send({ email: 'program-admin@example.com', password: adminPassword })
      .expect(200);

    return getCookie(response, 'rd_admin_token');
  }

  async function signInstituteCookie(
    institute: SqlInstituteTestDocument,
    tokenVersion = institute.tokenVersion,
  ): Promise<string> {
    const token = await instituteJwt.signAsync(
      {
        sub: institute._id.toString(),
        tv: tokenVersion,
        role: INSTITUTE_ROLE,
      },
      {
        algorithm: INSTITUTE_JWT_ALGORITHM,
        expiresIn: DEFAULT_INSTITUTE_JWT_EXPIRES_IN as JwtSignOptions['expiresIn'],
      },
    );

    return `${INSTITUTE_AUTH_COOKIE_NAME}=${token}`;
  }

  function get(path: string, cookie?: string, query?: Record<string, string>) {
    const suffix = query
      ? `?${new URLSearchParams(query).toString()}`
      : '';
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

  async function createProgram(
    cookie: string,
    overrides: Record<string, unknown> = {},
  ): Promise<string> {
    const response = await post(
      '/institute/programs',
      cookie,
      validBody(overrides),
    ).expect(201);

    return response.body.data.id as string;
  }

  function programRoutes(): RouteCase[] {
    return [
      { method: 'post', path: '/institute/programs', body: validBody() },
      { method: 'get', path: '/institute/programs' },
      { method: 'get', path: `/institute/programs/${otherId}` },
      {
        method: 'patch',
        path: `/institute/programs/${otherId}`,
        body: { totalSeats: 20 },
      },
      { method: 'delete', path: `/institute/programs/${otherId}` },
    ];
  }

  describe('POST /api/v1/institute/programs', () => {
    it('creates a pending, unpublished institute-owned program with server defaults', async () => {
      const response = await post(
        '/institute/programs',
        cookieA,
        validBody(),
      ).expect(201);
      const data = response.body.data;

      expect(data).toMatchObject({
        title: validBody().title,
        category: { id: fixtureCategoryId, name: 'Open Enrollment' },
        description: validBody().description,
        startTime: '09:30',
        location: { id: fixtureLocationId, name: 'Lahore' },
        totalSeats: 40,
        totalDays: 2,
        price: 45000,
        currency: 'PKR',
        source: 'institute',
        status: 'pending',
        isPublished: false,
        institute: instituteA._id.toString(),
      });
      expect(data.slug).toMatch(SLUG_PATTERN);
      expect(data.shortDescription.length).toBeLessThanOrEqual(140);
      expect(data.startDate).toContain(isoDate(7));

      const saved = await programModel.findById(data.id);
      expect(saved).toMatchObject({
        status: ProgramStatus.Pending,
        isPublished: false,
        source: 'institute',
        currency: 'PKR',
      });
      expect(saved?.institute?.toString()).toBe(instituteA._id.toString());
    });

    it('generates a unique server-owned slug for repeated titles', async () => {
      const first = await post(
        '/institute/programs',
        cookieA,
        validBody({ title: 'Repeated Program Title' }),
      ).expect(201);
      const second = await post(
        '/institute/programs',
        cookieA,
        validBody({ title: 'Repeated Program Title' }),
      ).expect(201);

      expect(first.body.data.slug).toMatch(SLUG_PATTERN);
      expect(second.body.data.slug).toMatch(SLUG_PATTERN);
      expect(first.body.data.slug).not.toBe(second.body.data.slug);
    });

    it('strips HTML and derives the short description from the sanitized text', async () => {
      const description = `  <p>${'Detailed leadership training for managers. '.repeat(8)}</p>  `;
      const response = await post('/institute/programs', cookieA,
        validBody({
          title: '<b>Leadership</b> <script>alert(1)</script> Foundations',
          description,
        }),
      ).expect(201);
      const data = response.body.data;

      expect(data.title).toBe('Leadership Foundations');
      expect(data.description).not.toContain('<');
      expect(data.description).not.toContain('alert(1)');
      expect(data.shortDescription.length).toBeLessThanOrEqual(140);
      expect(data.description.startsWith(data.shortDescription)).toBe(true);
    });

    it('rejects every server-owned field with 422', async () => {
      const forbidden = {
        institute: instituteB._id.toString(),
        source: 'admin',
        status: 'approved',
        isPublished: true,
        slug: 'client-chosen-slug',
        shortDescription: 'client short text',
        currency: 'USD',
        reviewNote: 'client note',
        reviewedAt: new Date().toISOString(),
        reviewedBy: adminId,
      };
      const response = await post('/institute/programs', cookieA, {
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
      { label: 'zero seats', field: 'totalSeats', value: 0 },
      { label: 'too many seats', field: 'totalSeats', value: 10001 },
      { label: 'fractional seats', field: 'totalSeats', value: 1.5 },
      { label: 'zero days', field: 'totalDays', value: 0 },
      { label: 'too many days', field: 'totalDays', value: 366 },
      { label: 'negative price', field: 'price', value: -1 },
      { label: 'huge price', field: 'price', value: 10000001 },
      { label: 'non-numeric price', field: 'price', value: 'free' },
      { label: 'hour 24', field: 'startTime', value: '24:00' },
      { label: 'minute 60', field: 'startTime', value: '09:60' },
      { label: 'short time', field: 'startTime', value: '9:30' },
      { label: 'impossible date', field: 'startDate', value: '2026-02-30' },
      { label: 'wrong date format', field: 'startDate', value: '07/08/2026' },
      { label: 'past date', field: 'startDate', value: isoDate(-1) },
      { label: 'invalid categoryId', field: 'categoryId', value: 'unknown' },
      { label: 'unknown categoryId', field: 'categoryId', value: nonexistentId('category') },
      { label: 'invalid locationId', field: 'locationId', value: 'unknown' },
      { label: 'unknown locationId', field: 'locationId', value: nonexistentId('location') },
    ])('returns 422 for $label', async ({ field, value }) => {
      const response = await post(
        '/institute/programs',
        cookieA,
        validBody({ [field]: value }),
      ).expect(422);

      expect(
        (response.body.details ?? []).some(
          (detail: { field: string }) => detail.field === field,
        ),
      ).toBe(true);
      expect(await programModel.countDocuments()).toBe(0);
    });

    it('accepts every numeric boundary, today and both time extremes', async () => {
      await post('/institute/programs', cookieA,
        validBody({
          startDate: isoDate(0),
          startTime: '00:00',
          totalSeats: 1,
          totalDays: 1,
          price: 0,
        }),
      ).expect(201);
      await post('/institute/programs', cookieA,
        validBody({
          startTime: '23:59',
          totalSeats: 10000,
          totalDays: 365,
          price: 10000000,
        }),
      ).expect(201);

      expect(await programModel.countDocuments()).toBe(2);
    });
  });

  describe('GET /api/v1/institute/programs', () => {
    it('lists only the token institute with pagination, status and escaped title search', async () => {
      const [karachi, islamabad] = await Promise.all([
        locationModel.create({ name: 'Karachi', nameKey: 'karachi', slug: 'karachi' }),
        locationModel.create({ name: 'Islamabad', nameKey: 'islamabad', slug: 'islamabad' }),
      ]);
      await createProgram(cookieA, { title: 'Leadership (Core) Workshop' });
      await createProgram(cookieA, {
        title: 'Project Management Basics',
        locationId: karachi.id,
      });
      const other = await createProgram(cookieB, {
        title: 'Leadership (Core) Workshop',
        locationId: islamabad.id,
      });

      const search = await get('/institute/programs', cookieA, {
        search: 'Leadership (Core)',
      }).expect(200);
      expect(search.body.data).toHaveLength(1);
      expect(search.body.data[0].title).toBe('Leadership (Core) Workshop');
      expect(search.body.meta.total).toBe(1);

      const locationSearch = await get('/institute/programs', cookieA, {
        search: 'Karachi',
      }).expect(200);
      expect(locationSearch.body.data).toEqual([]);

      const paged = await get('/institute/programs', cookieA, {
        page: '2',
        limit: '1',
      }).expect(200);
      expect(paged.body.data).toHaveLength(1);
      expect(paged.body.meta).toMatchObject({
        page: 2,
        limit: 1,
        total: 2,
        totalPages: 2,
      });

      const targetId = search.body.data[0].id as string;
      await programModel.findByIdAndUpdate(targetId, {
        status: ProgramStatus.Approved,
        isPublished: true,
      });
      const approved = await get('/institute/programs', cookieA, {
        status: 'approved',
      }).expect(200);
      expect(approved.body.data.map((item: { id: string }) => item.id)).toEqual([
        targetId,
      ]);
      expect(await programModel.findById(other)).not.toBeNull();

      await get('/institute/programs', cookieA, { status: 'unknown' }).expect(
        422,
      );
    });

    it('returns 400 for malformed identifiers', async () => {
      await get('/institute/programs/not-a-valid-id', cookieA).expect(400);
    });
  });

  describe('ownership', () => {
    it('scopes read, update and delete to the institute from the token', async () => {
      const id = await createProgram(cookieA);

      const otherList = await get('/institute/programs', cookieB).expect(200);
      expect(otherList.body.data).toEqual([]);
      expect(otherList.body.meta.total).toBe(0);

      await get(`/institute/programs/${id}`, cookieB).expect(404);
      await patch(`/institute/programs/${id}`, cookieB, {
        totalSeats: 99,
      }).expect(404);
      await remove(`/institute/programs/${id}`, cookieB).expect(404);

      const saved = await programModel.findById(id);
      expect(saved?.totalSeats).toBe(40);
    });
  });

  describe('PATCH /api/v1/institute/programs/:id', () => {
    it.each([
      { initial: ProgramStatus.Approved, isPublished: true },
      { initial: ProgramStatus.Rejected, isPublished: false },
    ])(
      'returns a $initial program to pending and unpublished on edit',
      async ({ initial, isPublished }) => {
        const id = await createProgram(cookieA);
        await programModel.findByIdAndUpdate(id, {
          status: initial,
          isPublished,
          reviewNote: 'Reviewed earlier',
          reviewedAt: new Date(),
          reviewedBy: adminId,
        });

        const response = await patch(`/institute/programs/${id}`, cookieA, {
          totalSeats: 55,
        }).expect(200);

        expect(response.body.data).toMatchObject({
          status: 'pending',
          isPublished: false,
          totalSeats: 55,
        });
        const saved = await programModel.findById(id);
        expect(saved?.status).toBe(ProgramStatus.Pending);
        expect(saved?.isPublished).toBe(false);
      },
    );

    it('regenerates the slug when the title changes', async () => {
      const id = await createProgram(cookieA);
      const before = await programModel.findById(id);

      const response = await patch(`/institute/programs/${id}`, cookieA, {
        title: 'Advanced Leadership Workshop',
      }).expect(200);

      expect(response.body.data.slug).toMatch(SLUG_PATTERN);
      expect(response.body.data.slug).toContain('advanced-leadership-workshop');
      expect(response.body.data.slug).not.toBe(before?.slug);
    });

    it('rejects server-owned fields with 422', async () => {
      const id = await createProgram(cookieA);
      const response = await patch(`/institute/programs/${id}`, cookieA, {
        status: 'approved',
        isPublished: true,
        source: 'admin',
        institute: instituteB._id.toString(),
        slug: 'client-slug',
        reviewNote: 'client note',
      }).expect(422);

      expect(
        (response.body.details ?? []).map(
          (detail: { field: string }) => detail.field,
        ),
      ).toEqual(
        expect.arrayContaining([
          'status',
          'isPublished',
          'source',
          'institute',
          'slug',
          'reviewNote',
        ]),
      );
      const saved = await programModel.findById(id);
      expect(saved?.status).toBe(ProgramStatus.Pending);
      expect(saved?.reviewNote).toBeUndefined();
    });

    it('requires at least one editable field', async () => {
      const id = await createProgram(cookieA);
      await patch(`/institute/programs/${id}`, cookieA, {}).expect(422);
    });

    it('rejects a past date on edit', async () => {
      const id = await createProgram(cookieA);
      await patch(`/institute/programs/${id}`, cookieA, {
        startDate: isoDate(-1),
      }).expect(422);
    });
  });

  describe('DELETE /api/v1/institute/programs/:id', () => {
    it('deletes a pending program', async () => {
      const id = await createProgram(cookieA);

      const response = await remove(
        `/institute/programs/${id}`,
        cookieA,
      ).expect(200);
      expect(response.body.data).toEqual({ id, deleted: true });
      expect(await programModel.findById(id)).toBeNull();
    });

    it('deletes a rejected program', async () => {
      const id = await createProgram(cookieA);
      await programModel.findByIdAndUpdate(id, {
        status: ProgramStatus.Rejected,
      });

      await remove(`/institute/programs/${id}`, cookieA).expect(200);
      expect(await programModel.findById(id)).toBeNull();
    });

    it('refuses to delete an approved program with the exact guidance message', async () => {
      const id = await createProgram(cookieA);
      await programModel.findByIdAndUpdate(id, {
        status: ProgramStatus.Approved,
        isPublished: true,
      });

      const response = await remove(
        `/institute/programs/${id}`,
        cookieA,
      ).expect(409);
      expect(response.body.message).toBe(APPROVED_PROGRAM_DELETE_MESSAGE);
      expect(await programModel.findById(id)).not.toBeNull();
    });
  });

  describe('authorization and route surface', () => {
    it('requires an institute cookie on every program route', async () => {
      for (const route of programRoutes()) {
        const response = await callRoute(route).expect(401);
        expect(response.body.statusCode).toBe(401);
      }
    });

    it('rejects an admin cookie on every program route', async () => {
      for (const route of programRoutes()) {
        const response = await callRoute(route, adminCookie).expect(401);
        expect(response.body.statusCode).toBe(401);
      }
    });

    it.each([
      {
        label: 'pending',
        email: 'pending-program-owner@example.com',
        options: { status: ApplicationStatus.Pending },
      },
      {
        label: 'rejected',
        email: 'rejected-program-owner@example.com',
        options: { status: ApplicationStatus.Rejected },
      },
      {
        label: 'suspended',
        email: 'suspended-program-owner@example.com',
        options: { isActive: false },
      },
    ])('rejects a $label institute via the guard', async ({ email, options }) => {
      const institute = await seedInstitute({ email, ...options });
      const cookie = await signInstituteCookie(institute);

      for (const route of programRoutes()) {
        const response = await callRoute(route, cookie).expect(401);
        expect(response.body.statusCode).toBe(401);
      }
    });

    it('blocks program routes while a password change is pending', async () => {
      await seedInstitute({
        email: 'must-change-program@example.com',
        mustChangePassword: true,
      });
      const cookie = await loginInstitute('must-change-program@example.com');

      for (const route of programRoutes()) {
        const response = await callRoute(route, cookie).expect(403);
        expect(response.body.message).toBe(MUST_CHANGE_PASSWORD_ERROR);
      }
    });

    it('exposes public read routes without institute authentication', async () => {
      const list = await get('/programs').expect(200);
      expect(list.body.success).toBe(true);
      await get(`/programs/${otherId}`).expect(404);
      await post('/programs', undefined, validBody()).expect(404);
    });
  });

  describe('GET /api/v1/institute/program-options', () => {
    it('requires institute authentication', async () => {
      await get('/institute/program-options').expect(401);
      await get('/institute/program-options', adminCookie).expect(401);
    });

    it('returns all admin-managed categories and locations', async () => {
      const extraCategory = await categoryModel.create({
        name: 'Professional Coaching',
        nameKey: 'professional coaching',
        slug: 'professional-coaching',
      });
      const extraLocation = await locationModel.create({
        name: 'Karachi',
        nameKey: 'karachi',
        slug: 'karachi',
      });

      const response = await get('/institute/program-options', cookieA).expect(200);
      expect(response.body.data.categories).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: fixtureCategoryId, name: 'Open Enrollment' }),
          expect.objectContaining({ id: extraCategory.id, name: 'Professional Coaching' }),
        ]),
      );
      expect(response.body.data.locations).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: fixtureLocationId, name: 'Lahore' }),
          expect.objectContaining({ id: extraLocation.id, name: 'Karachi' }),
        ]),
      );
      for (const item of response.body.data.categories) {
        expect(Object.keys(item).sort()).toEqual(['id', 'name']);
      }
      for (const item of response.body.data.locations) {
        expect(Object.keys(item).sort()).toEqual(['id', 'name']);
      }
    });
  });
});
