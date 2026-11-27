import type { NestExpressApplication } from '@nestjs/platform-express';
import argon2 from 'argon2';
import request from 'supertest';
import {
  OrganizationSize,
  RegistrationType,
} from '../src/common/constants/registration.js';
import { ApplicationStatus } from '../src/common/constants/status.js';
import { ARGON2_OPTIONS } from '../src/auth/password-policy.js';
import { createTestApp, closeTestApp } from './support/create-test-app.js';
import { SQL_ADMIN_MODEL, type SqlAdminTestModel } from './support/sql-admin-model.js';
import { nonexistentId } from './support/ids.js';
import {
  SQL_TRAINER_MODEL,
  type SqlTrainerTestModel,
} from './support/sql-trainer-model.js';

describe('Trainer applications (e2e)', () => {
  let app: NestExpressApplication | undefined;
  let adminModel: SqlAdminTestModel;
  let trainerModel: SqlTrainerTestModel;
  let passwordHash: string;

  const adminPassword = 'CorrectHorse9!';
  const adminEmail = 'admin@example.com';
  const successMessage = 'Thank you! The RE-DEFINE team will contact you.';
  const duplicateTrainerMessage =
    "We've already received an application from this email. Our team will be in touch.";

  const validIndividualBody = {
    registrationType: 'individual',
    fullName: 'Sample Applicant',
    email: 'applicant@example.com',
    phone: '+92 300 0000000',
    city: 'Karachi',
    professionalTitle: 'Learning & Development Consultant',
    expertise: 'Leadership development, soft skills',
    yearsOfExperience: 7,
    keySkills: ['Leadership development', 'Facilitation'],
    introduction:
      'I design and deliver interactive leadership workshops for mid-level managers.',
    consentAccepted: true,
  };

  const validInstituteBody = {
    registrationType: 'institute',
    organizationName: 'Sample Institute',
    email: 'institute@example.com',
    phone: '+92 21 00000000',
    password: 'InstitutePass1!',
    city: 'Lahore',
    industryFocus: 'Corporate training',
    organizationSize: '11-50',
    registrationNumber: 'SECP-123456',
    introduction:
      'We design and deliver practical corporate training programs across Pakistan.',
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
    trainerModel = app.get<SqlTrainerTestModel>(SQL_TRAINER_MODEL);
    passwordHash = await argon2.hash(adminPassword, ARGON2_OPTIONS);
  }, 120_000);

  afterAll(async () => {
    await closeTestApp(app);
  }, 30_000);

  beforeEach(async () => {
    await trainerModel.deleteMany({});
    await adminModel.deleteMany({});
    await seedAdmin();
  });

  function postTrainerApplication(ip: string, body: object) {
    return request(app!.getHttpServer())
      .post('/api/v1/trainer-applications')
      .set('X-Forwarded-For', ip)
      .send(body);
  }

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

  function adminPatch(path: string, cookie: string | undefined, body: object) {
    const requestBuilder = request(app!.getHttpServer()).patch(
      `/api/v1${path}`,
    );

    return cookie
      ? requestBuilder.set('Cookie', cookie).send(body)
      : requestBuilder.send(body);
  }

  async function seedIndividual(
    overrides: Record<string, unknown> = {},
  ) {
    return trainerModel.create({
      registrationType: RegistrationType.Individual,
      fullName: 'Alice Applicant',
      email: 'alice@example.com',
      phone: '+92 300 0000000',
      city: 'Karachi',
      professionalTitle: 'Leadership Coach',
      expertise: 'Leadership',
      yearsOfExperience: 7,
      keySkills: ['Leadership'],
      introduction:
        'I design and deliver interactive leadership workshops for mid-level managers.',
      consentAccepted: true,
      status: ApplicationStatus.Pending,
      ...overrides,
    });
  }

  async function seedInstitute(
    overrides: Record<string, unknown> = {},
  ) {
    return trainerModel.create({
      registrationType: RegistrationType.Institute,
      organizationName: 'Alpha Institute',
      email: 'institute@example.com',
      phone: '+92 21 00000000',
      city: 'Lahore',
      industryFocus: 'Corporate training',
      organizationSize: OrganizationSize.FiftyOneToTwoHundred,
      registrationNumber: 'SECP-654321',
      introduction:
        'We design and deliver practical corporate training programs across Pakistan.',
      consentAccepted: true,
      status: ApplicationStatus.Pending,
      ...overrides,
    });
  }

  function expectDetailField(
    response: { body: { details?: { field: string }[] } },
    field: string,
  ): void {
    expect(
      (response.body.details ?? []).some((detail) => detail.field === field),
    ).toBe(true);
  }

  describe('POST /api/v1/trainer-applications', () => {
    it('creates an individual application and returns the success message', async () => {
      const response = await postTrainerApplication(
        '10.50.0.1',
        validIndividualBody,
      ).expect(201);

      expect(response.body).toEqual({
        success: true,
        data: { id: expect.any(String), message: successMessage },
      });

      const saved = await trainerModel.findOne({
        email: validIndividualBody.email,
      });
      expect(saved).not.toBeNull();
      expect(saved?.registrationType).toBe('individual');
      expect(saved?.fullName).toBe('Sample Applicant');
      expect(saved?.city).toBe('Karachi');
      expect(saved?.professionalTitle).toBe(
        'Learning & Development Consultant',
      );
      expect(saved?.expertise).toBe('Leadership development, soft skills');
      expect(saved?.yearsOfExperience).toBe(7);
      expect(saved?.keySkills).toEqual([
        'Leadership development',
        'Facilitation',
      ]);
      expect(saved?.status).toBe(ApplicationStatus.Pending);
      expect(saved?.consentAccepted).toBe(true);
    });

    it('defaults a missing registrationType to individual', async () => {
      const { registrationType: _ignored, ...withoutType } =
        validIndividualBody;
      void _ignored;

      await postTrainerApplication('10.50.0.2', withoutType).expect(201);

      const saved = await trainerModel.findOne({
        email: validIndividualBody.email,
      });
      expect(saved?.registrationType).toBe('individual');
    });

    it('normalizes key skills sent as a comma-separated string', async () => {
      await postTrainerApplication('10.50.0.3', {
        ...validIndividualBody,
        keySkills: ' Leadership , Facilitation , Leadership , ',
      }).expect(201);

      const saved = await trainerModel.findOne({
        email: validIndividualBody.email,
      });
      expect(saved?.keySkills).toEqual(['Leadership', 'Facilitation']);
    });

    it('creates an institute application without persisting a password hash', async () => {
      const response = await postTrainerApplication(
        '10.50.0.4',
        validInstituteBody,
      ).expect(201);

      expect(response.body).toEqual({
        success: true,
        data: { id: expect.any(String), message: successMessage },
      });

      const saved = await trainerModel.findOne({
        email: validInstituteBody.email,
      });
      expect(saved).not.toBeNull();
      expect(saved?.registrationType).toBe('institute');
      expect(saved?.organizationName).toBe('Sample Institute');
      expect(saved?.industryFocus).toBe('Corporate training');
      expect(saved?.organizationSize).toBe('11-50');
      expect(saved?.registrationNumber).toBe('SECP-123456');
      expect(saved?.fullName).toBeUndefined();
      expect(saved).not.toHaveProperty('passwordHash');
    });

    it('never stores a password hash for an individual application', async () => {
      await postTrainerApplication('10.50.0.5', validIndividualBody).expect(
        201,
      );

      const saved = await trainerModel.findOne({
        email: validIndividualBody.email,
      });
      expect(saved).not.toHaveProperty('passwordHash');
    });

    it('returns 201 without saving when the honeypot website field is filled', async () => {
      const response = await postTrainerApplication('10.50.0.6', {
        ...validIndividualBody,
        website: 'https://spam.example',
      }).expect(201);

      expect(response.body).toEqual({
        success: true,
        data: { id: null, message: successMessage },
      });

      expect(await trainerModel.countDocuments()).toBe(0);
    });

    it('allows the same email once per registration type and rejects repeats with 409', async () => {
      await postTrainerApplication('10.50.1.1', {
        ...validIndividualBody,
        email: 'shared@example.com',
      }).expect(201);

      const individualDuplicate = await postTrainerApplication('10.50.1.2', {
        ...validIndividualBody,
        email: 'SHARED@example.com',
      }).expect(409);
      expect(individualDuplicate.body).toMatchObject({
        success: false,
        statusCode: 409,
        message: duplicateTrainerMessage,
      });

      await postTrainerApplication('10.50.1.3', {
        ...validInstituteBody,
        email: 'shared@example.com',
      }).expect(201);

      const instituteDuplicate = await postTrainerApplication('10.50.1.4', {
        ...validInstituteBody,
        email: 'shared@example.com',
        organizationName: 'Another Institute',
      }).expect(409);
      expect(instituteDuplicate.body).toMatchObject({
        success: false,
        statusCode: 409,
        message: duplicateTrainerMessage,
      });
    });

    it('resolves a simultaneous duplicate-email race to one 201 and one 409', async () => {
      const [first, second] = await Promise.all([
        postTrainerApplication('10.50.1.5', {
          ...validIndividualBody,
          email: 'race@example.com',
        }),
        postTrainerApplication('10.50.1.6', {
          ...validIndividualBody,
          email: 'RACE@example.com',
        }),
      ]);

      expect([first.status, second.status].sort((a, b) => a - b)).toEqual([
        201, 409,
      ]);
      const conflict = first.status === 409 ? first : second;
      expect(conflict.body).toMatchObject({
        success: false,
        statusCode: 409,
        message: duplicateTrainerMessage,
      });
      expect(await trainerModel.countDocuments()).toBe(1);
    });

    it('returns 422 when a required shared field is invalid', async () => {
      const response = await postTrainerApplication('10.50.2.1', {
        ...validIndividualBody,
        introduction: 'Too short',
      }).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        error: 'Unprocessable Entity',
        message: 'Validation failed',
      });
      expectDetailField(response, 'introduction');
    });

    it('returns 422 when the e-mail is invalid', async () => {
      const response = await postTrainerApplication('10.50.2.2', {
        ...validIndividualBody,
        email: 'not-an-email',
      }).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        message: 'Validation failed',
      });
      expectDetailField(response, 'email');
    });

    it('returns 422 when consent was not accepted', async () => {
      const response = await postTrainerApplication('10.50.2.3', {
        ...validIndividualBody,
        consentAccepted: false,
      }).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        message: 'Validation failed',
      });
      expectDetailField(response, 'consentAccepted');
    });

    it('returns 422 when the phone number is invalid', async () => {
      const response = await postTrainerApplication('10.50.2.4', {
        ...validIndividualBody,
        phone: 'abc',
      }).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        message: 'Validation failed',
      });
      expectDetailField(response, 'phone');
    });

    it('returns 422 when the years of experience are out of range', async () => {
      const response = await postTrainerApplication('10.50.2.5', {
        ...validIndividualBody,
        yearsOfExperience: 61,
      }).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        message: 'Validation failed',
      });
      expectDetailField(response, 'yearsOfExperience');
    });

    it('returns 422 when an individual omits the full name', async () => {
      const { fullName: _ignored, ...withoutName } = validIndividualBody;
      void _ignored;

      const response = await postTrainerApplication(
        '10.50.2.6',
        withoutName,
      ).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        message: 'Validation failed',
      });
      expectDetailField(response, 'fullName');
    });

    it('returns 422 when an institute omits the organization name', async () => {
      const { organizationName: _ignored, ...withoutName } = validInstituteBody;
      void _ignored;

      const response = await postTrainerApplication(
        '10.50.2.7',
        withoutName,
      ).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        message: 'Validation failed',
      });
      expectDetailField(response, 'organizationName');
    });

    it('returns 422 when an institute omits the password', async () => {
      const { password: _ignored, ...withoutPassword } = validInstituteBody;
      void _ignored;

      const response = await postTrainerApplication(
        '10.50.2.8',
        withoutPassword,
      ).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        message: 'Validation failed',
      });
      expectDetailField(response, 'password');
    });

    it('rejects unknown and legacy fields', async () => {
      const unknownField = await postTrainerApplication('10.50.3.1', {
        ...validIndividualBody,
        hacker: 'nope',
      }).expect(422);
      expectDetailField(unknownField, 'hacker');

      const legacyProfile = await postTrainerApplication('10.50.3.2', {
        ...validIndividualBody,
        profileUrl: 'https://www.linkedin.com/in/sample',
      }).expect(422);
      expectDetailField(legacyProfile, 'profileUrl');

      const legacyQualifications = await postTrainerApplication('10.50.3.3', {
        ...validIndividualBody,
        qualifications: 'MBA',
      }).expect(422);
      expectDetailField(legacyQualifications, 'qualifications');
    });

    it('rejects self-service status and audit-field changes on registration', async () => {
      const response = await postTrainerApplication('10.50.3.7', {
        ...validIndividualBody,
        status: 'approved',
        adminNotes: 'self-approved',
        statusUpdatedAt: new Date().toISOString(),
      }).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        message: 'Validation failed',
      });
      expectDetailField(response, 'status');
      expectDetailField(response, 'adminNotes');
      expectDetailField(response, 'statusUpdatedAt');

      expect(await trainerModel.countDocuments()).toBe(0);
      expect(
        await trainerModel.findOne({ email: validIndividualBody.email }),
      ).toBeNull();
    });

    it('rejects institute fields on an individual submission', async () => {
      const response = await postTrainerApplication('10.50.3.4', {
        ...validIndividualBody,
        organizationName: 'Sneaky Institute',
        organizationSize: '1-10',
        industryFocus: 'Training',
        registrationNumber: 'SECP-000',
      }).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        message: 'Validation failed',
      });
      for (const field of [
        'organizationName',
        'organizationSize',
        'industryFocus',
        'registrationNumber',
      ]) {
        expectDetailField(response, field);
      }
    });

    it('rejects a password on an individual submission', async () => {
      const response = await postTrainerApplication('10.50.3.5', {
        ...validIndividualBody,
        password: 'IndividualPass1!',
      }).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        message: 'Validation failed',
      });
      expectDetailField(response, 'password');
    });

    it('rejects individual fields on an institute submission', async () => {
      const response = await postTrainerApplication('10.50.3.6', {
        ...validInstituteBody,
        fullName: 'Sneaky Person',
        professionalTitle: 'Coach',
        expertise: 'Leadership',
        yearsOfExperience: 9,
        keySkills: ['Leadership'],
      }).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        message: 'Validation failed',
      });
      for (const field of [
        'fullName',
        'professionalTitle',
        'expertise',
        'yearsOfExperience',
        'keySkills',
      ]) {
        expectDetailField(response, field);
      }
    });
  });

  describe('GET /api/v1/admin/trainer-applications', () => {
    it('returns 401 without a valid admin cookie', async () => {
      await seedIndividual();

      const response = await request(app!.getHttpServer())
        .get('/api/v1/admin/trainer-applications')
        .expect(401);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 401,
        path: '/api/v1/admin/trainer-applications',
      });
    });

    it('returns a paginated list with display names and types', async () => {
      await seedIndividual({ email: 'alice@example.com' });
      await seedInstitute({
        email: 'beta@example.com',
        organizationName: 'Beta Institute',
      });

      const cookie = await loginAndGetCookie('10.50.4.1');
      const firstPage = await adminGet('/admin/trainer-applications', cookie, {
        limit: '1',
      }).expect(200);

      expect(firstPage.body).toEqual({
        success: true,
        data: [
          expect.objectContaining({
            id: expect.any(String),
            registrationType: 'institute',
            displayName: 'Beta Institute',
            organizationName: 'Beta Institute',
            city: 'Lahore',
            organizationSize: '51-200',
            status: 'pending',
          }),
        ],
        meta: { page: 1, limit: 1, total: 2, totalPages: 2 },
      });

      const secondPage = await adminGet(
        '/admin/trainer-applications',
        cookie,
        { limit: '1', page: '2' },
      ).expect(200);

      expect(secondPage.body.data[0]).toEqual(
        expect.objectContaining({
          registrationType: 'individual',
          displayName: 'Alice Applicant',
          fullName: 'Alice Applicant',
        }),
      );
    });

    it('filters the list by registration type', async () => {
      await seedIndividual({ email: 'alice@example.com' });
      await seedInstitute({ email: 'beta@example.com' });

      const cookie = await loginAndGetCookie('10.50.4.2');
      const instituteOnly = await adminGet(
        '/admin/trainer-applications',
        cookie,
        { registrationType: 'institute' },
      ).expect(200);

      expect(instituteOnly.body.meta).toEqual({
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
      });
      expect(instituteOnly.body.data[0]).toEqual(
        expect.objectContaining({ registrationType: 'institute' }),
      );

      const individualOnly = await adminGet(
        '/admin/trainer-applications',
        cookie,
        { registrationType: 'individual' },
      ).expect(200);

      expect(individualOnly.body.meta).toEqual({
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
      });
      expect(individualOnly.body.data[0]).toEqual(
        expect.objectContaining({ registrationType: 'individual' }),
      );
    });

    it('filters the list by status', async () => {
      await seedIndividual({ email: 'alice@example.com' });
      await seedIndividual({
        email: 'bob@example.com',
        fullName: 'Bob Applicant',
        status: ApplicationStatus.Approved,
      });

      const cookie = await loginAndGetCookie('10.50.4.4');
      const response = await adminGet('/admin/trainer-applications', cookie, {
        status: 'approved',
      }).expect(200);

      expect(response.body.meta).toEqual({
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
      });
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0]).toEqual(
        expect.objectContaining({ status: 'approved' }),
      );
    });

    it('searches by organization name and city', async () => {
      await seedIndividual({ email: 'alice@example.com' });
      await seedInstitute({
        email: 'beta@example.com',
        organizationName: 'Beta Institute',
        city: 'Islamabad',
      });

      const cookie = await loginAndGetCookie('10.50.4.5');

      const byOrganization = await adminGet(
        '/admin/trainer-applications',
        cookie,
        { search: 'beta institute' },
      ).expect(200);
      expect(byOrganization.body.data).toHaveLength(1);
      expect(byOrganization.body.data[0]).toEqual(
        expect.objectContaining({ organizationName: 'Beta Institute' }),
      );

      const byCity = await adminGet('/admin/trainer-applications', cookie, {
        search: 'islamabad',
      }).expect(200);
      expect(byCity.body.data).toHaveLength(1);
      expect(byCity.body.data[0]).toEqual(
        expect.objectContaining({ city: 'Islamabad' }),
      );
    });

    it('escapes regex metacharacters so the search is literal', async () => {
      await seedIndividual({
        email: 'bob@example.com',
        fullName: 'Bob Applicant',
      });

      const cookie = await loginAndGetCookie('10.50.4.6');
      const response = await adminGet('/admin/trainer-applications', cookie, {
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
      await seedIndividual({
        email: 'bob@example.com',
        fullName: 'Bob Applicant',
      });

      const cookie = await loginAndGetCookie('10.50.4.11');
      for (const search of ['%', '_']) {
        const response = await adminGet('/admin/trainer-applications', cookie, {
          search,
        }).expect(200);

        expect(response.body.data).toHaveLength(0);
        expect(response.body.meta.total).toBe(0);
      }
    });

    it('keeps SQL injection payloads inert in search, sort and ids', async () => {
      await seedIndividual({
        email: 'bob@example.com',
        fullName: 'Bob Applicant',
      });

      const cookie = await loginAndGetCookie('10.50.4.12');
      const injection = "' OR 1=1 --";

      const search = await adminGet('/admin/trainer-applications', cookie, {
        search: injection,
      }).expect(200);
      expect(search.body.meta.total).toBe(0);

      await adminGet('/admin/trainer-applications', cookie, {
        sortBy: `${injection}`,
      }).expect(422);
      await adminGet('/admin/trainer-applications', cookie, {
        order: `${injection}`,
      }).expect(422);
      await request(app!.getHttpServer())
        .get(
          `/api/v1/admin/trainer-applications/${encodeURIComponent(injection)}`,
        )
        .set('Cookie', cookie)
        .expect(400);

      const stillThere = await adminGet(
        '/admin/trainer-applications',
        cookie,
      ).expect(200);
      expect(stillThere.body.meta.total).toBe(1);
    });

    it('sorts by the requested field and direction', async () => {
      await seedIndividual({ email: 'alice@example.com' });
      await seedIndividual({
        email: 'bob@example.com',
        fullName: 'Bob Applicant',
      });

      const cookie = await loginAndGetCookie('10.50.4.7');
      const response = await adminGet('/admin/trainer-applications', cookie, {
        sortBy: 'createdAt',
        order: 'asc',
      }).expect(200);

      expect(response.body.data).toHaveLength(2);
      expect(
        new Date(response.body.data[0].createdAt).getTime(),
      ).toBeLessThanOrEqual(
        new Date(response.body.data[1].createdAt).getTime(),
      );
    });

    it('filters by the createdAt range', async () => {
      const cookie = await loginAndGetCookie('10.50.4.8');
      const response = await adminGet('/admin/trainer-applications', cookie, {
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
      const cookie = await loginAndGetCookie('10.50.4.9');
      await request(app!.getHttpServer())
        .get('/api/v1/admin/trainer-applications/not-a-valid-id')
        .set('Cookie', cookie)
        .expect(400);
    });

    it('returns 404 for an unknown application', async () => {
      const cookie = await loginAndGetCookie('10.50.4.10');
      await request(app!.getHttpServer())
        .get(`/api/v1/admin/trainer-applications/${nonexistentId('trainer')}`)
        .set('Cookie', cookie)
        .expect(404);
    });
  });

  describe('GET /api/v1/admin/trainer-applications/:id', () => {
    it('returns the individual detail without a password hash', async () => {
      const created = await seedIndividual();

      const cookie = await loginAndGetCookie('10.50.5.1');
      const response = await adminGet(
        `/admin/trainer-applications/${created._id.toString()}`,
        cookie,
      ).expect(200);

      expect(response.body).toEqual({
        success: true,
        data: expect.objectContaining({
          id: created._id.toString(),
          registrationType: 'individual',
          displayName: 'Alice Applicant',
          fullName: 'Alice Applicant',
          email: 'alice@example.com',
          phone: '+92 300 0000000',
          city: 'Karachi',
          professionalTitle: 'Leadership Coach',
          expertise: 'Leadership',
          yearsOfExperience: 7,
          keySkills: ['Leadership'],
          introduction:
            'I design and deliver interactive leadership workshops for mid-level managers.',
          consentAccepted: true,
          status: 'pending',
        }),
      });
      expect(response.body.data.passwordHash).toBeUndefined();
      expect(response.body.data.statusUpdatedBy).toBeUndefined();
    });

    it('returns the institute detail without a password hash', async () => {
      const created = await seedInstitute();

      const cookie = await loginAndGetCookie('10.50.5.2');
      const response = await adminGet(
        `/admin/trainer-applications/${created._id.toString()}`,
        cookie,
      ).expect(200);

      expect(response.body).toEqual({
        success: true,
        data: expect.objectContaining({
          id: created._id.toString(),
          registrationType: 'institute',
          displayName: 'Alpha Institute',
          organizationName: 'Alpha Institute',
          city: 'Lahore',
          industryFocus: 'Corporate training',
          organizationSize: '51-200',
          registrationNumber: 'SECP-654321',
          status: 'pending',
        }),
      });
      expect(response.body.data.passwordHash).toBeUndefined();
      expect(response.body.data.fullName).toBeUndefined();
    });

    it('returns ordered key skills on SQL-backed detail', async () => {
      const created = await seedIndividual({
        keySkills: ['Facilitation', 'Leadership', 'Coaching'],
      });

      const cookie = await loginAndGetCookie('10.50.5.3');
      const response = await adminGet(
        `/admin/trainer-applications/${created._id.toString()}`,
        cookie,
      ).expect(200);

      expect(response.body.data.keySkills).toEqual([
        'Facilitation',
        'Leadership',
        'Coaching',
      ]);
    });
  });

  describe('PATCH /api/v1/admin/trainer-applications/:id', () => {
    it('returns 401 without a valid admin cookie', async () => {
      const response = await adminPatch(
        `/admin/trainer-applications/${nonexistentId('trainer')}`,
        undefined,
        { status: 'approved' },
      ).expect(401);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 401,
      });
    });

    it('returns 422 when neither status nor adminNotes is provided', async () => {
      const created = await seedIndividual();

      const cookie = await loginAndGetCookie('10.50.6.1');
      const response = await adminPatch(
        `/admin/trainer-applications/${created._id.toString()}`,
        cookie,
        {},
      ).expect(422);

      expect(response.body).toMatchObject({
        success: false,
        statusCode: 422,
        message: 'Provide at least one of status or adminNotes',
      });
    });

    it('updates the status and stamps the audit fields', async () => {
      const created = await seedIndividual();

      const cookie = await loginAndGetCookie('10.50.6.2');
      const response = await adminPatch(
        `/admin/trainer-applications/${created._id.toString()}`,
        cookie,
        { status: 'approved', adminNotes: 'Looks good to us.' },
      ).expect(200);

      expect(response.body).toEqual({
        success: true,
        data: expect.objectContaining({
          id: created._id.toString(),
          status: 'approved',
          adminNotes: 'Looks good to us.',
          statusUpdatedAt: expect.any(String),
          statusUpdatedBy: { id: expect.any(String), name: 'Test Admin' },
        }),
      });
    });

    it('updates only the admin notes without touching the status audit', async () => {
      const created = await seedInstitute();

      const cookie = await loginAndGetCookie('10.50.6.3');
      const response = await adminPatch(
        `/admin/trainer-applications/${created._id.toString()}`,
        cookie,
        { adminNotes: 'Called on Monday.' },
      ).expect(200);

      expect(response.body).toEqual({
        success: true,
        data: expect.objectContaining({
          status: 'pending',
          adminNotes: 'Called on Monday.',
        }),
      });
      expect(response.body.data.statusUpdatedAt).toBeUndefined();
      expect(response.body.data.statusUpdatedBy).toBeUndefined();
    });

    it('does not restamp the audit when the status is unchanged', async () => {
      const created = await seedIndividual();

      const cookie = await loginAndGetCookie('10.50.6.4');
      const first = await adminPatch(
        `/admin/trainer-applications/${created._id.toString()}`,
        cookie,
        { status: 'approved' },
      ).expect(200);

      const second = await adminPatch(
        `/admin/trainer-applications/${created._id.toString()}`,
        cookie,
        { status: 'approved', adminNotes: 'Still approved.' },
      ).expect(200);

      expect(second.body.data.statusUpdatedAt).toBe(
        first.body.data.statusUpdatedAt,
      );
      expect(second.body.data.statusUpdatedBy).toEqual(
        first.body.data.statusUpdatedBy,
      );
    });
  });
});
