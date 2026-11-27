import type { NestExpressApplication } from '@nestjs/platform-express';
import argon2 from 'argon2';
import request from 'supertest';
import { ContactMessageStatus } from '../src/common/constants/status.js';
import { ARGON2_OPTIONS } from '../src/auth/password-policy.js';
import { createTestApp, closeTestApp } from './support/create-test-app.js';
import { nonexistentId } from './support/ids.js';
import { SQL_ADMIN_MODEL, type SqlAdminTestModel } from './support/sql-admin-model.js';
import {
  SQL_CONTACT_MODEL,
  type SqlContactTestDocument,
  type SqlContactTestModel,
} from './support/sql-contact-model.js';

describe('Contact messages (e2e)', () => {
  let app: NestExpressApplication | undefined;
  let adminModel: SqlAdminTestModel;
  let contactModel: SqlContactTestModel;
  let passwordHash: string;
  let adminId: string;

  const adminPassword = 'CorrectHorse9!';
  const adminEmail = 'admin@example.com';
  const successMessage =
    "Thank you for reaching out. We'll get back to you soon.";

  const validContactBody = {
    name: 'Sample Sender',
    email: 'sender@example.com',
    phone: '+92 321 0000000',
    subject: 'Leadership workshop enquiry',
    message:
      'Hello, we would like to know about customized leadership programs.',
    consentAccepted: true,
  };

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-only-jwt-secret-at-least-32-chars';
    process.env.JWT_EXPIRES_IN = '8h';
    process.env.COOKIE_SECURE = 'false';
    process.env.FRONTEND_ORIGINS = 'http://localhost:3000';
    process.env.TRUST_PROXY_HOPS = '1';

    app = await createTestApp();
    adminModel = app.get<SqlAdminTestModel>(SQL_ADMIN_MODEL);
    contactModel = app.get<SqlContactTestModel>(SQL_CONTACT_MODEL);
    passwordHash = await argon2.hash(adminPassword, ARGON2_OPTIONS);
  }, 120_000);

  afterAll(async () => {
    await closeTestApp(app);
  }, 30_000);

  beforeEach(async () => {
    await contactModel.deleteMany({});
    await adminModel.deleteMany({});
    await seedAdmin();
  });

  function postContact(ip: string, body: unknown) {
    return request(app!.getHttpServer())
      .post('/api/v1/contact-messages')
      .set('X-Forwarded-For', ip)
      .send(body);
  }

  async function seedAdmin(): Promise<void> {
    const admin = await adminModel.create({
      email: adminEmail,
      name: 'Test Admin',
      passwordHash,
      isActive: true,
    });

    adminId = String(admin.id);
  }

  async function loginAndGetCookie(ip: string): Promise<string> {
    const response = await request(app!.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip)
      .send({ email: adminEmail, password: adminPassword })
      .expect(200);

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

  async function seedContact(options: {
    name: string;
    email: string;
    subject: string;
    status: ContactMessageStatus;
    message?: string;
    createdAt?: Date;
  }): Promise<SqlContactTestDocument> {
    return contactModel.create({
      name: options.name,
      email: options.email,
      phone: '+92 321 0000000',
      subject: options.subject,
      message:
        options.message ??
        'Hello, we would like to know about customized leadership programs.',
      consentAccepted: true,
      status: options.status,
      ...(options.createdAt ? { createdAt: options.createdAt } : {}),
    });
  }

  describe('POST /api/v1/contact-messages', () => {
    it('creates a new message and returns the success message', async () => {
      const response = await postContact('10.60.0.1', validContactBody).expect(
        201,
      );

      expect(response.body).toEqual({
        success: true,
        data: { id: expect.any(String), message: successMessage },
      });

      const saved = await contactModel.findOne({
        email: validContactBody.email,
      });
      expect(saved).not.toBeNull();
      expect(saved?.status).toBe(ContactMessageStatus.New);
      expect(saved?.consentAccepted).toBe(true);
      expect(saved?.handledAt).toBeUndefined();
      expect(saved?.handledBy).toBeUndefined();
    });

    it('normalizes the e-mail and strips HTML from text fields', async () => {
      const response = await postContact('10.60.0.2', {
        ...validContactBody,
        email: '  SENDER@Example.COM ',
        name: '<b>Sample</b> Sender',
      }).expect(201);

      expect(response.body.data.id).toEqual(expect.any(String));

      const saved = await contactModel.findOne({
        email: 'sender@example.com',
      });
      expect(saved).not.toBeNull();
      expect(saved?.name).toBe('Sample Sender');
    });

    it('returns 201 without saving when the honeypot website field is filled', async () => {
      const response = await postContact('10.60.0.3', {
        ...validContactBody,
        name: 'Spam Bot',
        website: 'https://spam.example',
      }).expect(201);

      expect(response.body).toEqual({
        success: true,
        data: { id: null, message: successMessage },
      });

      expect(await contactModel.countDocuments()).toBe(0);
    });

    it('returns 422 when a required field is invalid', async () => {
      const response = await postContact('10.60.1.1', {
        ...validContactBody,
        message: 'Too short',
      }).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        error: 'Unprocessable Entity',
        message: 'Validation failed',
      });
      expect(
        (response.body.details ?? []).some(
          (detail: { field: string }) => detail.field === 'message',
        ),
      ).toBe(true);
    });

    it('returns 422 when the e-mail is invalid', async () => {
      const response = await postContact('10.60.1.2', {
        ...validContactBody,
        email: 'not-an-email',
      }).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        message: 'Validation failed',
      });
      expect(
        (response.body.details ?? []).some(
          (detail: { field: string }) => detail.field === 'email',
        ),
      ).toBe(true);
    });

    it('returns 422 when consent was not accepted', async () => {
      const response = await postContact('10.60.1.3', {
        ...validContactBody,
        consentAccepted: false,
      }).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        message: 'Validation failed',
      });
      expect(
        (response.body.details ?? []).some(
          (detail: { field: string }) => detail.field === 'consentAccepted',
        ),
      ).toBe(true);
    });

    it('returns 422 when the phone number is invalid', async () => {
      const response = await postContact('10.60.1.4', {
        ...validContactBody,
        phone: 'abc',
      }).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        message: 'Validation failed',
      });
      expect(
        (response.body.details ?? []).some(
          (detail: { field: string }) => detail.field === 'phone',
        ),
      ).toBe(true);
    });

    it('rejects unknown fields', async () => {
      const response = await postContact('10.60.1.5', {
        ...validContactBody,
        hacker: 'nope',
      }).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        message: 'Validation failed',
      });
      expect(
        (response.body.details ?? []).some(
          (detail: { field: string }) => detail.field === 'hacker',
        ),
      ).toBe(true);
    });

    it('returns 429 after the form limit is exceeded for an IP', async () => {
      const ip = '10.60.9.9';

      for (let attempt = 0; attempt < 5; attempt += 1) {
        await postContact(ip, {
          ...validContactBody,
          email: `sender${attempt}@example.com`,
        }).expect(201);
      }

      const response = await postContact(ip, {
        ...validContactBody,
        email: 'sender6@example.com',
      }).expect(429);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 429,
        error: 'Too Many Requests',
        path: '/api/v1/contact-messages',
      });
      expect(response.body.message).toEqual(expect.any(String));
    });
  });

  describe('GET /api/v1/admin/contact-messages', () => {
    it('returns 401 without a valid admin cookie', async () => {
      await seedContact({
        name: 'Alice Sender',
        email: 'alice@example.com',
        subject: 'Leadership',
        status: ContactMessageStatus.New,
      });

      const response = await request(app!.getHttpServer())
        .get('/api/v1/admin/contact-messages')
        .expect(401);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 401,
        path: '/api/v1/admin/contact-messages',
      });
    });

    it('returns a paginated list with meta', async () => {
      await seedContact({
        name: 'Alice Sender',
        email: 'alice@example.com',
        subject: 'Leadership',
        status: ContactMessageStatus.New,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      });
      await seedContact({
        name: 'Bob Sender',
        email: 'bob@example.com',
        subject: 'Consulting',
        status: ContactMessageStatus.Handled,
        createdAt: new Date('2026-01-02T00:00:00.000Z'),
      });

      const cookie = await loginAndGetCookie('10.60.2.1');
      const firstPage = await adminGet('/admin/contact-messages', cookie, {
        limit: '1',
      }).expect(200);

      expect(firstPage.body).toEqual({
        success: true,
        data: [
          expect.objectContaining({
            id: expect.any(String),
            name: 'Bob Sender',
            email: 'bob@example.com',
            subject: 'Consulting',
            status: 'handled',
          }),
        ],
        meta: { page: 1, limit: 1, total: 2, totalPages: 2 },
      });
    });

    it('filters the list by status', async () => {
      await seedContact({
        name: 'Alice Sender',
        email: 'alice@example.com',
        subject: 'Leadership',
        status: ContactMessageStatus.New,
      });
      await seedContact({
        name: 'Bob Sender',
        email: 'bob@example.com',
        subject: 'Consulting',
        status: ContactMessageStatus.Handled,
      });

      const cookie = await loginAndGetCookie('10.60.2.2');
      const response = await adminGet('/admin/contact-messages', cookie, {
        status: 'handled',
      }).expect(200);

      expect(response.body.meta).toEqual({
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
      });
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0]).toEqual(
        expect.objectContaining({ status: 'handled' }),
      );
    });

    it('searches name, e-mail and subject case-insensitively', async () => {
      await seedContact({
        name: 'Alice Sender',
        email: 'alice@example.com',
        subject: 'Leadership',
        status: ContactMessageStatus.New,
      });

      const cookie = await loginAndGetCookie('10.60.2.3');
      const byName = await adminGet('/admin/contact-messages', cookie, {
        search: 'alice',
      }).expect(200);
      const byEmail = await adminGet('/admin/contact-messages', cookie, {
        search: 'EXAMPLE.COM',
      }).expect(200);
      const bySubject = await adminGet('/admin/contact-messages', cookie, {
        search: 'leader',
      }).expect(200);

      expect(byName.body.data).toHaveLength(1);
      expect(byEmail.body.data).toHaveLength(1);
      expect(bySubject.body.data).toHaveLength(1);
    });

    it('escapes regex metacharacters so the search is literal', async () => {
      await seedContact({
        name: 'Bob Sender',
        email: 'bob@example.com',
        subject: 'Consulting',
        status: ContactMessageStatus.New,
      });

      const cookie = await loginAndGetCookie('10.60.2.4');
      const response = await adminGet('/admin/contact-messages', cookie, {
        search: '[Bb]ob',
      }).expect(200);

      expect(response.body.data).toHaveLength(0);
      expect(response.body.meta).toEqual({
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 0,
      });
    });

    it('treats % and _ as literal characters rather than SQL wildcards', async () => {
      await seedContact({
        name: 'Alice Sender',
        email: 'alice@example.com',
        subject: 'Leadership',
        status: ContactMessageStatus.New,
      });

      const cookie = await loginAndGetCookie('10.60.2.8');
      for (const search of ['%', '_']) {
        const response = await adminGet('/admin/contact-messages', cookie, {
          search,
        }).expect(200);

        expect(response.body.data).toHaveLength(0);
        expect(response.body.meta.total).toBe(0);
      }
    });

    it('keeps SQL injection payloads inert in search, sort and ids', async () => {
      await seedContact({
        name: 'Alice Sender',
        email: 'alice@example.com',
        subject: 'Leadership',
        status: ContactMessageStatus.New,
      });

      const cookie = await loginAndGetCookie('10.60.2.9');
      const injection = "' OR 1=1 --";

      const search = await adminGet('/admin/contact-messages', cookie, {
        search: injection,
      }).expect(200);
      expect(search.body.meta.total).toBe(0);

      await adminGet('/admin/contact-messages', cookie, {
        sortBy: `${injection}`,
      }).expect(422);
      await adminGet('/admin/contact-messages', cookie, {
        order: `${injection}`,
      }).expect(422);
      await request(app!.getHttpServer())
        .get(`/api/v1/admin/contact-messages/${encodeURIComponent(injection)}`)
        .set('Cookie', cookie)
        .expect(400);

      const stillThere = await adminGet('/admin/contact-messages', cookie).expect(
        200,
      );
      expect(stillThere.body.meta.total).toBe(1);
    });

    it('filters by the createdAt range', async () => {
      const cookie = await loginAndGetCookie('10.60.2.5');
      const response = await adminGet('/admin/contact-messages', cookie, {
        from: '2030-01-01',
      }).expect(200);

      expect(response.body.meta).toEqual({
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 0,
      });
      expect(response.body.data).toHaveLength(0);
    });

    it('returns 400 for an invalid id', async () => {
      const cookie = await loginAndGetCookie('10.60.2.6');
      await request(app!.getHttpServer())
        .get('/api/v1/admin/contact-messages/not-a-valid-id')
        .set('Cookie', cookie)
        .expect(400);
    });

    it('returns 404 for an unknown message', async () => {
      const cookie = await loginAndGetCookie('10.60.2.7');
      await request(app!.getHttpServer())
        .get(`/api/v1/admin/contact-messages/${nonexistentId('contact')}`)
        .set('Cookie', cookie)
        .expect(404);
    });
  });

  describe('GET /api/v1/admin/contact-messages/:id', () => {
    it('returns the full detail of the message', async () => {
      const created = await seedContact({
        name: 'Alice Sender',
        email: 'alice@example.com',
        subject: 'Leadership',
        status: ContactMessageStatus.New,
      });

      const cookie = await loginAndGetCookie('10.60.3.1');
      const response = await adminGet(
        `/admin/contact-messages/${created._id.toString()}`,
        cookie,
      ).expect(200);

      expect(response.body).toEqual({
        success: true,
        data: expect.objectContaining({
          id: created._id.toString(),
          name: 'Alice Sender',
          email: 'alice@example.com',
          phone: '+92 321 0000000',
          subject: 'Leadership',
          message:
            'Hello, we would like to know about customized leadership programs.',
          consentAccepted: true,
          status: 'new',
        }),
      });

      expect(response.body.data.handledAt).toBeUndefined();
      expect(response.body.data.handledBy).toBeUndefined();
    });

    it('returns 401 without a valid admin cookie', async () => {
      const response = await request(app!.getHttpServer())
        .get(`/api/v1/admin/contact-messages/${nonexistentId('contact')}`)
        .expect(401);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 401,
      });
    });
  });

  describe('PATCH /api/v1/admin/contact-messages/:id', () => {
    it('returns 401 without a valid admin cookie', async () => {
      const response = await adminPatch(
        `/admin/contact-messages/${nonexistentId('contact')}`,
        undefined,
        { status: 'handled' },
      ).expect(401);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 401,
      });
    });

    it('returns 422 when status is missing', async () => {
      const created = await seedContact({
        name: 'Alice Sender',
        email: 'alice@example.com',
        subject: 'Leadership',
        status: ContactMessageStatus.New,
      });

      const cookie = await loginAndGetCookie('10.60.4.1');
      const response = await adminPatch(
        `/admin/contact-messages/${created._id.toString()}`,
        cookie,
        {},
      ).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        message: 'Validation failed',
      });
      expect(
        (response.body.details ?? []).some(
          (detail: { field: string }) => detail.field === 'status',
        ),
      ).toBe(true);
    });

    it('returns 422 when status is not new or handled', async () => {
      const created = await seedContact({
        name: 'Alice Sender',
        email: 'alice@example.com',
        subject: 'Leadership',
        status: ContactMessageStatus.New,
      });

      const cookie = await loginAndGetCookie('10.60.4.2');
      const response = await adminPatch(
        `/admin/contact-messages/${created._id.toString()}`,
        cookie,
        { status: 'pending' },
      ).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        message: 'Validation failed',
      });
    });

    it('marks a message as handled and stamps the audit fields', async () => {
      const created = await seedContact({
        name: 'Alice Sender',
        email: 'alice@example.com',
        subject: 'Leadership',
        status: ContactMessageStatus.New,
      });

      const cookie = await loginAndGetCookie('10.60.4.3');
      const response = await adminPatch(
        `/admin/contact-messages/${created._id.toString()}`,
        cookie,
        { status: 'handled' },
      ).expect(200);

      expect(response.body).toEqual({
        success: true,
        data: expect.objectContaining({
          id: created._id.toString(),
          status: 'handled',
          handledAt: expect.any(String),
          handledBy: { id: adminId, name: 'Test Admin' },
        }),
      });

      const saved = await contactModel.findById(created._id);
      expect(saved?.status).toBe(ContactMessageStatus.Handled);
      expect(saved?.handledAt).toBeInstanceOf(Date);
      expect(saved?.handledBy?.id).toBe(adminId);
    });

    it('reopens a handled message and clears the audit fields', async () => {
      const created = await seedContact({
        name: 'Alice Sender',
        email: 'alice@example.com',
        subject: 'Leadership',
        status: ContactMessageStatus.New,
      });

      const cookie = await loginAndGetCookie('10.60.4.4');
      await adminPatch(
        `/admin/contact-messages/${created._id.toString()}`,
        cookie,
        { status: 'handled' },
      ).expect(200);

      const response = await adminPatch(
        `/admin/contact-messages/${created._id.toString()}`,
        cookie,
        { status: 'new' },
      ).expect(200);

      expect(response.body).toEqual({
        success: true,
        data: expect.objectContaining({
          id: created._id.toString(),
          status: 'new',
        }),
      });
      expect(response.body.data.handledAt).toBeUndefined();
      expect(response.body.data.handledBy).toBeUndefined();

      const saved = await contactModel.findById(created._id);
      expect(saved?.handledAt).toBeUndefined();
      expect(saved?.handledBy).toBeUndefined();
    });

    it('returns 404 for an unknown message', async () => {
      const cookie = await loginAndGetCookie('10.60.4.5');
      await adminPatch(
        `/admin/contact-messages/${nonexistentId('contact')}`,
        cookie,
        { status: 'handled' },
      ).expect(404);
    });

    it('returns 400 for an invalid id', async () => {
      const cookie = await loginAndGetCookie('10.60.4.6');
      await adminPatch('/admin/contact-messages/not-a-valid-id', cookie, {
        status: 'handled',
      }).expect(400);
    });
  });
});
