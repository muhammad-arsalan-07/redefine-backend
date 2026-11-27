import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import argon2 from 'argon2';
import request from 'supertest';
import { ApplicationStatus } from '../src/common/constants/status.js';
import { ARGON2_OPTIONS } from '../src/auth/password-policy.js';
import { createTestApp, closeTestApp } from './support/create-test-app.js';
import { nonexistentId } from './support/ids.js';
import { SQL_ADMIN_MODEL, type SqlAdminTestModel } from './support/sql-admin-model.js';
import {
  SQL_INSTITUTE_MODEL,
  type SqlInstituteTestModel,
} from './support/sql-institute-model.js';

describe('Institute applications (e2e)', () => {
  let app: NestExpressApplication | undefined;
  let adminModel: SqlAdminTestModel;
  let instituteModel: SqlInstituteTestModel;
  let passwordHash: string;

  const adminPassword = 'CorrectHorse9!';
  const adminEmail = 'admin@example.com';
  const successMessage = 'Thank you! The RE-DEFINE team will contact you.';
  const duplicateInstituteMessage =
    'We already have a registration for this company. Use the Contact page to share additional details.';
  const newPassword = 'InstitutePass1!';

  const validInstituteBody = {
    companyName: 'Sample Industries Ltd',
    contactPersonName: 'Sample Contact',
    email: 'hr@sample-industries.example',
    phone: '+92 21 00000000',
    industry: 'Manufacturing',
    requirements:
      'We are rolling out a new ERP and need change-management training for 300 staff.',
    consentAccepted: true,
    password: newPassword,
  };

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-only-jwt-secret-at-least-32-chars';
    process.env.JWT_EXPIRES_IN = '8h';
    process.env.COOKIE_SECURE = 'false';
    process.env.FRONTEND_ORIGINS = 'http://localhost:3000';
    process.env.TRUST_PROXY_HOPS = '1';

    app = await createTestApp();
    adminModel = app.get<SqlAdminTestModel>(SQL_ADMIN_MODEL);
    instituteModel = app.get<SqlInstituteTestModel>(SQL_INSTITUTE_MODEL);
    passwordHash = await argon2.hash(adminPassword, ARGON2_OPTIONS);
  }, 120_000);

  afterAll(async () => {
    await closeTestApp(app);
  }, 30_000);

  beforeEach(async () => {
    await instituteModel.deleteMany({});
    await adminModel.deleteMany({});
    await adminModel.create({
      email: adminEmail,
      name: 'Test Admin',
      passwordHash,
      isActive: true,
    });
  });

  function postInstituteApplication(
    ip: string,
    body: unknown,
    path = '/api/v1/institute-applications',
  ) {
    return request(app!.getHttpServer())
      .post(path)
      .set('X-Forwarded-For', ip)
      .send(body);
  }

  async function loginAndGetCookie(ip: string): Promise<string> {
    const response = await request(app!.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip)
      .send({ email: adminEmail, password: adminPassword })
      .expect(200);

    const setCookie = response.headers['set-cookie'] as
      | string[]
      | string
      | undefined;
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

  function adminGet(
    path: string,
    cookie: string,
    query?: Record<string, string>,
  ) {
    const url = query
      ? `/api/v1${path}?${new URLSearchParams(query).toString()}`
      : `/api/v1${path}`;

    return request(app!.getHttpServer()).get(url).set('Cookie', cookie);
  }

  function adminPatch(path: string, cookie: string | undefined, body: unknown) {
    const requestBuilder = request(app!.getHttpServer()).patch(
      `/api/v1${path}`,
    );

    return cookie
      ? requestBuilder.set('Cookie', cookie).send(body)
      : requestBuilder.send(body);
  }

  function adminPost(path: string, cookie: string | undefined, body?: unknown) {
    const requestBuilder = request(app!.getHttpServer()).post(
      `/api/v1${path}`,
    );
    const authenticated = cookie
      ? requestBuilder.set('Cookie', cookie)
      : requestBuilder;

    return body === undefined ? authenticated : authenticated.send(body);
  }

  async function seedInstituteApplication(options: {
    companyName: string;
    email: string;
    industry: string;
    status: ApplicationStatus;
    withPasswordHash?: boolean;
    tokenVersion?: number;
    isActive?: boolean;
    mustChangePassword?: boolean;
    approvedAt?: Date;
    reviewNote?: string;
  }) {
    return instituteModel.create({
      companyName: options.companyName,
      contactPersonName: 'Sample Contact',
      email: options.email,
      phone: '+92 21 00000000',
      industry: options.industry,
      requirements:
        'We are rolling out a new ERP and need change-management training for 300 staff.',
      consentAccepted: true,
      status: options.status,
      tokenVersion: options.tokenVersion ?? 0,
      isActive: options.isActive ?? true,
      mustChangePassword: options.mustChangePassword ?? false,
      ...(options.approvedAt ? { approvedAt: options.approvedAt } : {}),
      ...(options.reviewNote !== undefined
        ? { reviewNote: options.reviewNote }
        : {}),
      ...(options.withPasswordHash
        ? { passwordHash: await argon2.hash(newPassword, ARGON2_OPTIONS) }
        : {}),
    });
  }

  describe('POST /api/v1/institute-applications', () => {
    it('creates a pending institute application and stores an argon2id hash', async () => {
      const response = await postInstituteApplication(
        '10.60.0.1',
        validInstituteBody,
      ).expect(201);

      expect(response.body).toEqual({
        success: true,
        data: { id: expect.any(String), message: successMessage },
      });
      expect(successMessage).not.toMatch(/account/i);
      expect(JSON.stringify(response.body)).not.toContain(newPassword);
      expect(JSON.stringify(response.body)).not.toContain('passwordHash');

      const saved = await instituteModel
        .findOne({ email: validInstituteBody.email })
        .select('+passwordHash');
      expect(saved).not.toBeNull();
      expect(saved?.status).toBe(ApplicationStatus.Pending);
      expect(saved?.consentAccepted).toBe(true);
      expect(saved?.passwordHash).toBeDefined();
      expect(saved?.passwordHash).toMatch(/^\$argon2id\$/);
      expect(saved?.passwordHash).not.toBe(newPassword);
      expect(
        await argon2.verify(saved!.passwordHash!, newPassword),
      ).toBe(true);
    });

    it('rejects self-service status and account-field changes on registration', async () => {
      const response = await postInstituteApplication('10.60.1.5', {
        ...validInstituteBody,
        status: 'approved',
        isActive: false,
        tokenVersion: 99,
        approvedAt: new Date().toISOString(),
        passwordHash: 'attacker-controlled-hash',
      }).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        message: 'Validation failed',
      });
      const fields = (response.body.details ?? []).map(
        (detail: { field: string }) => detail.field,
      );
      expect(fields).toEqual(
        expect.arrayContaining(['status', 'isActive', 'tokenVersion', 'passwordHash']),
      );

      expect(await instituteModel.countDocuments({})).toBe(0);
      expect(
        await instituteModel.findOne({ email: validInstituteBody.email }),
      ).toBeNull();
    });

    it('returns 201 without saving when the honeypot website field is filled', async () => {
      const response = await postInstituteApplication('10.60.0.2', {
        ...validInstituteBody,
        website: 'https://spam.example',
      }).expect(201);

      expect(response.body).toEqual({
        success: true,
        data: { id: null, message: successMessage },
      });
      expect(await instituteModel.countDocuments()).toBe(0);
    });

    it('returns 409 with a friendly message when the company is already registered', async () => {
      await postInstituteApplication('10.60.0.3', validInstituteBody).expect(
        201,
      );

      const response = await postInstituteApplication('10.60.0.4', {
        ...validInstituteBody,
        companyName: 'SAMPLE   INDUSTRIES LTD',
      }).expect(409);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 409,
        message: duplicateInstituteMessage,
      });
    });

    it('returns 409 when the same email is used for a different company', async () => {
      await postInstituteApplication('10.60.0.5', validInstituteBody).expect(
        201,
      );

      const response = await postInstituteApplication('10.60.0.6', {
        ...validInstituteBody,
        companyName: 'Another Industries Ltd',
      }).expect(409);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 409,
      });
    });

    it('returns 422 when the password is missing', async () => {
      const { password: _ignored, ...withoutPassword } = validInstituteBody;
      const response = await postInstituteApplication(
        '10.60.1.1',
        withoutPassword,
      ).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        message: 'Validation failed',
      });
      expect(
        (response.body.details ?? []).some(
          (detail: { field: string }) => detail.field === 'password',
        ),
      ).toBe(true);
    });

    it('rejects confirmPassword because it is frontend-only', async () => {
      const response = await postInstituteApplication('10.60.1.2', {
        ...validInstituteBody,
        confirmPassword: newPassword,
      }).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        message: 'Validation failed',
      });
      expect(
        (response.body.details ?? []).some(
          (detail: { field: string }) => detail.field === 'confirmPassword',
        ),
      ).toBe(true);
      expect(await instituteModel.countDocuments()).toBe(0);
    });

    it('returns 422 for a password outside 8-128 characters', async () => {
      await postInstituteApplication('10.60.1.3', {
        ...validInstituteBody,
        password: 'short',
      }).expect(422);

      await postInstituteApplication('10.60.1.4', {
        ...validInstituteBody,
        password: 'x'.repeat(129),
      }).expect(422);

      expect(await instituteModel.countDocuments()).toBe(0);
    });

    it('returns 422 when the requirements are too short', async () => {
      const response = await postInstituteApplication('10.60.1.5', {
        ...validInstituteBody,
        requirements: 'short',
      }).expect(422);

      expect(
        (response.body.details ?? []).some(
          (detail: { field: string }) => detail.field === 'requirements',
        ),
      ).toBe(true);
    });

    it('returns 422 when the e-mail is invalid', async () => {
      const response = await postInstituteApplication('10.60.1.6', {
        ...validInstituteBody,
        email: 'not-an-email',
      }).expect(422);

      expect(
        (response.body.details ?? []).some(
          (detail: { field: string }) => detail.field === 'email',
        ),
      ).toBe(true);
    });

    it('returns 422 when consent was not accepted', async () => {
      const response = await postInstituteApplication('10.60.1.7', {
        ...validInstituteBody,
        consentAccepted: false,
      }).expect(422);

      expect(
        (response.body.details ?? []).some(
          (detail: { field: string }) => detail.field === 'consentAccepted',
        ),
      ).toBe(true);
    });

    it('does not expose the deprecated public business route', async () => {
      const response = await postInstituteApplication(
        '10.60.1.8',
        validInstituteBody,
        '/api/v1/business-applications',
      ).expect(404);

      expect(response.body.success).toBe(false);
      expect(await instituteModel.countDocuments()).toBe(0);
    });
  });

  describe('GET /api/v1/admin/institute-applications', () => {
    it('returns 401 without a valid admin cookie', async () => {
      const response = await request(app!.getHttpServer())
        .get('/api/v1/admin/institute-applications')
        .expect(401);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 401,
        path: '/api/v1/admin/institute-applications',
      });
    });

    it('returns a paginated list with meta and no password material', async () => {
      await seedInstituteApplication({
        companyName: 'Sample Industries Ltd',
        email: 'hr@sample-industries.example',
        industry: 'Manufacturing',
        status: ApplicationStatus.Pending,
        withPasswordHash: true,
      });

      const cookie = await loginAndGetCookie('10.60.2.1');
      const response = await adminGet(
        '/admin/institute-applications',
        cookie,
        { limit: '50' },
      ).expect(200);

      expect(response.body).toEqual({
        success: true,
        data: [
          expect.objectContaining({
            id: expect.any(String),
            companyName: 'Sample Industries Ltd',
            email: 'hr@sample-industries.example',
            status: 'pending',
          }),
        ],
        meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
      });
      expect(JSON.stringify(response.body)).not.toContain('passwordHash');
      expect(JSON.stringify(response.body)).not.toContain(newPassword);
    });

    it('searches across the allowed fields', async () => {
      await seedInstituteApplication({
        companyName: 'Sample Industries Ltd',
        email: 'hr@sample-industries.example',
        industry: 'Manufacturing',
        status: ApplicationStatus.Pending,
      });

      const cookie = await loginAndGetCookie('10.60.2.2');
      const response = await adminGet('/admin/institute-applications', cookie, {
        search: 'sample',
      }).expect(200);

      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0]).toEqual(
        expect.objectContaining({ companyName: 'Sample Industries Ltd' }),
      );
    });

    it('returns 400 for an invalid id', async () => {
      const cookie = await loginAndGetCookie('10.60.2.3');
      await request(app!.getHttpServer())
        .get('/api/v1/admin/institute-applications/invalid-id')
        .set('Cookie', cookie)
        .expect(400);
    });

    it('exposes account state fields without password material', async () => {
      const withPassword = await seedInstituteApplication({
        companyName: 'With Password Ltd',
        email: 'with-password@example.com',
        industry: 'Manufacturing',
        status: ApplicationStatus.Approved,
        withPasswordHash: true,
        isActive: false,
        mustChangePassword: true,
        approvedAt: new Date('2026-01-01T00:00:00.000Z'),
        reviewNote: 'Checked by admin',
      });
      await seedInstituteApplication({
        companyName: 'Legacy Ltd',
        email: 'legacy@example.com',
        industry: 'Manufacturing',
        status: ApplicationStatus.Pending,
      });

      const cookie = await loginAndGetCookie('10.60.2.6');
      const response = await adminGet('/admin/institute-applications', cookie, {
        limit: '50',
      }).expect(200);

      const withPasswordItem = response.body.data.find(
        (item: { id: string }) => item.id === withPassword._id.toString(),
      );
      const legacyItem = response.body.data.find(
        (item: { companyName: string }) => item.companyName === 'Legacy Ltd',
      );

      expect(withPasswordItem).toMatchObject({
        hasPassword: true,
        isActive: false,
        approvedAt: '2026-01-01T00:00:00.000Z',
        mustChangePassword: true,
        reviewNote: 'Checked by admin',
      });
      expect(legacyItem).toMatchObject({
        hasPassword: false,
        isActive: true,
        mustChangePassword: false,
      });
      expect(JSON.stringify(response.body)).not.toContain('passwordHash');
      expect(JSON.stringify(response.body)).not.toContain(newPassword);
    });
  });

  describe('GET /api/v1/admin/institute-applications/:id', () => {
    it('opens a legacy application without passwordHash', async () => {
      const created = await seedInstituteApplication({
        companyName: 'Legacy Industries Ltd',
        email: 'legacy@sample-industries.example',
        industry: 'Manufacturing',
        status: ApplicationStatus.Approved,
      });

      const cookie = await loginAndGetCookie('10.60.2.4');
      const response = await adminGet(
        `/admin/institute-applications/${created._id.toString()}`,
        cookie,
      ).expect(200);

      expect(response.body.data).toEqual(
        expect.objectContaining({
          id: created._id.toString(),
          email: 'legacy@sample-industries.example',
          status: 'approved',
        }),
      );
      expect(JSON.stringify(response.body)).not.toContain('passwordHash');
    });

    it('never includes a stored hash in the detail response', async () => {
      const created = await seedInstituteApplication({
        companyName: 'Sample Industries Ltd',
        email: 'hr@sample-industries.example',
        industry: 'Manufacturing',
        status: ApplicationStatus.Pending,
        withPasswordHash: true,
      });

      const cookie = await loginAndGetCookie('10.60.2.5');
      const response = await adminGet(
        `/admin/institute-applications/${created._id.toString()}`,
        cookie,
      ).expect(200);

      expect(response.body.data).not.toHaveProperty('passwordHash');
      expect(JSON.stringify(response.body)).not.toContain(newPassword);
    });

    it('returns account state fields and hasPassword false for a legacy application', async () => {
      const created = await seedInstituteApplication({
        companyName: 'Legacy Industries Ltd',
        email: 'legacy-detail@example.com',
        industry: 'Manufacturing',
        status: ApplicationStatus.Approved,
        approvedAt: new Date('2026-03-01T00:00:00.000Z'),
        reviewNote: 'Approved before migration',
      });

      const cookie = await loginAndGetCookie('10.60.2.7');
      const response = await adminGet(
        `/admin/institute-applications/${created._id.toString()}`,
        cookie,
      ).expect(200);

      expect(response.body.data).toMatchObject({
        hasPassword: false,
        isActive: true,
        approvedAt: '2026-03-01T00:00:00.000Z',
        mustChangePassword: false,
        reviewNote: 'Approved before migration',
      });
      expect(response.body.data).not.toHaveProperty('passwordHash');
      expect(JSON.stringify(response.body)).not.toContain(newPassword);
    });
  });

  describe('PATCH /api/v1/admin/institute-applications/:id', () => {
    it('returns 401 without a valid admin cookie', async () => {
      const response = await adminPatch(
        `/admin/institute-applications/${nonexistentId('institute')}`,
        undefined,
        { status: 'approved' },
      ).expect(401);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 401,
      });
    });

    it('updates the status and stamps the audit fields', async () => {
      const created = await seedInstituteApplication({
        companyName: 'Sample Industries Ltd',
        email: 'hr@sample-industries.example',
        industry: 'Manufacturing',
        status: ApplicationStatus.Pending,
        withPasswordHash: true,
      });

      const cookie = await loginAndGetCookie('10.60.3.1');
      const response = await adminPatch(
        `/admin/institute-applications/${created._id.toString()}`,
        cookie,
        { status: 'contacted', adminNotes: 'Call scheduled.' },
      ).expect(200);

      expect(response.body).toEqual({
        success: true,
        data: expect.objectContaining({
          id: created._id.toString(),
          status: 'contacted',
          adminNotes: 'Call scheduled.',
          statusUpdatedAt: expect.any(String),
          statusUpdatedBy: { id: expect.any(String), name: 'Test Admin' },
        }),
      });
      expect(JSON.stringify(response.body)).not.toContain('passwordHash');
      expect(JSON.stringify(response.body)).not.toContain(newPassword);
    });

    it('approves an institute without a password and stamps approval audit fields', async () => {
      const created = await seedInstituteApplication({
        companyName: 'No Password Ltd',
        email: 'no-password@example.com',
        industry: 'Manufacturing',
        status: ApplicationStatus.Pending,
      });
      const admin = await adminModel.findOne({ email: adminEmail });
      expect(admin).not.toBeNull();

      const cookie = await loginAndGetCookie('10.60.3.2');
      const response = await adminPatch(
        `/admin/institute-applications/${created._id.toString()}`,
        cookie,
        { status: 'approved' },
      ).expect(200);

      expect(response.body.data).toMatchObject({
        status: 'approved',
        hasPassword: false,
        approvedAt: expect.any(String),
        statusUpdatedBy: {
          id: String(admin!.id),
          name: 'Test Admin',
        },
      });
      expect(response.body.data).not.toHaveProperty('passwordHash');

      const saved = await instituteModel.findById(created._id);
      expect(saved?.status).toBe(ApplicationStatus.Approved);
      expect(saved?.approvedAt).toBeInstanceOf(Date);
      expect(String(saved?.approvedBy)).toBe(String(admin!.id));
    });

    it('bumps tokenVersion and keeps approval history when leaving approved', async () => {
      const approvedAt = new Date('2026-04-01T00:00:00.000Z');
      const created = await seedInstituteApplication({
        companyName: 'Approved Ltd',
        email: 'approved@example.com',
        industry: 'Manufacturing',
        status: ApplicationStatus.Approved,
        tokenVersion: 4,
        approvedAt,
      });
      const admin = await adminModel.findOne({ email: adminEmail });
      await instituteModel.updateOne(
        { _id: created._id },
        { $set: { approvedBy: admin!.id } },
      );

      const cookie = await loginAndGetCookie('10.60.3.3');
      const response = await adminPatch(
        `/admin/institute-applications/${created._id.toString()}`,
        cookie,
        { status: 'rejected' },
      ).expect(200);

      expect(response.body.data).toMatchObject({
        status: 'rejected',
        approvedAt: approvedAt.toISOString(),
      });

      const saved = await instituteModel.findById(created._id);
      expect(saved?.tokenVersion).toBe(5);
      expect(saved?.approvedAt?.toISOString()).toBe(approvedAt.toISOString());
      expect(String(saved?.approvedBy)).toBe(String(admin!.id));
    });

    it('stores a sanitized reviewNote', async () => {
      const created = await seedInstituteApplication({
        companyName: 'Review Note Ltd',
        email: 'review-note@example.com',
        industry: 'Manufacturing',
        status: ApplicationStatus.Pending,
      });

      const cookie = await loginAndGetCookie('10.60.3.4');
      const response = await adminPatch(
        `/admin/institute-applications/${created._id.toString()}`,
        cookie,
        { reviewNote: '<b>Verified</b> documents' },
      ).expect(200);

      expect(response.body.data.reviewNote).toBe('Verified documents');
      const saved = await instituteModel.findById(created._id);
      expect(saved?.reviewNote).toBe('Verified documents');
    });

    it('rejects invalid review notes, statuses, unknown fields and empty updates', async () => {
      const created = await seedInstituteApplication({
        companyName: 'Validation Ltd',
        email: 'validation@example.com',
        industry: 'Manufacturing',
        status: ApplicationStatus.Pending,
      });
      const path = `/admin/institute-applications/${created._id.toString()}`;
      const cookie = await loginAndGetCookie('10.60.3.5');

      const tooLong = await adminPatch(path, cookie, {
        reviewNote: 'x'.repeat(1001),
      }).expect(422);
      expect(
        (tooLong.body.details ?? []).some(
          (detail: { field: string }) => detail.field === 'reviewNote',
        ),
      ).toBe(true);

      await adminPatch(path, cookie, { status: 'unknown' }).expect(422);
      await adminPatch(path, cookie, {
        status: 'approved',
        unexpected: true,
      }).expect(422);

      const empty = await adminPatch(path, cookie, {}).expect(422);
      expect(empty.body.message).toContain('reviewNote');
    });
  });

  describe('PATCH /api/v1/admin/institute-applications/:id/account', () => {
    it('returns 401 without a valid admin cookie', async () => {
      const response = await adminPatch(
        `/admin/institute-applications/${nonexistentId('institute')}/account`,
        undefined,
        { isActive: false },
      ).expect(401);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 401,
      });
    });

    it('suspends and reactivates an institute account', async () => {
      const created = await seedInstituteApplication({
        companyName: 'Account Ltd',
        email: 'account@example.com',
        industry: 'Manufacturing',
        status: ApplicationStatus.Approved,
        tokenVersion: 2,
      });
      const path = `/admin/institute-applications/${created._id.toString()}/account`;
      const cookie = await loginAndGetCookie('10.60.4.1');

      const suspended = await adminPatch(path, cookie, {
        isActive: false,
      }).expect(200);
      expect(suspended.body.data).toMatchObject({
        isActive: false,
        status: 'approved',
      });

      let saved = await instituteModel.findById(created._id);
      expect(saved?.tokenVersion).toBe(3);

      const reactivated = await adminPatch(path, cookie, {
        isActive: true,
      }).expect(200);
      expect(reactivated.body.data.isActive).toBe(true);

      saved = await instituteModel.findById(created._id);
      expect(saved?.tokenVersion).toBe(3);
    });

    it('validates the id and account body', async () => {
      const created = await seedInstituteApplication({
        companyName: 'Account Validation Ltd',
        email: 'account-validation@example.com',
        industry: 'Manufacturing',
        status: ApplicationStatus.Pending,
      });
      const cookie = await loginAndGetCookie('10.60.4.2');

      await adminPatch(
        '/admin/institute-applications/invalid-id/account',
        cookie,
        { isActive: false },
      ).expect(400);

      const path = `/admin/institute-applications/${created._id.toString()}/account`;
      await adminPatch(path, cookie, { isActive: 'no' }).expect(422);
      await adminPatch(path, cookie, {
        isActive: false,
        unexpected: true,
      }).expect(422);
      await adminPatch(
        `/admin/institute-applications/${nonexistentId('institute')}/account`,
        cookie,
        { isActive: false },
      ).expect(404);
    });
  });

  describe('POST /api/v1/admin/institute-applications/:id/temporary-password', () => {
    it('returns 401 without a valid admin cookie', async () => {
      const response = await adminPost(
        `/admin/institute-applications/${nonexistentId('institute')}/temporary-password`,
        undefined,
      ).expect(401);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 401,
      });
    });

    it('issues a one-time password, hashes it and revokes sessions', async () => {
      const created = await seedInstituteApplication({
        companyName: 'Temporary Password Ltd',
        email: 'temporary-password@example.com',
        industry: 'Manufacturing',
        status: ApplicationStatus.Approved,
        tokenVersion: 3,
      });
      const id = created._id.toString();
      const path = `/admin/institute-applications/${id}/temporary-password`;
      const cookie = await loginAndGetCookie('10.60.5.1');

      const logSpy = vi
        .spyOn(Logger.prototype, 'log')
        .mockImplementation(() => undefined);
      let issued: any;
      try {
        issued = await adminPost(path, cookie).expect(200);
      } finally {
        logSpy.mockRestore();
      }

      expect(issued.headers['cache-control']).toBe('no-store');
      expect(Object.keys(issued.body.data)).toEqual(['temporaryPassword']);
      const temporaryPassword = issued.body.data.temporaryPassword as string;
      expect(typeof temporaryPassword).toBe('string');
      expect(temporaryPassword.length).toBeGreaterThanOrEqual(16);
      expect(logSpy.mock.calls.flat().join(' ')).not.toContain(
        temporaryPassword,
      );

      const saved = await instituteModel
        .findById(created._id)
        .select('+passwordHash');
      expect(saved?.passwordHash).toMatch(/^\$argon2id\$/);
      expect(saved?.passwordHash).not.toBe(temporaryPassword);
      expect(await argon2.verify(saved!.passwordHash!, temporaryPassword)).toBe(
        true,
      );
      expect(saved?.mustChangePassword).toBe(true);
      expect(saved?.tokenVersion).toBe(4);

      const list = await adminGet('/admin/institute-applications', cookie, {
        limit: '50',
      }).expect(200);
      const detail = await adminGet(
        `/admin/institute-applications/${id}`,
        cookie,
      ).expect(200);
      expect(JSON.stringify(list.body)).not.toContain(temporaryPassword);
      expect(JSON.stringify(detail.body)).not.toContain(temporaryPassword);
      expect(JSON.stringify(list.body)).not.toContain('passwordHash');
      expect(JSON.stringify(detail.body)).not.toContain('passwordHash');
      expect(
        list.body.data.find(
          (item: { id: string }) => item.id === id,
        ).hasPassword,
      ).toBe(true);
      expect(detail.body.data).toMatchObject({
        hasPassword: true,
        mustChangePassword: true,
      });

      const second = await adminPost(path, cookie).expect(200);
      expect(second.body.data.temporaryPassword).not.toBe(temporaryPassword);
      expect(JSON.stringify(second.body)).not.toContain(temporaryPassword);
    });

    it('validates the id and missing application', async () => {
      const cookie = await loginAndGetCookie('10.60.5.2');

      await adminPost(
        '/admin/institute-applications/invalid-id/temporary-password',
        cookie,
      ).expect(400);
      await adminPost(
        `/admin/institute-applications/${nonexistentId('institute')}/temporary-password`,
        cookie,
      ).expect(404);
    });
  });
});
