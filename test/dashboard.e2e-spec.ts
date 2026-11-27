import type { NestExpressApplication } from '@nestjs/platform-express';
import argon2 from 'argon2';
import request from 'supertest';
import {
  ApplicationStatus,
  ContactMessageStatus,
} from '../src/common/constants/status.js';
import {
  ProgramSource,
  ProgramStatus,
} from '../src/programs/programs.constants.js';
import { ARGON2_OPTIONS } from '../src/auth/password-policy.js';
import {
  SQL_CATEGORY_MODEL,
  SQL_LOCATION_MODEL,
  type SqlCategoryTestModel,
  type SqlLocationTestModel,
} from './support/sql-reference-model.js';
import { createTestApp, closeTestApp } from './support/create-test-app.js';
import { SQL_ADMIN_MODEL, type SqlAdminTestModel } from './support/sql-admin-model.js';
import { SQL_CONTACT_MODEL, type SqlContactTestModel } from './support/sql-contact-model.js';
import {
  SQL_INSTITUTE_MODEL,
  type SqlInstituteTestModel,
} from './support/sql-institute-model.js';
import {
  SQL_TRAINER_MODEL,
  type SqlTrainerTestModel,
} from './support/sql-trainer-model.js';
import {
  SQL_PROGRAM_MODEL,
  type SqlProgramTestModel,
} from './support/sql-program-model.js';

describe('Dashboard stats (e2e)', () => {
  let app: NestExpressApplication | undefined;
  let adminModel: SqlAdminTestModel;
  let trainerModel: SqlTrainerTestModel;
  let instituteModel: SqlInstituteTestModel;
  let contactModel: SqlContactTestModel;
  let categoryModel: SqlCategoryTestModel;
  let locationModel: SqlLocationTestModel;
  let programModel: SqlProgramTestModel;
  let passwordHash: string;
  let fixtureCategoryId: string;
  let fixtureLocationId: string;

  const adminPassword = 'CorrectHorse9!';
  const adminEmail = 'admin@example.com';

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-only-jwt-secret-at-least-32-chars';
    process.env.JWT_EXPIRES_IN = '8h';
    process.env.COOKIE_SECURE = 'false';
    process.env.FRONTEND_ORIGINS = 'http://localhost:3000';
    process.env.TRUST_PROXY_HOPS = '1';

    app = await createTestApp();
    adminModel = app.get<SqlAdminTestModel>(SQL_ADMIN_MODEL);
    trainerModel = app.get<SqlTrainerTestModel>(SQL_TRAINER_MODEL);
    instituteModel = app.get<SqlInstituteTestModel>(SQL_INSTITUTE_MODEL);
    contactModel = app.get<SqlContactTestModel>(SQL_CONTACT_MODEL);
    categoryModel = app.get<SqlCategoryTestModel>(SQL_CATEGORY_MODEL);
    locationModel = app.get<SqlLocationTestModel>(SQL_LOCATION_MODEL);
    programModel = app.get<SqlProgramTestModel>(SQL_PROGRAM_MODEL);
    passwordHash = await argon2.hash(adminPassword, ARGON2_OPTIONS);
  }, 120_000);

  afterAll(async () => {
    await closeTestApp(app);
  }, 30_000);

  beforeEach(async () => {
    await trainerModel.deleteMany({});
    await instituteModel.deleteMany({});
    await contactModel.deleteMany({});
    await categoryModel.deleteMany({});
    await locationModel.deleteMany({});
    await programModel.deleteMany({});
    await adminModel.deleteMany({});
    const [category, location] = await Promise.all([
      categoryModel.create({ name: 'Open Enrollment', nameKey: 'open enrollment', slug: 'open-enrollment' }),
      locationModel.create({ name: 'Karachi', nameKey: 'karachi', slug: 'karachi' }),
    ]);
    fixtureCategoryId = category.id;
    fixtureLocationId = location.id;
    await seedAdmin();
  });

  async function seedAdmin(): Promise<void> {
    await adminModel.create({
      email: adminEmail,
      name: 'Test Admin',
      passwordHash,
      isActive: true,
    });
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

  async function seedTrainer(
    index: number,
    status: ApplicationStatus,
  ): Promise<void> {
    await trainerModel.create({
      fullName: `Trainer ${index}`,
      email: `trainer${index}@example.com`,
      phone: '+92 300 0000000',
      city: 'Karachi',
      expertise: 'Leadership',
      yearsOfExperience: 7,
      qualifications: 'MBA; certified facilitator',
      introduction:
        'I design and deliver interactive leadership workshops for mid-level managers.',
      consentAccepted: true,
      status,
      createdAt: new Date(`2026-01-0${index}T00:00:00.000Z`),
    });
  }

  async function seedInstitute(
    index: number,
    status: ApplicationStatus,
  ): Promise<void> {
    await instituteModel.create({
      companyName: `Institute ${index}`,
      contactPersonName: 'Contact Person',
      email: `institute${index}@example.com`,
      phone: '+92 300 0000000',
      industry: 'Technology',
      requirements: 'We need a tailored leadership programme for our managers.',
      consentAccepted: true,
      status,
      createdAt: new Date(`2026-01-0${index}T00:00:00.000Z`),
    });
  }

  async function seedContact(
    index: number,
    status: ContactMessageStatus,
  ): Promise<void> {
    await contactModel.create({
      name: `Contact ${index}`,
      email: `contact${index}@example.com`,
      subject: `Subject ${index}`,
      message:
        'Hello, we would like to know about customized leadership programs.',
      consentAccepted: true,
      status,
      createdAt: new Date(`2026-01-0${index}T00:00:00.000Z`),
    });
  }

  async function seedProgram(
    index: number,
    status: ProgramStatus,
  ): Promise<void> {
    await programModel.create({
      title: `Dashboard Program ${index}`,
      slug: `dashboard-program-${index}`,
      category: fixtureCategoryId,
      description:
        'A valid program description used only to verify dashboard program counts.',
      shortDescription: 'Dashboard program fixture',
      startDate: new Date('2026-02-01T00:00:00.000Z'),
      startTime: '09:00',
      location: fixtureLocationId,
      totalSeats: 20,
      totalDays: 1,
      price: 1000,
      currency: 'PKR',
      source: ProgramSource.Admin,
      status,
      isPublished: status === ProgramStatus.Approved,
    });
  }

  async function seedFixtures(): Promise<void> {
    await seedTrainer(1, ApplicationStatus.Pending);
    await seedTrainer(2, ApplicationStatus.Pending);
    await seedTrainer(3, ApplicationStatus.Pending);
    await seedTrainer(4, ApplicationStatus.Contacted);
    await seedTrainer(5, ApplicationStatus.Approved);
    await seedTrainer(6, ApplicationStatus.Rejected);

    await seedInstitute(1, ApplicationStatus.Pending);
    await seedInstitute(2, ApplicationStatus.Pending);
    await seedInstitute(3, ApplicationStatus.Contacted);
    await seedInstitute(4, ApplicationStatus.Approved);

    await seedContact(1, ContactMessageStatus.New);
    await seedContact(2, ContactMessageStatus.New);
    await seedContact(3, ContactMessageStatus.Handled);

    await seedProgram(1, ProgramStatus.Pending);
    await seedProgram(2, ProgramStatus.Pending);
    await seedProgram(3, ProgramStatus.Approved);
    await seedProgram(4, ProgramStatus.Rejected);
  }

  describe('GET /api/v1/admin/dashboard/stats', () => {
    it('returns 401 without a valid admin cookie', async () => {
      const response = await request(app!.getHttpServer())
        .get('/api/v1/admin/dashboard/stats')
        .expect(401);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 401,
        path: '/api/v1/admin/dashboard/stats',
      });
    });

    it('returns zeroed counts and empty recent lists when there is no data', async () => {
      const cookie = await loginAndGetCookie('10.70.1.1');
      const response = await request(app!.getHttpServer())
        .get('/api/v1/admin/dashboard/stats')
        .set('Cookie', cookie)
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: {
          trainerApplications: {
            total: 0,
            pending: 0,
            contacted: 0,
            approved: 0,
            rejected: 0,
          },
          instituteApplications: {
            total: 0,
            pending: 0,
            contacted: 0,
            approved: 0,
            rejected: 0,
          },
          contactMessages: { total: 0, new: 0, handled: 0 },
          programs: { total: 0, pending: 0, approved: 0, rejected: 0 },
          recent: {
            trainerApplications: [],
            instituteApplications: [],
            contactMessages: [],
          },
        },
      });
    });

    it('returns status counts and the five most recent items per collection', async () => {
      await seedFixtures();

      const cookie = await loginAndGetCookie('10.70.1.2');
      const response = await request(app!.getHttpServer())
        .get('/api/v1/admin/dashboard/stats')
        .set('Cookie', cookie)
        .expect(200);

      const { data } = response.body;

      expect(data.trainerApplications).toEqual({
        total: 6,
        pending: 3,
        contacted: 1,
        approved: 1,
        rejected: 1,
      });
      expect(data.instituteApplications).toEqual({
        total: 4,
        pending: 2,
        contacted: 1,
        approved: 1,
        rejected: 0,
      });
      expect(data.contactMessages).toEqual({
        total: 3,
        new: 2,
        handled: 1,
      });
      expect(data.programs).toEqual({
        total: 4,
        pending: 2,
        approved: 1,
        rejected: 1,
      });
      expect(Object.keys(data).sort()).toEqual([
        'contactMessages',
        'instituteApplications',
        'programs',
        'recent',
        'trainerApplications',
      ]);

      expect(data.recent.trainerApplications).toHaveLength(5);
      expect(data.recent.trainerApplications[0]).toEqual({
        id: expect.any(String),
        fullName: 'Trainer 6',
        status: 'rejected',
        createdAt: '2026-01-06T00:00:00.000Z',
      });
      expect(data.recent.trainerApplications[4]).toEqual(
        expect.objectContaining({ fullName: 'Trainer 2' }),
      );
      expect(Object.keys(data.recent.trainerApplications[0]).sort()).toEqual([
        'createdAt',
        'fullName',
        'id',
        'status',
      ]);

      expect(data.recent.instituteApplications).toHaveLength(4);
      expect(data.recent.instituteApplications[0]).toEqual({
        id: expect.any(String),
        companyName: 'Institute 4',
        status: 'approved',
        createdAt: '2026-01-04T00:00:00.000Z',
      });
      expect(Object.keys(data.recent.instituteApplications[0]).sort()).toEqual([
        'companyName',
        'createdAt',
        'id',
        'status',
      ]);

      expect(data.recent.contactMessages).toHaveLength(3);
      expect(data.recent.contactMessages[0]).toEqual({
        id: expect.any(String),
        name: 'Contact 3',
        subject: 'Subject 3',
        status: 'handled',
        createdAt: '2026-01-03T00:00:00.000Z',
      });
      expect(Object.keys(data.recent.contactMessages[0]).sort()).toEqual([
        'createdAt',
        'id',
        'name',
        'status',
        'subject',
      ]);
    });
  });
});
