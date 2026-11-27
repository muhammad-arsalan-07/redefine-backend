import type { NestExpressApplication } from '@nestjs/platform-express';
import { JwtService } from '@nestjs/jwt';
import argon2 from 'argon2';
import request from 'supertest';
import { ARGON2_OPTIONS } from '../src/auth/password-policy.js';
import { ApplicationStatus } from '../src/common/constants/status.js';
import { INSTITUTE_AUTH_COOKIE_NAME } from '../src/institute-auth/institute-auth.constants.js';
import { createTestApp, closeTestApp } from './support/create-test-app.js';
import { nonexistentId } from './support/ids.js';
import { SQL_ADMIN_MODEL, type SqlAdminTestModel } from './support/sql-admin-model.js';
import {
  SQL_INSTITUTE_MODEL,
  type SqlInstituteTestDocument,
  type SqlInstituteTestModel,
} from './support/sql-institute-model.js';

interface SeedInstituteOptions {
  email?: string;
  companyName?: string;
  passwordHash?: string | null;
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

describe('Institute authentication (e2e)', () => {
  let app: NestExpressApplication | undefined;
  let instituteModel: SqlInstituteTestModel;
  let adminModel: SqlAdminTestModel;
  let jwtService: JwtService;
  let institutePasswordHash: string;
  let adminPasswordHash: string;

  const institutePassword = 'InstitutePass1!';
  const changedPassword = 'changed-institute-pass';
  const adminPassword = 'CorrectHorse9!';
  const instituteEmail = 'institute@example.com';
  const adminEmail = 'admin@example.com';
  const otherId = nonexistentId('contact');
  const otherInstituteId = nonexistentId('institute');
  const otherProgramId = nonexistentId('program');

  const instituteRoutes: RouteCase[] = [
    { method: 'get', path: '/api/v1/institute/auth/me' },
    { method: 'post', path: '/api/v1/institute/auth/logout' },
    {
      method: 'post',
      path: '/api/v1/institute/auth/change-password',
      body: { currentPassword: institutePassword, newPassword: changedPassword },
    },
    { method: 'get', path: '/api/v1/institute/test' },
  ];

  const adminRoutes: RouteCase[] = [
    { method: 'get', path: '/api/v1/admin/dashboard/stats' },
    { method: 'get', path: '/api/v1/admin/contact-messages' },
    { method: 'get', path: `/api/v1/admin/contact-messages/${otherId}` },
    {
      method: 'patch',
      path: `/api/v1/admin/contact-messages/${otherId}`,
      body: { status: 'handled' },
    },
    { method: 'get', path: '/api/v1/admin/trainer-applications' },
    { method: 'get', path: `/api/v1/admin/trainer-applications/${otherId}` },
    {
      method: 'patch',
      path: `/api/v1/admin/trainer-applications/${otherId}`,
      body: { status: 'contacted' },
    },
    { method: 'get', path: '/api/v1/admin/institute-applications' },
    { method: 'get', path: `/api/v1/admin/institute-applications/${otherInstituteId}` },
    {
      method: 'patch',
      path: `/api/v1/admin/institute-applications/${otherInstituteId}`,
      body: { status: 'approved' },
    },
    {
      method: 'patch',
      path: `/api/v1/admin/institute-applications/${otherInstituteId}/account`,
      body: { isActive: false },
    },
    {
      method: 'post',
      path: `/api/v1/admin/institute-applications/${otherInstituteId}/temporary-password`,
    },
    { method: 'get', path: '/api/v1/admin/programs' },
    { method: 'get', path: `/api/v1/admin/programs/${otherProgramId}` },
    { method: 'post', path: '/api/v1/admin/programs' },
    {
      method: 'patch',
      path: `/api/v1/admin/programs/${otherProgramId}`,
      body: { totalSeats: 20 },
    },
    {
      method: 'patch',
      path: `/api/v1/admin/programs/${otherProgramId}/review`,
      body: { status: 'approved' },
    },
    {
      method: 'patch',
      path: `/api/v1/admin/programs/${otherProgramId}/publish`,
      body: { isPublished: false },
    },
    { method: 'delete', path: `/api/v1/admin/programs/${otherProgramId}` },
  ];

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-only-jwt-secret-at-least-32-chars';
    process.env.INSTITUTE_JWT_SECRET =
      'test-only-institute-jwt-secret-at-least-32-chars';
    process.env.JWT_EXPIRES_IN = '8h';
    process.env.COOKIE_SECURE = 'false';
    process.env.FRONTEND_ORIGINS = 'http://localhost:3000';
    process.env.TRUST_PROXY_HOPS = '1';

    app = await createTestApp();
    instituteModel = app.get<SqlInstituteTestModel>(SQL_INSTITUTE_MODEL);
    adminModel = app.get<SqlAdminTestModel>(SQL_ADMIN_MODEL);
    jwtService = app.get<JwtService>(JwtService);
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
    await instituteModel.deleteMany({});
    await adminModel.deleteMany({});
  });

  async function seedInstitute(
    options: SeedInstituteOptions = {},
  ): Promise<SqlInstituteTestDocument> {
    const passwordHash =
      options.passwordHash === null
        ? undefined
        : (options.passwordHash ?? institutePasswordHash);

    return instituteModel.create({
      companyName: options.companyName ?? 'Approved Industries Ltd',
      contactPersonName: 'Institute Contact',
      email: options.email ?? instituteEmail,
      phone: '+92 21 00000000',
      industry: 'Manufacturing',
      requirements:
        'We need leadership training for 200 staff across multiple departments.',
      consentAccepted: true,
      status: options.status ?? ApplicationStatus.Approved,
      isActive: options.isActive ?? true,
      mustChangePassword: options.mustChangePassword ?? false,
      tokenVersion: options.tokenVersion ?? 0,
      ...(passwordHash ? { passwordHash } : {}),
    });
  }

  async function seedAdmin(): Promise<void> {
    await adminModel.create({
      email: adminEmail,
      name: 'Test Admin',
      passwordHash: adminPasswordHash,
      isActive: true,
    });
  }

  function loginInstitute(
    ip: string,
    overrides: { email?: string; password?: string } = {},
  ) {
    return request(app!.getHttpServer())
      .post('/api/v1/institute/auth/login')
      .set('X-Forwarded-For', ip)
      .send({
        email: overrides.email ?? instituteEmail,
        password: overrides.password ?? institutePassword,
      });
  }

  async function loginAdmin(ip: string): Promise<string> {
    const response = await request(app!.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip)
      .send({ email: adminEmail, password: adminPassword })
      .expect(200);

    return getCookie(response, 'rd_admin_token');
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

  function callRoute(route: RouteCase, cookie?: string): request.Test {
    let test: request.Test;

    if (route.method === 'get') {
      test = request(app!.getHttpServer()).get(route.path);
    } else if (route.method === 'patch') {
      test = request(app!.getHttpServer())
        .patch(route.path)
        .send(route.body ?? {});
    } else if (route.method === 'delete') {
      test = request(app!.getHttpServer()).delete(route.path);
    } else {
      test = request(app!.getHttpServer())
        .post(route.path)
        .send(route.body ?? {});
    }

    return cookie ? test.set('Cookie', cookie) : test;
  }

  describe('POST /api/v1/institute/auth/login', () => {
    it('returns the profile and sets the isolated cookie with the required flags', async () => {
      await seedInstitute();

      const response = await loginInstitute('10.80.0.1').expect(200);
      const cookieHeaders = response.headers['set-cookie'] as string[];
      const cookie = cookieHeaders.find((entry) =>
        entry.startsWith(`${INSTITUTE_AUTH_COOKIE_NAME}=`),
      );

      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=Lax');
      expect(cookie).toContain('Path=/');
      expect(cookie).toContain('Max-Age=28800');
      expect(cookie).not.toContain('Secure');
      expect(response.body).toEqual({
        success: true,
        data: {
          institute: {
            id: expect.any(String),
            companyName: 'Approved Industries Ltd',
            email: instituteEmail,
            status: 'approved',
            mustChangePassword: false,
          },
        },
      });
      expect(JSON.stringify(response.body)).not.toContain('token');
      expect(JSON.stringify(response.body)).not.toContain('passwordHash');

      const token = getCookie(response, INSTITUTE_AUTH_COOKIE_NAME).split('=')[1];
      const payload = jwtService.decode(token) as Record<string, unknown>;
      expect(payload).toMatchObject({
        sub: expect.any(String),
        tv: 0,
        role: 'institute',
      });
    });

    it('returns identical generic 401s for a wrong password, unknown email and missing hash', async () => {
      await seedInstitute();
      await seedInstitute({
        email: 'no-hash@example.com',
        passwordHash: null,
      });

      const wrongPassword = await loginInstitute('10.80.0.2', {
        password: 'WrongPassword1!',
      }).expect(401);
      const unknownEmail = await loginInstitute('10.80.0.3', {
        email: 'unknown@example.com',
        password: 'WrongPassword1!',
      }).expect(401);
      const missingHash = await loginInstitute('10.80.0.4', {
        email: 'no-hash@example.com',
      }).expect(401);

      expect(wrongPassword.body.message).toBe('Invalid email or password');
      expect(unknownEmail.body.message).toBe(wrongPassword.body.message);
      expect(missingHash.body.message).toBe(wrongPassword.body.message);
      expect(wrongPassword.headers['set-cookie']).toBeUndefined();
      expect(unknownEmail.headers['set-cookie']).toBeUndefined();
      expect(missingHash.headers['set-cookie']).toBeUndefined();
    });

    it('rejects SQL injection-shaped login fields without leaking internals', async () => {
      await seedInstitute();

      const byPassword = await loginInstitute('10.80.0.5', {
        password: "' OR 1=1 -- ",
      }).expect(401);
      expect(byPassword.body.message).toBe('Invalid email or password');
      expect(byPassword.headers['set-cookie']).toBeUndefined();

      const byEmail = await loginInstitute('10.80.0.6', {
        email: "institute@example.com' OR 1=1--",
      });
      expect([401, 422]).toContain(byEmail.status);
      expect(byEmail.headers['set-cookie']).toBeUndefined();
      expect(JSON.stringify(byEmail.body)).not.toMatch(
        /sql|stack|database|errno/i,
      );
    });

    it('locks the account after five failures for fifteen minutes', async () => {
      await seedInstitute();

      for (let attempt = 0; attempt < 5; attempt += 1) {
        const response = await loginInstitute(`10.80.1.${attempt + 1}`, {
          password: 'WrongPassword1!',
        }).expect(401);

        expect(response.body.message).toBe('Invalid email or password');
      }

      const institute = await instituteModel.findOne({ email: instituteEmail });
      expect(institute?.failedLoginAttempts).toBe(5);
      expect(institute?.lockUntil).toBeInstanceOf(Date);
      expect(institute!.lockUntil!.getTime()).toBeGreaterThan(Date.now());

      const locked = await loginInstitute('10.80.1.6').expect(401);
      expect(locked.body.message).toBe(
        'Account temporarily locked. Try again later.',
      );
      expect(locked.headers['set-cookie']).toBeUndefined();
    });

    it('throttles login attempts at five per fifteen minutes per IP', async () => {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await loginInstitute('10.80.2.1', {
          email: `unknown-${attempt}@example.com`,
        }).expect(401);
      }

      const throttled = await loginInstitute('10.80.2.1', {
        email: 'unknown-5@example.com',
      }).expect(429);

      expect(throttled.body.statusCode).toBe(429);
      expect(throttled.headers['set-cookie']).toBeUndefined();
    });

    it.each([
      {
        label: 'pending',
        email: 'pending@example.com',
        status: ApplicationStatus.Pending,
        isActive: true,
        message: 'Your application is pending approval',
      },
      {
        label: 'contacted',
        email: 'contacted@example.com',
        status: ApplicationStatus.Contacted,
        isActive: true,
        message: 'Your application is pending approval',
      },
      {
        label: 'rejected',
        email: 'rejected@example.com',
        status: ApplicationStatus.Rejected,
        isActive: true,
        message: 'Your application was not approved',
      },
      {
        label: 'suspended',
        email: 'suspended@example.com',
        status: ApplicationStatus.Approved,
        isActive: false,
        message: 'Your account is suspended',
      },
    ])(
      'returns 403 without a cookie for a $label institute with correct credentials',
      async ({ email, status, isActive, message }) => {
        await seedInstitute({ email, status, isActive });

        const response = await loginInstitute('10.80.3.1', { email }).expect(
          403,
        );

        expect(response.body.message).toBe(message);
        expect(response.headers['set-cookie']).toBeUndefined();
      },
    );
  });

  describe('institute sessions', () => {
    it('requires an institute cookie for institute routes', async () => {
      await seedInstitute();

      const anonymous = await request(app!.getHttpServer())
        .get('/api/v1/institute/auth/me')
        .expect(401);
      expect(anonymous.body.statusCode).toBe(401);

      const cookie = getCookie(
        await loginInstitute('10.81.0.1').expect(200),
        INSTITUTE_AUTH_COOKIE_NAME,
      );
      const authenticated = await request(app!.getHttpServer())
        .get('/api/v1/institute/auth/me')
        .set('Cookie', cookie)
        .expect(200);

      expect(authenticated.body).toEqual({
        success: true,
        data: {
          institute: {
            id: expect.any(String),
            companyName: 'Approved Industries Ltd',
            email: instituteEmail,
            status: 'approved',
            mustChangePassword: false,
          },
        },
      });
    });

    it('clears the institute cookie on logout', async () => {
      await seedInstitute();
      const cookie = getCookie(
        await loginInstitute('10.81.0.2').expect(200),
        INSTITUTE_AUTH_COOKIE_NAME,
      );

      const response = await request(app!.getHttpServer())
        .post('/api/v1/institute/auth/logout')
        .set('Cookie', cookie)
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: { loggedOut: true },
      });
      const cleared = (response.headers['set-cookie'] as string[]).find(
        (entry) => entry.startsWith(`${INSTITUTE_AUTH_COOKIE_NAME}=`),
      );
      expect(cleared).toContain('Expires=Thu, 01 Jan 1970');
    });

    it('revokes an existing session immediately after suspension', async () => {
      await seedAdmin();
      const created = await seedInstitute();
      const cookie = getCookie(
        await loginInstitute('10.81.1.1').expect(200),
        INSTITUTE_AUTH_COOKIE_NAME,
      );
      const adminCookie = await loginAdmin('10.81.1.2');

      await request(app!.getHttpServer())
        .patch(
          `/api/v1/admin/institute-applications/${String(created._id)}/account`,
        )
        .set('Cookie', adminCookie)
        .send({ isActive: false })
        .expect(200);

      await request(app!.getHttpServer())
        .get('/api/v1/institute/auth/me')
        .set('Cookie', cookie)
        .expect(401);

      const relogin = await loginInstitute('10.81.1.3').expect(403);
      expect(relogin.body.message).toBe('Your account is suspended');
    });

    it('revokes an existing session immediately after un-approval', async () => {
      await seedAdmin();
      const created = await seedInstitute();
      const cookie = getCookie(
        await loginInstitute('10.81.1.4').expect(200),
        INSTITUTE_AUTH_COOKIE_NAME,
      );
      const adminCookie = await loginAdmin('10.81.1.5');

      await request(app!.getHttpServer())
        .patch(`/api/v1/admin/institute-applications/${String(created._id)}`)
        .set('Cookie', adminCookie)
        .send({ status: 'rejected' })
        .expect(200);

      await request(app!.getHttpServer())
        .get('/api/v1/institute/auth/me')
        .set('Cookie', cookie)
        .expect(401);

      const relogin = await loginInstitute('10.81.1.6').expect(403);
      expect(relogin.body.message).toBe('Your application was not approved');
    });
  });

  describe('password changes', () => {
    it('blocks other institute routes while a password change is pending and revokes the old cookie after changing it', async () => {
      const created = await seedInstitute({ mustChangePassword: true });
      const cookie = getCookie(
        await loginInstitute('10.82.0.1').expect(200),
        INSTITUTE_AUTH_COOKIE_NAME,
      );

      await request(app!.getHttpServer())
        .get('/api/v1/institute/auth/me')
        .set('Cookie', cookie)
        .expect(200);

      const blocked = await request(app!.getHttpServer())
        .get('/api/v1/institute/test')
        .set('Cookie', cookie)
        .expect(403);
      expect(blocked.body.message).toBe(
        'You must change your password before continuing',
      );

      const changed = await request(app!.getHttpServer())
        .post('/api/v1/institute/auth/change-password')
        .set('Cookie', cookie)
        .send({
          currentPassword: institutePassword,
          newPassword: changedPassword,
        })
        .expect(200);
      expect(changed.body).toEqual({
        success: true,
        data: { changed: true },
      });

      const newCookie = getCookie(changed, INSTITUTE_AUTH_COOKIE_NAME);
      await request(app!.getHttpServer())
        .get('/api/v1/institute/auth/me')
        .set('Cookie', cookie)
        .expect(401);
      await request(app!.getHttpServer())
        .get('/api/v1/institute/test')
        .set('Cookie', newCookie)
        .expect(200);

      const saved = await instituteModel
        .findById(created._id)
        .select('+passwordHash');
      expect(saved?.mustChangePassword).toBe(false);
      expect(saved?.tokenVersion).toBe(1);
      expect(await argon2.verify(saved!.passwordHash!, changedPassword)).toBe(
        true,
      );

      await loginInstitute('10.82.0.2').expect(401);
      await loginInstitute('10.82.0.3', { password: changedPassword }).expect(
        200,
      );
    });

    it('does not allow a suffixed path to bypass the password-change block', async () => {
      await seedInstitute({ mustChangePassword: true });
      const cookie = getCookie(
        await loginInstitute('10.82.0.4').expect(200),
        INSTITUTE_AUTH_COOKIE_NAME,
      );

      const blocked = await request(app!.getHttpServer())
        .get('/api/v1/institute/test/institute/auth/me')
        .set('Cookie', cookie)
        .expect(403);
      expect(blocked.body.message).toBe(
        'You must change your password before continuing',
      );

      await request(app!.getHttpServer())
        .get('/api/v1/institute/auth/me')
        .set('Cookie', cookie)
        .expect(200);
    });

    it('validates the current password and the new password rule', async () => {
      await seedInstitute();
      const cookie = getCookie(
        await loginInstitute('10.82.1.1').expect(200),
        INSTITUTE_AUTH_COOKIE_NAME,
      );
      const changePassword = (body: unknown) =>
        request(app!.getHttpServer())
          .post('/api/v1/institute/auth/change-password')
          .set('Cookie', cookie)
          .send(body);

      const wrongCurrent = await changePassword({
        currentPassword: 'WrongCurrent1!',
        newPassword: changedPassword,
      }).expect(400);
      expect(wrongCurrent.body.message).toBe('Current password is incorrect');

      const samePassword = await changePassword({
        currentPassword: institutePassword,
        newPassword: institutePassword,
      }).expect(400);
      expect(samePassword.body.message).toBe(
        'New password must be different from the current password',
      );

      await changePassword({
        currentPassword: institutePassword,
        newPassword: 'short',
      }).expect(422);
    });
  });

  describe('authentication isolation', () => {
    it('rejects an admin cookie on every institute route', async () => {
      await seedInstitute();
      await seedAdmin();
      const adminCookie = await loginAdmin('10.83.0.1');

      for (const route of instituteRoutes) {
        const response = await callRoute(route, adminCookie).expect(401);
        expect(response.body.statusCode).toBe(401);
      }
    });

    it('rejects an institute cookie on every admin route', async () => {
      await seedInstitute();
      const cookie = getCookie(
        await loginInstitute('10.83.0.2').expect(200),
        INSTITUTE_AUTH_COOKIE_NAME,
      );

      for (const route of adminRoutes) {
        const response = await callRoute(route, cookie).expect(401);
        expect(response.body.statusCode).toBe(401);
      }
    });
  });

  describe('Origin guard', () => {
    it('blocks state-changing institute routes from a foreign origin', async () => {
      await seedInstitute();
      const cookie = getCookie(
        await loginInstitute('10.84.0.1').expect(200),
        INSTITUTE_AUTH_COOKIE_NAME,
      );

      await request(app!.getHttpServer())
        .post('/api/v1/institute/auth/login')
        .set('Origin', 'https://evil.example')
        .send({ email: instituteEmail, password: institutePassword })
        .expect(403);

      await request(app!.getHttpServer())
        .post('/api/v1/institute/auth/logout')
        .set('Cookie', cookie)
        .set('Origin', 'https://evil.example')
        .expect(403);

      await request(app!.getHttpServer())
        .post('/api/v1/institute/auth/change-password')
        .set('Cookie', cookie)
        .set('Origin', 'https://evil.example')
        .send({
          currentPassword: institutePassword,
          newPassword: changedPassword,
        })
        .expect(403);
    });

    it('allows institute login from an allow-listed origin', async () => {
      await seedInstitute();

      await request(app!.getHttpServer())
        .post('/api/v1/institute/auth/login')
        .set('Origin', 'http://localhost:3000')
        .set('X-Forwarded-For', '10.84.0.2')
        .send({ email: instituteEmail, password: institutePassword })
        .expect(200);
    });
  });

  describe('no self-service registration or approval', () => {
    it.each([
      '/api/v1/institute/auth/register',
      '/api/v1/institute/register',
      '/api/v1/institute/auth/approve',
      '/api/v1/institute-auth/register',
    ])('returns 404 for %s', async (path: string) => {
      await request(app!.getHttpServer())
        .post(path)
        .send({ email: instituteEmail, password: institutePassword })
        .expect(404);
      await request(app!.getHttpServer()).get(path).expect(404);
    });
  });
});
