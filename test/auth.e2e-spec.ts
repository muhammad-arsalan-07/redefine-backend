import type { NestExpressApplication } from '@nestjs/platform-express';
import { JwtService } from '@nestjs/jwt';
import argon2 from 'argon2';
import request from 'supertest';
import { ARGON2_OPTIONS } from '../src/auth/password-policy.js';
import { createTestApp, closeTestApp } from './support/create-test-app.js';
import { SQL_ADMIN_MODEL, type SqlAdminTestModel } from './support/sql-admin-model.js';

describe('Admin authentication (e2e)', () => {
  let app: NestExpressApplication | undefined;
  let adminModel: SqlAdminTestModel;
  let jwtService: JwtService;
  let passwordHash: string;

  const adminPassword = 'CorrectHorse9!';
  const newPassword = 'NewStrongPass!23';
  const adminEmail = 'admin@example.com';

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-only-jwt-secret-at-least-32-chars';
    process.env.JWT_EXPIRES_IN = '8h';
    process.env.COOKIE_SECURE = 'false';
    process.env.FRONTEND_ORIGINS = 'http://localhost:3000';
    process.env.TRUST_PROXY_HOPS = '1';

    app = await createTestApp();
    adminModel = app.get<SqlAdminTestModel>(SQL_ADMIN_MODEL);
    jwtService = app.get<JwtService>(JwtService);
    passwordHash = await argon2.hash(adminPassword, ARGON2_OPTIONS);
  }, 120_000);

  afterAll(async () => {
    await closeTestApp(app);
  }, 30_000);

  beforeEach(async () => {
    await adminModel.deleteMany({});
  });

  async function seedAdmin(
    options: {
      email?: string;
      name?: string;
      password?: string;
      isActive?: boolean;
    } = {},
  ): Promise<void> {
    const password = options.password ?? adminPassword;
    const hash =
      password === adminPassword
        ? passwordHash
        : await argon2.hash(password, ARGON2_OPTIONS);

    await adminModel.create({
      email: options.email ?? adminEmail,
      name: options.name ?? 'Test Admin',
      passwordHash: hash,
      isActive: options.isActive ?? true,
    });
  }

  function login(
    ip: string,
    overrides: { email?: string; password?: string } = {},
  ) {
    return request(app!.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip)
      .send({
        email: overrides.email ?? adminEmail,
        password: overrides.password ?? adminPassword,
      });
  }

  async function loginAndGetCookie(ip: string): Promise<string> {
    const response = await login(ip).expect(200);
    return getAuthCookie(response);
  }

  async function getAuthCookie(response: request.Response): Promise<string> {
    const setCookie = response.headers['set-cookie'] as
      string[] | string | undefined;
    const cookies = setCookie
      ? Array.isArray(setCookie)
        ? setCookie
        : [setCookie]
      : [];
    const authCookie = cookies.find((entry) =>
      entry.startsWith('rd_admin_token='),
    );

    if (!authCookie) {
      throw new Error('Auth cookie missing from response');
    }

    return authCookie.split(';')[0];
  }

  async function getMe(cookie: string, ip: string) {
    return request(app!.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', cookie)
      .set('X-Forwarded-For', ip);
  }

  describe('POST /api/v1/auth/login', () => {
    it('returns the admin profile and sets a httpOnly SameSite=Lax cookie', async () => {
      await seedAdmin();

      const response = await login('10.0.1.1').expect(200);

      expect(response.headers['set-cookie']).toBeDefined();
      const cookieHeader = response.headers['set-cookie'] as string[];
      const authCookie = cookieHeader.find((entry) =>
        entry.startsWith('rd_admin_token='),
      );

      expect(authCookie).toContain('HttpOnly');
      expect(authCookie).toContain('SameSite=Lax');
      expect(authCookie).toContain('Path=/');
      expect(authCookie).not.toContain('Secure');

      expect(response.body).toEqual({
        success: true,
        data: {
          admin: {
            id: expect.any(String),
            name: 'Test Admin',
            email: adminEmail,
          },
        },
      });
      expect(JSON.stringify(response.body)).not.toContain('token');
    });

    it('returns a generic 401 for a wrong password without setting a cookie', async () => {
      await seedAdmin();

      const response = await login('10.0.1.2', {
        password: 'WrongPassword9!',
      }).expect(401);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 401,
        message: 'Invalid email or password',
      });
      expect(response.headers['set-cookie']).toBeUndefined();
    });

    it('returns the same generic 401 for an unknown e-mail', async () => {
      const unknown = await login('10.0.1.3', {
        email: 'unknown@example.com',
        password: 'Whatever123!',
      }).expect(401);
      const wrong = await login('10.0.1.4', {
        password: 'WrongPassword9!',
      }).expect(401);

      expect(unknown.body.message).toBe(wrong.body.message);
      expect(unknown.body.message).toBe('Invalid email or password');
    });

    it('rejects SQL injection-shaped login fields without leaking internals', async () => {
      await seedAdmin();

      const byPassword = await login('10.0.1.7', {
        password: "' OR 1=1 -- ",
      }).expect(401);
      expect(byPassword.body.message).toBe('Invalid email or password');
      expect(byPassword.headers['set-cookie']).toBeUndefined();

      const byEmail = await login('10.0.1.8', {
        email: "admin@example.com' OR 1=1--",
      });
      expect([401, 422]).toContain(byEmail.status);
      expect(byEmail.headers['set-cookie']).toBeUndefined();
      expect(JSON.stringify(byEmail.body)).not.toMatch(
        /sql|stack|database|errno/i,
      );
    });

    it('locks the admin after five failed attempts for fifteen minutes', async () => {
      await seedAdmin();

      for (let attempt = 0; attempt < 5; attempt += 1) {
        const response = await login('10.0.1.5', {
          password: 'WrongPassword9!',
        }).expect(401);

        expect(response.body.message).toBe('Invalid email or password');
      }

      const admin = await adminModel.findOne({ email: adminEmail });
      expect(admin?.failedLoginAttempts).toBe(5);
      expect(admin?.lockUntil).toBeInstanceOf(Date);
      expect(admin!.lockUntil!.getTime()).toBeGreaterThan(Date.now());

      const locked = await login('10.0.1.6', {
        password: adminPassword,
      }).expect(401);

      expect(locked.body.message).toBe(
        'Account temporarily locked. Try again later.',
      );
    });
  });

  describe('auth sessions', () => {
    it('returns 401 without a cookie and 200 with a valid cookie', async () => {
      await seedAdmin();

      const anonymous = await request(app!.getHttpServer())
        .get('/api/v1/auth/me')
        .expect(401);

      expect(anonymous.body).toMatchObject({
        success: false,
        statusCode: 401,
        path: '/api/v1/auth/me',
      });

      const cookie = await loginAndGetCookie('10.0.1.7');
      const authenticated = await getMe(cookie, '10.0.1.8');

      expect(authenticated.status).toBe(200);
      expect(authenticated.body).toEqual({
        success: true,
        data: {
          admin: {
            id: expect.any(String),
            name: 'Test Admin',
            email: adminEmail,
            lastLoginAt: expect.any(String),
          },
        },
      });
    });

    it('rejects a tampered token', async () => {
      await seedAdmin();
      const cookie = await loginAndGetCookie('10.0.1.9');
      const tamperedCookie = `${cookie}x`;

      const response = await request(app!.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Cookie', tamperedCookie)
        .expect(401);

      expect(response.body.statusCode).toBe(401);
    });

    it('rejects an expired token', async () => {
      await seedAdmin();
      const admin = await adminModel.findOne({ email: adminEmail });

      const expiredToken = await jwtService.signAsync(
        { sub: String(admin!.id), tv: admin!.tokenVersion },
        { expiresIn: -10 },
      );
      const response = await request(app!.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Cookie', `rd_admin_token=${expiredToken}`)
        .expect(401);

      expect(response.body.statusCode).toBe(401);
    });

    it('clears the cookie on logout', async () => {
      await seedAdmin();
      const cookie = await loginAndGetCookie('10.0.1.10');
      const logoutResponse = await request(app!.getHttpServer())
        .post('/api/v1/auth/logout')
        .set('Cookie', cookie)
        .expect(200);

      expect(logoutResponse.body).toEqual({
        success: true,
        data: { loggedOut: true },
      });

      const clearCookie = logoutResponse.headers['set-cookie'] as string[];
      const cleared = clearCookie.find((entry) =>
        entry.startsWith('rd_admin_token='),
      );

      expect(cleared).toContain('Expires=Thu, 01 Jan 1970');
    });
  });

  describe('POST /api/v1/auth/change-password', () => {
    it('rotates the password, revokes the old token and issues a new cookie', async () => {
      await seedAdmin();
      const cookie = await loginAndGetCookie('10.0.1.11');
      const beforeResponse = await getMe(cookie, '10.0.1.11');

      expect(beforeResponse.status).toBe(200);

      const changeResponse = await request(app!.getHttpServer())
        .post('/api/v1/auth/change-password')
        .set('Cookie', cookie)
        .send({ currentPassword: adminPassword, newPassword })
        .expect(200);

      expect(changeResponse.body).toEqual({
        success: true,
        data: { changed: true },
      });

      const newCookie = await getAuthCookie(changeResponse);

      const oldTokenResponse = await getMe(cookie, '10.0.1.12');
      expect(oldTokenResponse.status).toBe(401);

      const newTokenResponse = await getMe(newCookie, '10.0.1.13');
      expect(newTokenResponse.status).toBe(200);

      const oldLogin = await login('10.0.1.14', {
        password: adminPassword,
      }).expect(401);
      const newLogin = await login('10.0.1.15', {
        password: newPassword,
      }).expect(200);

      expect(oldLogin.body.statusCode).toBe(401);
      expect(newLogin.body).toMatchObject({
        success: true,
        data: { admin: { email: adminEmail } },
      });
    });

    it('returns 400 when the current password is wrong', async () => {
      await seedAdmin();
      const cookie = await loginAndGetCookie('10.0.1.16');

      const response = await request(app!.getHttpServer())
        .post('/api/v1/auth/change-password')
        .set('Cookie', cookie)
        .send({ currentPassword: 'WrongCurrent9!', newPassword })
        .expect(400);

      expect(response.body.message).toBe('Current password is incorrect');
    });

    it('returns 422 when the new password is weak', async () => {
      await seedAdmin();
      const cookie = await loginAndGetCookie('10.0.1.17');

      const response = await request(app!.getHttpServer())
        .post('/api/v1/auth/change-password')
        .set('Cookie', cookie)
        .send({ currentPassword: adminPassword, newPassword: 'short' })
        .expect(422);

      expect(response.body.statusCode).toBe(422);
    });
  });

  describe('authorization and origin guard', () => {
    it('rejects an inactive admin with the generic login error', async () => {
      await seedAdmin({ isActive: false });

      const response = await login('10.0.1.18').expect(401);

      expect(response.body.message).toBe('Invalid email or password');
    });

    it('blocks state-changing auth routes from a foreign origin', async () => {
      await seedAdmin();

      const response = await request(app!.getHttpServer())
        .post('/api/v1/auth/login')
        .set('Origin', 'https://evil.example')
        .send({ email: adminEmail, password: adminPassword })
        .expect(403);

      expect(response.body.message).toBe('Origin not allowed');
    });

    it('allows a state-changing auth route from an allow-listed origin', async () => {
      await seedAdmin();

      const response = await request(app!.getHttpServer())
        .post('/api/v1/auth/login')
        .set('Origin', 'http://localhost:3000')
        .send({ email: adminEmail, password: adminPassword })
        .expect(200);

      const cookie = await getAuthCookie(response);
      const meResponse = await request(app!.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Cookie', cookie)
        .expect(200);

      expect(meResponse.body).toMatchObject({ success: true });
    });

    it('does not guard safe methods against foreign origins', async () => {
      await seedAdmin();

      const response = await request(app!.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Origin', 'https://evil.example')
        .expect(401);

      expect(response.body.statusCode).toBe(401);
    });
  });

  describe('no admin registration route', () => {
    it.each([['/api/v1/auth/register'], ['/api/v1/admin/register']])(
      'returns 404 for %s',
      async (path: string) => {
        await request(app!.getHttpServer())
          .post(path)
          .send({ email: 'admin@example.com', password: 'StrongPass!1234' })
          .expect(404);

        await request(app!.getHttpServer()).get(path).expect(404);
      },
    );
  });
});
