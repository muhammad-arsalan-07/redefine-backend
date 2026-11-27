import type { NestExpressApplication } from '@nestjs/platform-express';
import argon2 from 'argon2';
import request from 'supertest';
import { ARGON2_OPTIONS } from '../src/auth/password-policy.js';
import { ApplicationStatus } from '../src/common/constants/status.js';
import { INSTITUTE_AUTH_COOKIE_NAME } from '../src/institute-auth/institute-auth.constants.js';
import {
  SQL_PROGRAM_MODEL,
  type SqlProgramTestModel,
} from './support/sql-program-model.js';
import {
  SQL_CATEGORY_MODEL,
  SQL_LOCATION_MODEL,
  type SqlCategoryTestModel,
  type SqlLocationTestModel,
} from './support/sql-reference-model.js';
import { createTestApp, closeTestApp } from './support/create-test-app.js';
import { nonexistentId } from './support/ids.js';
import { SQL_ADMIN_MODEL, type SqlAdminTestModel } from './support/sql-admin-model.js';
import {
  SQL_INSTITUTE_MODEL,
  type SqlInstituteTestDocument,
  type SqlInstituteTestModel,
} from './support/sql-institute-model.js';

interface RouteCase {
  method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  path: string;
  body?: Record<string, unknown>;
}

const ALLOWED_ORIGIN = 'http://localhost:3000';
const FOREIGN_ORIGIN = 'https://evil.invalid';
const OTHER_ID = nonexistentId('program');
const adminPassword = 'CorrectHorse9!';
const institutePassword = 'E2eRegression!Institute';

let fixtureCategoryId: string;
let fixtureLocationId: string;

function isoDate(daysFromToday: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + daysFromToday);
  return date.toISOString().slice(0, 10);
}

function validProgramBody(overrides: Record<string, unknown> = {}) {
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

function validApplicationBody(overrides: Record<string, unknown> = {}) {
  return {
    companyName: 'Approved Industries Ltd',
    contactPersonName: 'Institute Contact',
    email: 'security-institute@example.com',
    phone: '+92 21 00000000',
    industry: 'Manufacturing',
    requirements:
      'We need leadership training for 200 staff across multiple departments.',
    consentAccepted: true,
    password: institutePassword,
    ...overrides,
  };
}

describe('CR-03 security (e2e)', () => {
  let app: NestExpressApplication | undefined;
  let adminModel: SqlAdminTestModel;
  let categoryModel: SqlCategoryTestModel;
  let locationModel: SqlLocationTestModel;
  let instituteModel: SqlInstituteTestModel;
  let programModel: SqlProgramTestModel;
  let adminPasswordHash: string;
  let institutePasswordHash: string;
  let institute: SqlInstituteTestDocument;
  let adminCookie: string;
  let instituteCookie: string;
  let ipCounter = 0;

  function nextIp(): string {
    ipCounter += 1;
    return `10.130.${Math.floor(ipCounter / 250) % 250}.${(ipCounter % 250) + 1}`;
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

  function getCookieHeader(response: request.Response, name: string): string {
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

    return cookie;
  }

  function loginAdmin(ip = nextIp()): request.Test {
    return request(app!.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip)
      .send({ email: 'security-admin@example.com', password: adminPassword });
  }

  function loginInstitute(ip = nextIp()): request.Test {
    return request(app!.getHttpServer())
      .post('/api/v1/institute/auth/login')
      .set('X-Forwarded-For', ip)
      .send({ email: institute.email, password: institutePassword });
  }

  function callRoute(route: RouteCase, cookie?: string): request.Test {
    let test: request.Test;

    if (route.method === 'get') {
      test = request(app!.getHttpServer()).get(route.path);
    } else if (route.method === 'put') {
      test = request(app!.getHttpServer()).put(route.path);
    } else if (route.method === 'patch') {
      test = request(app!.getHttpServer()).patch(route.path);
    } else if (route.method === 'delete') {
      test = request(app!.getHttpServer()).delete(route.path);
    } else {
      test = request(app!.getHttpServer()).post(route.path);
    }

    test = test.set('X-Forwarded-For', nextIp());
    if (route.body !== undefined) {
      test = test.send(route.body);
    }
    return cookie ? test.set('Cookie', cookie) : test;
  }

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-only-jwt-secret-at-least-32-chars';
    process.env.INSTITUTE_JWT_SECRET =
      'test-only-institute-jwt-secret-at-least-32-chars';
    process.env.JWT_EXPIRES_IN = '8h';
    process.env.COOKIE_SECURE = 'false';
    process.env.FRONTEND_ORIGINS = ALLOWED_ORIGIN;
    process.env.TRUST_PROXY_HOPS = '1';

    app = await createTestApp();
    adminModel = app.get<SqlAdminTestModel>(SQL_ADMIN_MODEL);
    categoryModel = app.get<SqlCategoryTestModel>(SQL_CATEGORY_MODEL);
    locationModel = app.get<SqlLocationTestModel>(SQL_LOCATION_MODEL);
    instituteModel = app.get<SqlInstituteTestModel>(SQL_INSTITUTE_MODEL);
    programModel = app.get<SqlProgramTestModel>(SQL_PROGRAM_MODEL);
    adminPasswordHash = await argon2.hash(adminPassword, ARGON2_OPTIONS);
    institutePasswordHash = await argon2.hash(institutePassword, ARGON2_OPTIONS);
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

    await adminModel.create({
      email: 'security-admin@example.com',
      name: 'Security Admin',
      passwordHash: adminPasswordHash,
      isActive: true,
    });
    institute = await instituteModel.create({
      ...validApplicationBody(),
      status: ApplicationStatus.Approved,
      isActive: true,
      mustChangePassword: false,
      tokenVersion: 0,
      passwordHash: institutePasswordHash,
    });

    adminCookie = getCookie(await loginAdmin().expect(200), 'rd_admin_token');
    instituteCookie = getCookie(
      await loginInstitute().expect(200),
      INSTITUTE_AUTH_COOKIE_NAME,
    );
  });

  describe('route guard enumeration', () => {
    const protectedRoutes: RouteCase[] = [
      { method: 'get', path: '/api/v1/auth/me' },
      { method: 'post', path: '/api/v1/auth/change-password' },
      { method: 'get', path: '/api/v1/admin/dashboard/stats' },
      { method: 'get', path: '/api/v1/admin/trainer-applications' },
      { method: 'get', path: `/api/v1/admin/trainer-applications/${OTHER_ID}` },
      { method: 'get', path: '/api/v1/admin/institute-applications' },
      {
        method: 'get',
        path: `/api/v1/admin/institute-applications/${nonexistentId('institute')}`,
      },
      { method: 'get', path: '/api/v1/admin/contact-messages' },
      { method: 'get', path: `/api/v1/admin/contact-messages/${OTHER_ID}` },
      { method: 'get', path: '/api/v1/admin/programs' },
      { method: 'get', path: `/api/v1/admin/programs/${nonexistentId('program')}` },
      { method: 'get', path: '/api/v1/admin/categories' },
      { method: 'post', path: '/api/v1/admin/categories', body: { name: 'X' } },
      { method: 'patch', path: `/api/v1/admin/categories/${OTHER_ID}`, body: { name: 'X' } },
      { method: 'delete', path: `/api/v1/admin/categories/${OTHER_ID}` },
      { method: 'get', path: '/api/v1/admin/locations' },
      { method: 'post', path: '/api/v1/admin/locations', body: { name: 'X' } },
      { method: 'patch', path: `/api/v1/admin/locations/${OTHER_ID}`, body: { name: 'X' } },
      { method: 'delete', path: `/api/v1/admin/locations/${OTHER_ID}` },
      { method: 'get', path: `/api/v1/admin/programs/${nonexistentId('program')}/image` },
      { method: 'put', path: `/api/v1/admin/programs/${nonexistentId('program')}/image` },
      { method: 'delete', path: `/api/v1/admin/programs/${nonexistentId('program')}/image` },
      { method: 'get', path: '/api/v1/institute/auth/me' },
      { method: 'get', path: '/api/v1/institute/programs' },
      { method: 'get', path: `/api/v1/institute/programs/${nonexistentId('program')}/image` },
      { method: 'put', path: `/api/v1/institute/programs/${nonexistentId('program')}/image` },
      { method: 'delete', path: `/api/v1/institute/programs/${nonexistentId('program')}/image` },
    ];

    it('requires a cookie on every admin, auth and institute route', async () => {
      for (const route of protectedRoutes) {
        const response = await callRoute(route).expect(401);
        expect(response.body.statusCode).toBe(401);
      }
    });

    it('rejects cross-role cookies on every protected route', async () => {
      for (const route of protectedRoutes) {
        const isInstituteRoute = route.path.startsWith('/api/v1/institute/');
        const wrongCookie = isInstituteRoute ? adminCookie : instituteCookie;
        const response = await callRoute(route, wrongCookie).expect(401);
        expect(response.body.statusCode).toBe(401);
      }
    });

    it('does not expose self-service admin or institute registration routes', async () => {
      for (const path of [
        '/api/v1/auth/register',
        '/api/v1/admin/register',
        '/api/v1/admin/admins',
        '/api/v1/institute/auth/register',
        '/api/v1/institute/register',
      ]) {
        const response = await callRoute({
          method: 'post',
          path,
          body: { email: 'attacker@example.com', password: adminPassword },
        }).expect(404);
        expect(response.body.success).toBe(false);
      }
    });

    it('exposes only public program and health routes anonymously', async () => {
      await callRoute({ method: 'get', path: '/api/v1/health' }).expect(200);
      await callRoute({ method: 'get', path: '/api/v1/programs' }).expect(200);
      await callRoute({
        method: 'get',
        path: '/api/v1/programs/no-such-program',
      }).expect(404);
    });
  });

  describe('session isolation and cookie flags', () => {
    it('sets isolated httpOnly SameSite=Lax cookies without exposing tokens', async () => {
      const adminLogin = await loginAdmin().expect(200);
      const adminHeader = getCookieHeader(adminLogin, 'rd_admin_token');
      expect(adminHeader).toContain('HttpOnly');
      expect(adminHeader).toContain('SameSite=Lax');
      expect(adminHeader).toContain('Path=/');
      expect(adminHeader).not.toContain('Secure');
      expect(JSON.stringify(adminLogin.body)).not.toContain('token');

      const instituteLogin = await loginInstitute().expect(200);
      const instituteHeader = getCookieHeader(
        instituteLogin,
        INSTITUTE_AUTH_COOKIE_NAME,
      );
      expect(instituteHeader).toContain('HttpOnly');
      expect(instituteHeader).toContain('SameSite=Lax');
      expect(instituteHeader).toContain('Path=/');
      expect(instituteHeader).not.toContain('Secure');
      expect(JSON.stringify(instituteLogin.body)).not.toContain('passwordHash');
      expect(JSON.stringify(instituteLogin.body)).not.toContain('token');
    });

    it('rejects a cookie from the other role', async () => {
      await callRoute(
        { method: 'get', path: '/api/v1/institute/auth/me' },
        adminCookie,
      ).expect(401);
      await callRoute(
        { method: 'get', path: '/api/v1/admin/dashboard/stats' },
        instituteCookie,
      ).expect(401);
    });
  });

  describe('Origin guard and CORS', () => {
    it('rejects foreign-origin state changes and allows the configured origin', async () => {
      const blockedApproval = await callRoute(
        {
          method: 'patch',
          path: `/api/v1/admin/institute-applications/${String(institute._id)}`,
          body: { status: 'approved' },
        },
        adminCookie,
      )
        .set('Origin', FOREIGN_ORIGIN)
        .expect(403);
      expect(blockedApproval.body.message).toBe('Origin not allowed');

      const allowedApproval = await callRoute(
        {
          method: 'patch',
          path: `/api/v1/admin/institute-applications/${String(institute._id)}`,
          body: { status: 'approved' },
        },
        adminCookie,
      )
        .set('Origin', ALLOWED_ORIGIN)
        .expect(200);
      expect(allowedApproval.body.data.status).toBe('approved');

      const blockedProgram = await callRoute(
        {
          method: 'post',
          path: '/api/v1/institute/programs',
          body: validProgramBody(),
        },
        instituteCookie,
      )
        .set('Origin', FOREIGN_ORIGIN)
        .expect(403);
      expect(blockedProgram.body.message).toBe('Origin not allowed');

      await callRoute(
        {
          method: 'post',
          path: '/api/v1/institute/programs',
          body: validProgramBody({ title: 'Allowed Origin Program' }),
        },
        instituteCookie,
      )
        .set('Origin', ALLOWED_ORIGIN)
        .expect(201);
    });

    it('applies the CORS allow-list to API responses', async () => {
      const allowed = await callRoute({ method: 'get', path: '/api/v1/health' })
        .set('Origin', ALLOWED_ORIGIN)
        .expect(200);
      expect(allowed.headers['access-control-allow-origin']).toBe(
        ALLOWED_ORIGIN,
      );

      const foreign = await callRoute({ method: 'get', path: '/api/v1/health' })
        .set('Origin', FOREIGN_ORIGIN)
        .expect(200);
      expect(foreign.headers['access-control-allow-origin']).toBeUndefined();
    });
  });

  describe('input hardening', () => {
    it('rejects NoSQL operator objects in bodies and list queries', async () => {
      const injectedApplication = await callRoute({
        method: 'post',
        path: '/api/v1/institute-applications',
        body: validApplicationBody({ companyName: { $ne: null } }),
      });
      expect([400, 422]).toContain(injectedApplication.status);
      expect(injectedApplication.body.data).toBeUndefined();

      for (const path of [
        '/api/v1/programs?search%5B%24ne%5D=null',
        '/api/v1/institute/programs?title%5B%24ne%5D=null',
      ]) {
        const response = await callRoute(
          { method: 'get', path },
          instituteCookie,
        );
        expect([400, 422]).toContain(response.status);
        expect(response.body.data).toBeUndefined();
      }

      const adminResponse = await callRoute(
        {
          method: 'get',
          path: '/api/v1/admin/programs?search%5B%24ne%5D=null',
        },
        adminCookie,
      );
      expect([400, 422]).toContain(adminResponse.status);
      expect(adminResponse.body.data).toBeUndefined();
    });

    it('escapes regex metacharacters in program search', async () => {
      await callRoute(
        {
          method: 'post',
          path: '/api/v1/admin/programs',
          body: validProgramBody(),
        },
        adminCookie,
      ).expect(201);

      const searchResponse = await callRoute({
        method: 'get',
        path: `/api/v1/programs?search=${encodeURIComponent('.*')}`,
      }).expect(200);
      expect(searchResponse.body.data).toEqual([]);

      await callRoute({
        method: 'get',
        path: `/api/v1/programs?location=${encodeURIComponent('.*')}`,
      }).expect(422);
    });

    it('strips stored HTML from program content', async () => {
      const response = await callRoute(
        {
          method: 'post',
          path: '/api/v1/institute/programs',
          body: validProgramBody({
            title: '<b>Leadership</b> <script>alert(1)</script> Foundations',
            description: `<p>${'Detailed leadership training for managers. '.repeat(8)}</p><img src=x onerror="alert(1)">`,
          }),
        },
        instituteCookie,
      ).expect(201);

      expect(response.body.data.title).toBe('Leadership Foundations');
      expect(response.body.data.description).not.toContain('<');
      expect(response.body.data.description).not.toContain('alert(1)');
    });

    it('rejects oversized request bodies', async () => {
      const response = await callRoute({
        method: 'post',
        path: '/api/v1/institute-applications',
        body: validApplicationBody({ requirements: 'x'.repeat(150_000) }),
      });
      expect(response.status).toBe(413);
    });

    it('throttles repeated login attempts per client IP', async () => {
      const ip = nextIp();
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const response = await request(app!.getHttpServer())
          .post('/api/v1/institute/auth/login')
          .set('X-Forwarded-For', ip)
          .send({
            email: `unknown-${attempt}@example.com`,
            password: institutePassword,
          });
        expect(response.status).toBe(401);
      }

      const throttled = await request(app!.getHttpServer())
        .post('/api/v1/institute/auth/login')
        .set('X-Forwarded-For', ip)
        .send({
          email: 'unknown-5@example.com',
          password: institutePassword,
        });
      expect(throttled.status).toBe(429);
    });
  });

  describe('error responses', () => {
    it('returns a stable envelope without stack traces or database internals', async () => {
      const cases: Array<{ route: RouteCase; cookie?: string }> = [
        {
          route: {
            method: 'get',
            path: `/api/v1/admin/programs/${nonexistentId('program')}`,
          },
          cookie: adminCookie,
        },
        { route: { method: 'get', path: '/api/v1/programs/no-such-program' } },
        {
          route: {
            method: 'post',
            path: '/api/v1/institute-applications',
            body: validApplicationBody({ companyName: { $ne: null } }),
          },
        },
      ];

      for (const testCase of cases) {
        const response = await callRoute(
          testCase.route,
          testCase.cookie,
        ).expect((actual) => {
          expect([400, 404, 422]).toContain(actual.status);
        });
        const body = response.body;
        const serialized = JSON.stringify(body);

        expect(body).toMatchObject({
          success: false,
          statusCode: expect.any(Number),
          error: expect.any(String),
          message: expect.any(String),
          path: expect.any(String),
        });
        expect(serialized).not.toMatch(
          /stack|PrismaClient|P2002|P2023|node_modules|[A-Z]:\\|\.ts:\d+/i,
        );
      }
    });
  });
});
