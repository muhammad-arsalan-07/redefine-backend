import type { NestExpressApplication } from '@nestjs/platform-express';
import argon2 from 'argon2';
import request from 'supertest';
import { ARGON2_OPTIONS } from '../src/auth/password-policy.js';
import { ApplicationStatus } from '../src/common/constants/status.js';
import { INSTITUTE_AUTH_COOKIE_NAME } from '../src/institute-auth/institute-auth.constants.js';
import {
  ProgramSource,
  ProgramStatus,
} from '../src/programs/programs.constants.js';
import {
  SQL_PROGRAM_MODEL,
  type SqlProgramTestModel,
} from './support/sql-program-model.js';
import { createTestApp, closeTestApp } from './support/create-test-app.js';
import { fixtureToken, nonexistentId } from './support/ids.js';
import {
  SQL_CATEGORY_MODEL,
  SQL_LOCATION_MODEL,
  type SqlCategoryTestModel,
  type SqlLocationTestModel,
} from './support/sql-reference-model.js';
import { SQL_ADMIN_MODEL, type SqlAdminTestModel } from './support/sql-admin-model.js';
import {
  SQL_INSTITUTE_MODEL,
  type SqlInstituteTestModel,
} from './support/sql-institute-model.js';

describe('Admin categories (e2e)', () => {
  let app: NestExpressApplication | undefined;
  let categoryModel: SqlCategoryTestModel;
  let locationModel: SqlLocationTestModel;
  let programModel: SqlProgramTestModel;
  let instituteModel: SqlInstituteTestModel;
  let adminModel: SqlAdminTestModel;
  let adminCookie: string;
  let instituteCookie: string;
  let adminPasswordHash: string;
  let institutePasswordHash: string;
  let fixtureLocationId: string;
  let ipCounter = 0;

  const adminPassword = 'CorrectHorse9!';
  const institutePassword = 'InstitutePass1!';
  const otherId = nonexistentId('category');

  function nextIp(): string {
    ipCounter += 1;
    return `10.77.${Math.floor(ipCounter / 250) % 250}.${(ipCounter % 250) + 1}`;
  }

  function getCookie(response: request.Response, name: string): string {
    const setCookie = response.headers['set-cookie'] as string[] | string | undefined;
    const cookies = setCookie
      ? Array.isArray(setCookie)
        ? setCookie
        : [setCookie]
      : [];
    const cookie = cookies.find((entry) => entry.startsWith(`${name}=`));
    if (!cookie) throw new Error(`Cookie ${name} missing from response`);
    return cookie.split(';')[0];
  }

  async function loginAdmin(): Promise<string> {
    const response = await request(app!.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', nextIp())
      .send({ email: 'admin@example.com', password: adminPassword })
      .expect(200);
    return getCookie(response, 'rd_admin_token');
  }

  async function loginInstitute(): Promise<string> {
    const response = await request(app!.getHttpServer())
      .post('/api/v1/institute/auth/login')
      .set('X-Forwarded-For', nextIp())
      .send({ email: 'inst@example.com', password: institutePassword })
      .expect(200);
    return getCookie(response, INSTITUTE_AUTH_COOKIE_NAME);
  }

  async function seedProgram(categoryId: string): Promise<void> {
    await programModel.collection.insertOne({
      title: `Fixture ${categoryId.slice(-6)}`,
      slug: `fixture-${categoryId.slice(-6)}-${fixtureToken().slice(-6)}`,
      category: categoryId,
      description:
        'A practical leadership development workshop for junior and mid-level managers across corporate teams.',
      shortDescription: 'A practical leadership development workshop.',
      startDate: new Date('2026-12-01T00:00:00.000Z'),
      startTime: '09:30',
      location: fixtureLocationId,
      totalSeats: 20,
      totalDays: 1,
      price: 1000,
      currency: 'PKR',
      source: ProgramSource.Admin,
      status: ProgramStatus.Approved,
      isPublished: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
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
    categoryModel = app.get<SqlCategoryTestModel>(SQL_CATEGORY_MODEL);
    locationModel = app.get<SqlLocationTestModel>(SQL_LOCATION_MODEL);
    programModel = app.get<SqlProgramTestModel>(SQL_PROGRAM_MODEL);
    instituteModel = app.get<SqlInstituteTestModel>(SQL_INSTITUTE_MODEL);
    adminModel = app.get<SqlAdminTestModel>(SQL_ADMIN_MODEL);
    adminPasswordHash = await argon2.hash(adminPassword, ARGON2_OPTIONS);
    institutePasswordHash = await argon2.hash(institutePassword, ARGON2_OPTIONS);
  }, 120_000);

  afterAll(async () => {
    await closeTestApp(app);
  }, 30_000);

  beforeEach(async () => {
    await Promise.all([
      categoryModel.deleteMany({}),
      locationModel.deleteMany({}),
      programModel.deleteMany({}),
      instituteModel.deleteMany({}),
      adminModel.deleteMany({}),
    ]);

    const fixtureLocation = await locationModel.create({
      name: 'Lahore',
      nameKey: 'lahore',
      slug: 'lahore',
    });
    fixtureLocationId = fixtureLocation.id;

    await adminModel.create({
      email: 'admin@example.com',
      name: 'Test Admin',
      passwordHash: adminPasswordHash,
      isActive: true,
    });
    await instituteModel.create({
      companyName: 'Institute One',
      contactPersonName: 'Contact One',
      email: 'inst@example.com',
      phone: '+92 21 00000000',
      industry: 'Manufacturing',
      requirements:
        'We are rolling out a new ERP and need change-management training for 300 staff.',
      consentAccepted: true,
      status: ApplicationStatus.Approved,
      isActive: true,
      passwordHash: institutePasswordHash,
      mustChangePassword: false,
    });

    adminCookie = await loginAdmin();
    instituteCookie = await loginInstitute();
  });

  it('rejects unauthenticated and institute-cookie requests', async () => {
    const routes = [
      { method: 'get', path: '/api/v1/admin/categories' },
      { method: 'post', path: '/api/v1/admin/categories', body: { name: 'X' } },
      { method: 'patch', path: `/api/v1/admin/categories/${otherId}`, body: { name: 'X' } },
      { method: 'delete', path: `/api/v1/admin/categories/${otherId}` },
    ] as const;

    for (const route of routes) {
      const unauth = request(app!.getHttpServer())[route.method](route.path)
        .set('X-Forwarded-For', nextIp());
      if ('body' in route) unauth.send(route.body);
      const unauthRes = await unauth;
      expect(unauthRes.status, `unauth ${route.method} ${route.path}`).toBe(401);

      const inst = request(app!.getHttpServer())[route.method](route.path)
        .set('X-Forwarded-For', nextIp())
        .set('Cookie', instituteCookie);
      if ('body' in route) inst.send(route.body);
      const instRes = await inst;
      expect(instRes.status, `inst ${route.method} ${route.path}`).toBe(401);
    }
  });

  it('creates, lists, renames, and deletes categories', async () => {
    const createRes = await request(app!.getHttpServer())
      .post('/api/v1/admin/categories')
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .send({ name: '  Executive   &  Team   Retreats  ' })
      .expect(201);

    expect(createRes.body.data).toMatchObject({
      name: 'Executive & Team Retreats',
      programCount: 0,
    });
    expect(createRes.body.data.slug).toEqual(expect.any(String));
    expect(createRes.body.data.id).toEqual(expect.any(String));

    const id = createRes.body.data.id as string;
    const slug = createRes.body.data.slug as string;

    const listRes = await request(app!.getHttpServer())
      .get('/api/v1/admin/categories')
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .expect(200);

    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.data[0]).toMatchObject({ id, name: 'Executive & Team Retreats', slug, programCount: 0 });

    const renameRes = await request(app!.getHttpServer())
      .patch(`/api/v1/admin/categories/${id}`)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .send({ name: 'Executive & Team Retreats Updated' })
      .expect(200);

    expect(renameRes.body.data.name).toBe('Executive & Team Retreats Updated');
    expect(renameRes.body.data.slug).toBe(slug);

    await request(app!.getHttpServer())
      .delete(`/api/v1/admin/categories/${id}`)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .expect(200);

    const afterDelete = await request(app!.getHttpServer())
      .get('/api/v1/admin/categories')
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .expect(200);
    expect(afterDelete.body.data).toHaveLength(0);
  });

  it('rejects case-insensitive duplicate names on create and rename', async () => {
    const first = await request(app!.getHttpServer())
      .post('/api/v1/admin/categories')
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .send({ name: 'Professional Coaching' })
      .expect(201);

    await request(app!.getHttpServer())
      .post('/api/v1/admin/categories')
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .send({ name: 'professional   coaching' })
      .expect(409);

    const second = await request(app!.getHttpServer())
      .post('/api/v1/admin/categories')
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .send({ name: 'AI Programs' })
      .expect(201);

    await request(app!.getHttpServer())
      .patch(`/api/v1/admin/categories/${second.body.data.id}`)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .send({ name: 'PROFESSIONAL COACHING' })
      .expect(409);

    expect(first.body.data.slug).toEqual(expect.any(String));
  });

  it('rejects Unicode case-insensitive duplicate names', async () => {
    await request(app!.getHttpServer())
      .post('/api/v1/admin/categories')
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .send({ name: 'Café Leadership' })
      .expect(201);

    await request(app!.getHttpServer())
      .post('/api/v1/admin/categories')
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .send({ name: 'CAFÉ   LEADERSHIP' })
      .expect(409);
  });

  it('allows only one of two concurrent duplicate creates', async () => {
    const [first, second] = await Promise.all([
      request(app!.getHttpServer())
        .post('/api/v1/admin/categories')
        .set('Cookie', adminCookie)
        .set('X-Forwarded-For', nextIp())
        .send({ name: 'Concurrent Category' }),
      request(app!.getHttpServer())
        .post('/api/v1/admin/categories')
        .set('Cookie', adminCookie)
        .set('X-Forwarded-For', nextIp())
        .send({ name: 'concurrent   category' }),
    ]);

    expect([first.status, second.status].sort((a, b) => a - b)).toEqual([201, 409]);
  });

  it('strips HTML from names on create and rename', async () => {
    const createRes = await request(app!.getHttpServer())
      .post('/api/v1/admin/categories')
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .send({ name: '<b>Leadership</b> <script>alert(1)</script> Lab' })
      .expect(201);

    expect(createRes.body.data.name).not.toContain('<');
    expect(createRes.body.data.name).not.toContain('alert(1)');

    const renameRes = await request(app!.getHttpServer())
      .patch(`/api/v1/admin/categories/${createRes.body.data.id}`)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .send({ name: '<i>Team</i> Coaching' })
      .expect(200);

    expect(renameRes.body.data.name).not.toContain('<');
    expect(renameRes.body.data.name).not.toContain('>');
  });

  it('keeps slug stable on rename', async () => {
    const createRes = await request(app!.getHttpServer())
      .post('/api/v1/admin/categories')
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .send({ name: 'Open Enrollment Programs' })
      .expect(201);

    const id = createRes.body.data.id as string;
    const slug = createRes.body.data.slug as string;

    const renameRes = await request(app!.getHttpServer())
      .patch(`/api/v1/admin/categories/${id}`)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .send({ name: 'Open Enrollment' })
      .expect(200);

    expect(renameRes.body.data.slug).toBe(slug);
  });

  it('blocks delete when programs use the category and reports count', async () => {
    const createRes = await request(app!.getHttpServer())
      .post('/api/v1/admin/categories')
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .send({ name: 'In Use Category' })
      .expect(201);

    const id = createRes.body.data.id as string;
    await seedProgram(id);
    await seedProgram(id);

    const deleteRes = await request(app!.getHttpServer())
      .delete(`/api/v1/admin/categories/${createRes.body.data.id}`)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .expect(409);

    expect(deleteRes.body.message).toContain('2');
    expect(deleteRes.body.message).toContain('program');
    expect(await categoryModel.countDocuments({ _id: createRes.body.data.id })).toBe(1);
  });
});
