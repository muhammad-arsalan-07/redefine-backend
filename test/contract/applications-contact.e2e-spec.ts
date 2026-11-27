import {
  createContractHarness,
  expectErrorEnvelope,
  expectExactKeys,
  expectIsoDate,
  expectPaginatedListKeys,
  expectPaginationMeta,
  expectStringId,
  expectSuccessKeys,
  normalizeVolatile,
} from './support.js';
import { closeTestApp } from '../support/create-test-app.js';
import { INVALID_ID, nonexistentId } from '../support/ids.js';
import {
  ApplicationStatus,
  ContactMessageStatus,
} from '../../src/common/constants/status.js';

describe('Contract: contact messages and applications', () => {
  let h: Awaited<ReturnType<typeof createContractHarness>>;

  beforeAll(async () => {
    h = await createContractHarness();
  }, 120_000);

  afterAll(async () => {
    await closeTestApp(h.app);
  }, 30_000);

  beforeEach(async () => {
    await h.reset();
    await h.seedAdmin();
  });

  const contactSuccessMessage =
    "Thank you for reaching out. We'll get back to you soon.";
  const applicationSuccessMessage =
    'Thank you! The RE-DEFINE team will contact you.';
  const duplicateInstituteMessage =
    'We already have a registration for this company. Use the Contact page to share additional details.';
  const duplicateTrainerMessage =
    "We've already received an application from this email. Our team will be in touch.";

  const contactBody = {
    name: 'Sample Sender',
    email: 'sender@example.com',
    phone: '+92 321 0000000',
    subject: 'Leadership workshop enquiry',
    message:
      'Hello, we would like to know about customized leadership programs.',
    consentAccepted: true,
  };

  const instituteBody = {
    companyName: 'Sample Industries Ltd',
    contactPersonName: 'Sample Contact',
    email: 'hr@sample-industries.example',
    phone: '+92 21 00000000',
    industry: 'Manufacturing',
    requirements:
      'We are rolling out a new ERP and need change-management training for 300 staff.',
    consentAccepted: true,
    password: 'InstitutePass1!',
  };

  const trainerIndividualBody = {
    registrationType: 'individual',
    fullName: 'Sample Applicant',
    email: 'applicant@example.com',
    phone: '+92 300 0000000',
    city: 'Karachi',
    professionalTitle: 'Learning & Development Consultant',
    expertise: 'Leadership development',
    yearsOfExperience: 7,
    keySkills: ['Leadership development', 'Facilitation'],
    introduction:
      'I design and deliver interactive leadership workshops for mid-level managers.',
    consentAccepted: true,
  };

  const trainerInstituteBody = {
    registrationType: 'institute',
    organizationName: 'Sample Institute',
    email: 'institute@example.com',
    phone: '+92 21 00000000',
    city: 'Lahore',
    industryFocus: 'Corporate training',
    organizationSize: '11-50',
    registrationNumber: 'SECP-123456',
    password: 'InstitutePass1!',
    introduction:
      'We design and deliver practical corporate training programs across Pakistan.',
    consentAccepted: true,
  };

  const createResultKeys = ['id', 'message'];

  const contactListKeys = [
    'id',
    'name',
    'email',
    'subject',
    'status',
    'createdAt',
  ];
  const contactDetailKeys = [
    'id',
    'name',
    'email',
    'phone',
    'subject',
    'message',
    'consentAccepted',
    'status',
    'createdAt',
    'updatedAt',
  ];
  const contactHandledDetailKeys = [
    ...contactDetailKeys,
    'handledAt',
    'handledBy',
  ];

  const instituteListKeys = [
    'id',
    'companyName',
    'contactPersonName',
    'email',
    'industry',
    'status',
    'hasPassword',
    'isActive',
    'mustChangePassword',
    'createdAt',
  ];
  const instituteEnrichedListKeys = [
    ...instituteListKeys,
    'reviewNote',
    'approvedAt',
  ];
  const instituteDetailKeys = [
    'id',
    'companyName',
    'contactPersonName',
    'email',
    'phone',
    'industry',
    'requirements',
    'consentAccepted',
    'status',
    'hasPassword',
    'isActive',
    'mustChangePassword',
    'createdAt',
    'updatedAt',
  ];
  const instituteAuditDetailKeys = [
    ...instituteDetailKeys,
    'adminNotes',
    'reviewNote',
    'statusUpdatedAt',
    'statusUpdatedBy',
  ];
  const instituteApprovalDetailKeys = [
    ...instituteAuditDetailKeys,
    'approvedAt',
  ];
  const instituteFullDetailKeys = [
    ...instituteApprovalDetailKeys,
    'message',
  ];
  const instituteApprovalOnlyDetailKeys = [
    ...instituteDetailKeys,
    'approvedAt',
    'statusUpdatedAt',
    'statusUpdatedBy',
  ];

  const trainerListKeysIndividual = [
    'id',
    'registrationType',
    'displayName',
    'fullName',
    'email',
    'phone',
    'city',
    'expertise',
    'yearsOfExperience',
    'status',
    'createdAt',
  ];
  const trainerListKeysInstitute = [
    'id',
    'registrationType',
    'displayName',
    'organizationName',
    'email',
    'phone',
    'city',
    'organizationSize',
    'status',
    'createdAt',
  ];
  const trainerDetailKeysIndividual = [
    'id',
    'registrationType',
    'displayName',
    'fullName',
    'email',
    'phone',
    'city',
    'expertise',
    'yearsOfExperience',
    'keySkills',
    'introduction',
    'consentAccepted',
    'status',
    'createdAt',
    'updatedAt',
  ];
  const trainerDetailKeysInstitute = [
    'id',
    'registrationType',
    'displayName',
    'organizationName',
    'email',
    'phone',
    'city',
    'keySkills',
    'introduction',
    'industryFocus',
    'organizationSize',
    'registrationNumber',
    'consentAccepted',
    'status',
    'createdAt',
    'updatedAt',
  ];

  async function adminCookie(): Promise<string> {
    return h.loginAdmin();
  }

  function expectApiError(
    body: unknown,
    statusCode: number,
    path: string,
    options: { message?: string; hasDetails?: boolean } = {},
  ): void {
    expectErrorEnvelope(body, statusCode, { path, ...options });
  }

  function expectValidationDetail(body: unknown, field: string): void {
    const details = (body as { details?: { field: string }[] }).details ?? [];
    expect(details.some((detail) => detail.field === field)).toBe(true);
  }

  function expectHoneypotResult(body: unknown, message: string): void {
    expect(Object.keys(body as object).sort()).toEqual(['data', 'success']);
    expect((body as { success: unknown }).success).toBe(true);
    expectExactKeys((body as { data: unknown }).data, createResultKeys);
    expect((body as { data: { id: unknown } }).data.id).toBeNull();
    expect((body as { data: { message: unknown } }).data.message).toBe(message);
  }

  // -------------------------------------------------------------------------
  // Contact (4 endpoints)
  // -------------------------------------------------------------------------

  describe('1. POST /contact-messages', () => {
    it('creates a message with the exact success envelope', async () => {
      const response = await h
        .send('post', '/contact-messages', { body: contactBody })
        .expect(201);

      expectSuccessKeys(response.body, createResultKeys);
      expectStringId(response.body.data.id);
      expect(response.body.data.message).toBe(contactSuccessMessage);

      const saved = await h.models.contact.findById(response.body.data.id);
      expect(saved?.status).toBe(ContactMessageStatus.New);
      expect(saved?.consentAccepted).toBe(true);
    });

    it('returns 201 with a null id when the honeypot is filled', async () => {
      const response = await h
        .send('post', '/contact-messages', {
          body: { ...contactBody, website: 'https://spam.example' },
        })
        .expect(201);

      expectHoneypotResult(response.body, contactSuccessMessage);
      expect(await h.models.contact.countDocuments()).toBe(0);
    });

    it('returns 422 with details for an invalid message', async () => {
      const response = await h
        .send('post', '/contact-messages', {
          body: { ...contactBody, message: 'Too short' },
        })
        .expect(422);

      expectApiError(response.body, 422, '/api/v1/contact-messages', {
        message: 'Validation failed',
        hasDetails: true,
      });
      expectValidationDetail(response.body, 'message');
    });

    it('returns 422 with details for an unknown field', async () => {
      const response = await h
        .send('post', '/contact-messages', {
          body: { ...contactBody, hacker: 'nope' },
        })
        .expect(422);

      expectApiError(response.body, 422, '/api/v1/contact-messages', {
        message: 'Validation failed',
        hasDetails: true,
      });
      expectValidationDetail(response.body, 'hacker');
    });
  });

  describe('2. GET /admin/contact-messages', () => {
    const path = '/admin/contact-messages';

    it('returns 401 without an admin cookie', async () => {
      const response = await h.send('get', path).expect(401);
      expectApiError(response.body, 401, `/api/v1${path}`);
    });

    it('returns a paginated list with exact item keys and meta', async () => {
      await h.seedContact({ email: 'early@example.com', name: 'Early Sender' });
      await h.seedContact({ email: 'middle@example.com', name: 'Middle Sender' });
      await h.seedContact({ email: 'late@example.com', name: 'Late Sender' });

      const cookie = await adminCookie();
      const response = await h
        .send('get', path, { cookie, query: { limit: 1 } })
        .expect(200);

      expectPaginatedListKeys(response.body, contactListKeys);
      expect(response.body.meta).toEqual({
        page: 1,
        limit: 1,
        total: 3,
        totalPages: 3,
      });
      expectStringId(response.body.data[0].id);
      expectIsoDate(response.body.data[0].createdAt);
    });

    it('sorts by createdAt in both directions', async () => {
      await h.seedContact({ email: 'early@example.com', name: 'Early Sender' });
      await h.seedContact({ email: 'late@example.com', name: 'Late Sender' });

      const cookie = await adminCookie();
      const descending = await h
        .send('get', path, {
          cookie,
          query: { sortBy: 'createdAt', order: 'desc' },
        })
        .expect(200);
      const ascending = await h
        .send('get', path, {
          cookie,
          query: { sortBy: 'createdAt', order: 'asc' },
        })
        .expect(200);

      expectPaginatedListKeys(descending.body, contactListKeys);
      expectPaginatedListKeys(ascending.body, contactListKeys);
      expectPaginationMeta(descending.body.meta);
      expect(
        new Date(descending.body.data[0].createdAt).getTime(),
      ).toBeGreaterThanOrEqual(new Date(descending.body.data[1].createdAt).getTime());
      expect(
        new Date(ascending.body.data[0].createdAt).getTime(),
      ).toBeLessThanOrEqual(new Date(ascending.body.data[1].createdAt).getTime());
    });

    it('filters by status, search and createdAt range', async () => {
      await h.seedContact({
        email: 'alice@example.com',
        name: 'Alice Sender',
        subject: 'Leadership enquiry',
        status: ContactMessageStatus.New,
      });
      await h.seedContact({
        email: 'bob@other.test',
        name: 'Bob Sender',
        subject: 'Consulting enquiry',
        status: ContactMessageStatus.Handled,
      });

      const cookie = await adminCookie();

      const byStatus = await h
        .send('get', path, { cookie, query: { status: 'handled' } })
        .expect(200);
      expectPaginatedListKeys(byStatus.body, contactListKeys);
      expect(byStatus.body.meta).toEqual({
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
      });
      expect(byStatus.body.data[0].status).toBe('handled');

      for (const search of ['alice', 'EXAMPLE.COM', 'leader']) {
        const bySearch = await h
          .send('get', path, { cookie, query: { search } })
          .expect(200);
        expectPaginatedListKeys(bySearch.body, contactListKeys);
        expect(bySearch.body.data).toHaveLength(1);
      }

      const outOfRange = await h
        .send('get', path, { cookie, query: { from: '2030-01-01' } })
        .expect(200);
      expectPaginatedListKeys(outOfRange.body, contactListKeys);
      expect(outOfRange.body.meta).toEqual({
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 0,
      });

      const inRange = await h
        .send('get', path, {
          cookie,
          query: { from: '2000-01-01', to: '2100-01-01' },
        })
        .expect(200);
      expectPaginatedListKeys(inRange.body, contactListKeys);
      expect(inRange.body.meta.total).toBe(2);
    });
  });

  describe('3. GET /admin/contact-messages/:id', () => {
    it('returns 401 without an admin cookie', async () => {
      const path = `/admin/contact-messages/${nonexistentId('contact')}`;
      const response = await h.send('get', path).expect(401);
      expectApiError(response.body, 401, `/api/v1${path}`);
    });

    it('returns the exact detail key set and stable values', async () => {
      const { id } = await h.seedContact();
      const cookie = await adminCookie();
      const response = await h
        .send('get', `/admin/contact-messages/${id}`, { cookie })
        .expect(200);

      expectSuccessKeys(response.body, contactDetailKeys);
      expectIsoDate(response.body.data.createdAt);
      expectIsoDate(response.body.data.updatedAt);
      expect(normalizeVolatile(response.body.data)).toEqual({
        id: '<id>',
        name: 'Contract Sender',
        email: 'contract-sender@example.com',
        phone: '+92 321 0000000',
        subject: 'Leadership workshop enquiry',
        message:
          'Hello, we would like to know about customized leadership programs.',
        consentAccepted: true,
        status: 'new',
        createdAt: '<date>',
        updatedAt: '<date>',
      });
    });

    it('includes the exact audit key set for a handled message', async () => {
      const handler = await h.seedAdmin({
        email: 'handler@example.com',
        name: 'Handler Admin',
      });
      const { id } = await h.seedContact({
        status: ContactMessageStatus.Handled,
        handledAt: new Date(),
        handledBy: handler.id,
      });
      const cookie = await adminCookie();
      const response = await h
        .send('get', `/admin/contact-messages/${id}`, { cookie })
        .expect(200);

      expectSuccessKeys(response.body, contactHandledDetailKeys);
      expectIsoDate(response.body.data.handledAt);
      expectExactKeys(response.body.data.handledBy, ['id', 'name']);
      expectStringId(response.body.data.handledBy.id);
      expect(normalizeVolatile(response.body.data)).toEqual({
        id: '<id>',
        name: 'Contract Sender',
        email: 'contract-sender@example.com',
        phone: '+92 321 0000000',
        subject: 'Leadership workshop enquiry',
        message:
          'Hello, we would like to know about customized leadership programs.',
        consentAccepted: true,
        status: 'handled',
        handledAt: '<date>',
        handledBy: { id: '<id>', name: 'Handler Admin' },
        createdAt: '<date>',
        updatedAt: '<date>',
      });
    });

    it('returns 404 for a valid but unknown id', async () => {
      const id = nonexistentId('contact');
      const path = `/admin/contact-messages/${id}`;
      const response = await h
        .send('get', path, { cookie: await adminCookie() })
        .expect(404);
      expectApiError(response.body, 404, `/api/v1${path}`, {
        message: 'Contact message not found',
      });
    });

    it('returns 400 with details for an invalid id', async () => {
      const path = `/admin/contact-messages/${INVALID_ID}`;
      const response = await h
        .send('get', path, { cookie: await adminCookie() })
        .expect(400);
      expectApiError(response.body, 400, `/api/v1${path}`, {
        hasDetails: true,
      });
      expectValidationDetail(response.body, 'id');
    });
  });

  describe('4. PATCH /admin/contact-messages/:id', () => {
    it('returns 401 without an admin cookie', async () => {
      const path = `/admin/contact-messages/${nonexistentId('contact')}`;
      const response = await h
        .send('patch', path, { body: { status: 'handled' } })
        .expect(401);
      expectApiError(response.body, 401, `/api/v1${path}`);
    });

    it('marks a message handled and stamps ISO audit fields', async () => {
      const { id } = await h.seedContact();
      const response = await h
        .send('patch', `/admin/contact-messages/${id}`, {
          cookie: await adminCookie(),
          body: { status: 'handled' },
        })
        .expect(200);

      expectSuccessKeys(response.body, contactHandledDetailKeys);
      expectIsoDate(response.body.data.handledAt);
      expectExactKeys(response.body.data.handledBy, ['id', 'name']);
      expectStringId(response.body.data.handledBy.id);
      expect(normalizeVolatile(response.body.data)).toEqual({
        id: '<id>',
        name: 'Contract Sender',
        email: 'contract-sender@example.com',
        phone: '+92 321 0000000',
        subject: 'Leadership workshop enquiry',
        message:
          'Hello, we would like to know about customized leadership programs.',
        consentAccepted: true,
        status: 'handled',
        handledAt: '<date>',
        handledBy: { id: '<id>', name: 'Contract Admin' },
        createdAt: '<date>',
        updatedAt: '<date>',
      });
    });

    it('reopens a handled message and clears the audit fields', async () => {
      const admin = await h.models.admin.findOne({
        email: 'contract-admin@example.com',
      });
      const { id } = await h.seedContact({
        status: ContactMessageStatus.Handled,
        handledAt: new Date(),
        handledBy: String(admin!.id),
      });
      const response = await h
        .send('patch', `/admin/contact-messages/${id}`, {
          cookie: await adminCookie(),
          body: { status: 'new' },
        })
        .expect(200);

      expectSuccessKeys(response.body, contactDetailKeys);
      expect(response.body.data.handledAt).toBeUndefined();
      expect(response.body.data.handledBy).toBeUndefined();
      const saved = await h.models.contact.findById(id);
      expect(saved?.handledAt).toBeUndefined();
      expect(saved?.handledBy).toBeUndefined();
    });

    it('returns 422 with details when status is missing or invalid', async () => {
      const { id } = await h.seedContact();
      const path = `/admin/contact-messages/${id}`;
      const cookie = await adminCookie();

      const missing = await h
        .send('patch', path, { cookie, body: {} })
        .expect(422);
      expectApiError(missing.body, 422, `/api/v1${path}`, {
        message: 'Validation failed',
        hasDetails: true,
      });
      expectValidationDetail(missing.body, 'status');

      const invalid = await h
        .send('patch', path, { cookie, body: { status: 'pending' } })
        .expect(422);
      expectErrorEnvelope(invalid.body, 422, {
        path: `/api/v1${path}`,
        hasDetails: true,
      });
    });

    it('returns 404 for a valid but unknown id', async () => {
      const path = `/admin/contact-messages/${nonexistentId('contact')}`;
      const response = await h
        .send('patch', path, {
          cookie: await adminCookie(),
          body: { status: 'handled' },
        })
        .expect(404);
      expectApiError(response.body, 404, `/api/v1${path}`, {
        message: 'Contact message not found',
      });
    });

    it('returns 400 with details for an invalid id', async () => {
      const path = `/admin/contact-messages/${INVALID_ID}`;
      const response = await h
        .send('patch', path, {
          cookie: await adminCookie(),
          body: { status: 'handled' },
        })
        .expect(400);
      expectApiError(response.body, 400, `/api/v1${path}`, {
        hasDetails: true,
      });
    });
  });

  // -------------------------------------------------------------------------
  // Institute applications (7 endpoints)
  // -------------------------------------------------------------------------

  describe('5. POST /institute-applications', () => {
    it('creates a pending application with the exact success envelope', async () => {
      const response = await h
        .send('post', '/institute-applications', { body: instituteBody })
        .expect(201);

      expectSuccessKeys(response.body, createResultKeys);
      expectStringId(response.body.data.id);
      expect(response.body.data.message).toBe(applicationSuccessMessage);
      expect(JSON.stringify(response.body)).not.toContain('passwordHash');
      expect(JSON.stringify(response.body)).not.toContain(instituteBody.password);

      const saved = await h.models.institute.findById(response.body.data.id);
      expect(saved?.status).toBe(ApplicationStatus.Pending);
    });

    it('returns 201 with a null id when the honeypot is filled', async () => {
      const response = await h
        .send('post', '/institute-applications', {
          body: { ...instituteBody, website: 'https://spam.example' },
        })
        .expect(201);

      expectHoneypotResult(response.body, applicationSuccessMessage);
      expect(await h.models.institute.countDocuments()).toBe(0);
    });

    it('returns 409 for a duplicate company', async () => {
      const path = '/api/v1/institute-applications';
      await h
        .send('post', '/institute-applications', { body: instituteBody })
        .expect(201);
      const response = await h
        .send('post', '/institute-applications', {
          body: {
            ...instituteBody,
            companyName: 'SAMPLE   INDUSTRIES LTD',
          },
        })
        .expect(409);

      expectApiError(response.body, 409, path, {
        message: duplicateInstituteMessage,
      });
    });

    it('returns 409 for a duplicate email on a different company', async () => {
      await h
        .send('post', '/institute-applications', { body: instituteBody })
        .expect(201);
      const response = await h
        .send('post', '/institute-applications', {
          body: { ...instituteBody, companyName: 'Another Industries Ltd' },
        })
        .expect(409);

      expectApiError(response.body, 409, '/api/v1/institute-applications');
    });

    it('returns 422 with details for a missing password and an unknown field', async () => {
      const { password: _password, ...withoutPassword } = instituteBody;
      void _password;
      const missing = await h
        .send('post', '/institute-applications', { body: withoutPassword })
        .expect(422);
      expectApiError(missing.body, 422, '/api/v1/institute-applications', {
        message: 'Validation failed',
        hasDetails: true,
      });
      expectValidationDetail(missing.body, 'password');

      const unknown = await h
        .send('post', '/institute-applications', {
          body: { ...instituteBody, confirmPassword: instituteBody.password },
        })
        .expect(422);
      expectValidationDetail(unknown.body, 'confirmPassword');
      expect(await h.models.institute.countDocuments()).toBe(0);
    });
  });

  describe('6. POST /business-applications (removed)', () => {
    it('does not expose the deprecated alias or create a record', async () => {
      const response = await h
        .send('post', '/business-applications', { body: instituteBody })
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.statusCode).toBe(404);
      expect(
        await h.models.institute.countDocuments({
          email: instituteBody.email,
        }),
      ).toBe(0);
    });
  });

  describe('7. GET /admin/institute-applications', () => {
    const path = '/admin/institute-applications';

    it('returns 401 without an admin cookie', async () => {
      const response = await h.send('get', path).expect(401);
      expectApiError(response.body, 401, `/api/v1${path}`);
    });

    it('returns a paginated list with the exact item keys and meta', async () => {
      await h.seedInstitute({ companyName: 'Alpha Ltd', email: 'alpha@example.com' });
      await h.seedInstitute({
        companyName: 'Beta Ltd',
        email: 'beta@example.com',
        status: ApplicationStatus.Pending,
      });

      const cookie = await adminCookie();
      const response = await h
        .send('get', path, { cookie, query: { limit: 1 } })
        .expect(200);

      expectPaginatedListKeys(response.body, instituteListKeys);
      expect(response.body.meta).toEqual({
        page: 1,
        limit: 1,
        total: 2,
        totalPages: 2,
      });
      expectStringId(response.body.data[0].id);
      expectIsoDate(response.body.data[0].createdAt);
      expect(typeof response.body.data[0].hasPassword).toBe('boolean');
    });

    it('includes reviewNote and approvedAt keys when present', async () => {
      const admin = await h.models.admin.findOne({
        email: 'contract-admin@example.com',
      });
      const created = await h.models.institute.create({
        companyName: 'Enriched Ltd',
        contactPersonName: 'Enriched Contact',
        email: 'enriched@example.com',
        phone: '+92 21 00000000',
        industry: 'Manufacturing',
        requirements:
          'We need an executive coaching program for our senior leadership team.',
        consentAccepted: true,
        status: ApplicationStatus.Approved,
        isActive: true,
        mustChangePassword: false,
        tokenVersion: 0,
        reviewNote: 'Verified documents',
        approvedAt: new Date('2026-01-01T00:00:00.000Z'),
        approvedBy: String(admin!.id),
      });

      const cookie = await adminCookie();
      const response = await h
        .send('get', path, { cookie, query: { limit: 50 } })
        .expect(200);

      const item = response.body.data.find(
        (entry: { id: string }) => entry.id === created._id.toString(),
      );
      expectExactKeys(item, instituteEnrichedListKeys);
      expectIsoDate(item.approvedAt);
      expect(item.reviewNote).toBe('Verified documents');
      expect(JSON.stringify(response.body)).not.toContain('passwordHash');
    });

    it('filters by status, search and date range and sorts', async () => {
      await h.seedInstitute({ companyName: 'Alpha Ltd', email: 'alpha@example.com' });
      await h.seedInstitute({
        companyName: 'Beta Ltd',
        email: 'beta@example.com',
        status: ApplicationStatus.Pending,
      });

      const cookie = await adminCookie();

      const byStatus = await h
        .send('get', path, { cookie, query: { status: 'pending' } })
        .expect(200);
      expectPaginatedListKeys(byStatus.body, instituteListKeys);
      expect(byStatus.body.meta).toEqual({
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
      });
      expect(byStatus.body.data[0].status).toBe('pending');

      for (const search of ['beta', 'BETA@EXAMPLE.COM', 'alpha']) {
        const bySearch = await h
          .send('get', path, { cookie, query: { search } })
          .expect(200);
        expectPaginatedListKeys(bySearch.body, instituteListKeys);
        expect(bySearch.body.data).toHaveLength(1);
      }

      const outOfRange = await h
        .send('get', path, { cookie, query: { from: '2030-01-01' } })
        .expect(200);
      expectPaginatedListKeys(outOfRange.body, instituteListKeys);
      expect(outOfRange.body.meta).toEqual({
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 0,
      });

      const asc = await h
        .send('get', path, {
          cookie,
          query: { sortBy: 'createdAt', order: 'asc' },
        })
        .expect(200);
      expectPaginatedListKeys(asc.body, instituteListKeys);
      expect(
        new Date(asc.body.data[0].createdAt).getTime(),
      ).toBeLessThanOrEqual(new Date(asc.body.data[1].createdAt).getTime());
    });
  });

  describe('8. GET /admin/institute-applications/:id', () => {
    it('returns 401 without an admin cookie', async () => {
      const path = `/admin/institute-applications/${nonexistentId('institute')}`;
      const response = await h.send('get', path).expect(401);
      expectApiError(response.body, 401, `/api/v1${path}`);
    });

    it('returns the exact base detail key set with stable values', async () => {
      const { id } = await h.seedInstitute();
      const response = await h
        .send('get', `/admin/institute-applications/${id}`, {
          cookie: await adminCookie(),
        })
        .expect(200);

      expectSuccessKeys(response.body, instituteDetailKeys);
      expectIsoDate(response.body.data.createdAt);
      expectIsoDate(response.body.data.updatedAt);
      expect(normalizeVolatile(response.body.data)).toEqual({
        id: '<id>',
        companyName: 'Contract Institute Ltd',
        contactPersonName: 'Contract Contact',
        email: 'contract-institute@example.com',
        phone: '+92 21 00000000',
        industry: 'Manufacturing',
        requirements:
          'We need leadership training for 200 staff across multiple departments.',
        consentAccepted: true,
        status: 'approved',
        hasPassword: true,
        isActive: true,
        mustChangePassword: false,
        createdAt: '<date>',
        updatedAt: '<date>',
      });
    });

    it('returns the exact enriched detail key set', async () => {
      const admin = await h.models.admin.findOne({
        email: 'contract-admin@example.com',
      });
      const created = await h.models.institute.create({
        companyName: 'Detailed Ltd',
        contactPersonName: 'Detailed Contact',
        email: 'detailed@example.com',
        phone: '+92 21 00000000',
        industry: 'Manufacturing',
        requirements:
          'We need a detailed leadership program for our regional managers.',
        message: 'Please call after office hours.',
        consentAccepted: true,
        status: ApplicationStatus.Approved,
        isActive: true,
        mustChangePassword: false,
        tokenVersion: 0,
        adminNotes: 'Internal follow-up',
        reviewNote: 'Verified documents',
        approvedAt: new Date('2026-01-01T00:00:00.000Z'),
        statusUpdatedAt: new Date('2026-01-02T00:00:00.000Z'),
        statusUpdatedBy: String(admin!.id),
      });
      const response = await h
        .send('get', `/admin/institute-applications/${String(created._id)}`, {
          cookie: await adminCookie(),
        })
        .expect(200);

      expectSuccessKeys(response.body, instituteFullDetailKeys);
      expectIsoDate(response.body.data.approvedAt);
      expectIsoDate(response.body.data.statusUpdatedAt);
      expectExactKeys(response.body.data.statusUpdatedBy, ['id', 'name']);
      expect(normalizeVolatile(response.body.data)).toEqual({
        id: '<id>',
        companyName: 'Detailed Ltd',
        contactPersonName: 'Detailed Contact',
        email: 'detailed@example.com',
        phone: '+92 21 00000000',
        industry: 'Manufacturing',
        requirements:
          'We need a detailed leadership program for our regional managers.',
        message: 'Please call after office hours.',
        consentAccepted: true,
        status: 'approved',
        adminNotes: 'Internal follow-up',
        reviewNote: 'Verified documents',
        hasPassword: false,
        isActive: true,
        approvedAt: '<date>',
        mustChangePassword: false,
        statusUpdatedAt: '<date>',
        statusUpdatedBy: { id: '<id>', name: 'Contract Admin' },
        createdAt: '<date>',
        updatedAt: '<date>',
      });
    });

    it('returns 404 for a valid but unknown id', async () => {
      const path = `/admin/institute-applications/${nonexistentId('institute')}`;
      const response = await h
        .send('get', path, { cookie: await adminCookie() })
        .expect(404);
      expectApiError(response.body, 404, `/api/v1${path}`, {
        message: 'Institute application not found',
      });
    });

    it('returns 400 with details for an invalid id', async () => {
      const path = `/admin/institute-applications/${INVALID_ID}`;
      const response = await h
        .send('get', path, { cookie: await adminCookie() })
        .expect(400);
      expectApiError(response.body, 400, `/api/v1${path}`, {
        hasDetails: true,
      });
      expectValidationDetail(response.body, 'id');
    });
  });

  describe('9. PATCH /admin/institute-applications/:id', () => {
    it('returns 401 without an admin cookie', async () => {
      const path = `/admin/institute-applications/${nonexistentId('institute')}`;
      const response = await h
        .send('patch', path, { body: { status: 'contacted' } })
        .expect(401);
      expectApiError(response.body, 401, `/api/v1${path}`);
    });

    it('updates status, notes and audit fields with the exact key set', async () => {
      const { id } = await h.seedInstitute({ status: ApplicationStatus.Pending });
      const response = await h
        .send('patch', `/admin/institute-applications/${id}`, {
          cookie: await adminCookie(),
          body: {
            status: 'contacted',
            adminNotes: 'Call scheduled.',
            reviewNote: 'Verified documents',
          },
        })
        .expect(200);

      expectSuccessKeys(response.body, instituteAuditDetailKeys);
      expectIsoDate(response.body.data.statusUpdatedAt);
      expectExactKeys(response.body.data.statusUpdatedBy, ['id', 'name']);
      expectStringId(response.body.data.statusUpdatedBy.id);
      expect(normalizeVolatile(response.body.data)).toEqual({
        id: '<id>',
        companyName: 'Contract Institute Ltd',
        contactPersonName: 'Contract Contact',
        email: 'contract-institute@example.com',
        phone: '+92 21 00000000',
        industry: 'Manufacturing',
        requirements:
          'We need leadership training for 200 staff across multiple departments.',
        consentAccepted: true,
        status: 'contacted',
        adminNotes: 'Call scheduled.',
        reviewNote: 'Verified documents',
        hasPassword: true,
        isActive: true,
        mustChangePassword: false,
        statusUpdatedAt: '<date>',
        statusUpdatedBy: { id: '<id>', name: 'Contract Admin' },
        createdAt: '<date>',
        updatedAt: '<date>',
      });
    });

    it('stamps approval audit fields with ISO dates', async () => {
      const { id } = await h.seedInstitute({ status: ApplicationStatus.Pending });
      const response = await h
        .send('patch', `/admin/institute-applications/${id}`, {
          cookie: await adminCookie(),
          body: { status: 'approved' },
        })
        .expect(200);

      expectSuccessKeys(response.body, instituteApprovalOnlyDetailKeys);
      expectIsoDate(response.body.data.approvedAt);
      expectIsoDate(response.body.data.statusUpdatedAt);
      expect(response.body.data.statusUpdatedBy.name).toBe('Contract Admin');
      expectStringId(response.body.data.statusUpdatedBy.id);
    });

    it('returns 422 for an empty update and an invalid status', async () => {
      const { id } = await h.seedInstitute();
      const path = `/admin/institute-applications/${id}`;
      const cookie = await adminCookie();

      const empty = await h
        .send('patch', path, { cookie, body: {} })
        .expect(422);
      expectApiError(empty.body, 422, `/api/v1${path}`, {
        message: 'Provide at least one of status, adminNotes or reviewNote',
      });

      const invalid = await h
        .send('patch', path, { cookie, body: { status: 'unknown' } })
        .expect(422);
      expectErrorEnvelope(invalid.body, 422, {
        path: `/api/v1${path}`,
        hasDetails: true,
      });
      expectValidationDetail(invalid.body, 'status');
    });

    it('returns 404 for a valid but unknown id', async () => {
      const path = `/admin/institute-applications/${nonexistentId('institute')}`;
      const response = await h
        .send('patch', path, {
          cookie: await adminCookie(),
          body: { adminNotes: 'No such application' },
        })
        .expect(404);
      expectApiError(response.body, 404, `/api/v1${path}`, {
        message: 'Institute application not found',
      });
    });

    it('returns 400 with details for an invalid id', async () => {
      const path = `/admin/institute-applications/${INVALID_ID}`;
      const response = await h
        .send('patch', path, {
          cookie: await adminCookie(),
          body: { status: 'contacted' },
        })
        .expect(400);
      expectApiError(response.body, 400, `/api/v1${path}`, {
        hasDetails: true,
      });
    });
  });

  describe('10. PATCH /admin/institute-applications/:id/account', () => {
    it('returns 401 without an admin cookie', async () => {
      const path = `/admin/institute-applications/${nonexistentId('institute')}/account`;
      const response = await h
        .send('patch', path, { body: { isActive: false } })
        .expect(401);
      expectApiError(response.body, 401, `/api/v1${path}`);
    });

    it('toggles isActive with the exact detail key set', async () => {
      const { id } = await h.seedInstitute({ isActive: true });
      const path = `/admin/institute-applications/${id}/account`;
      const cookie = await adminCookie();

      const suspended = await h
        .send('patch', path, { cookie, body: { isActive: false } })
        .expect(200);
      expectSuccessKeys(suspended.body, instituteDetailKeys);
      expect(suspended.body.data.isActive).toBe(false);
      expect(normalizeVolatile(suspended.body.data)).toEqual({
        id: '<id>',
        companyName: 'Contract Institute Ltd',
        contactPersonName: 'Contract Contact',
        email: 'contract-institute@example.com',
        phone: '+92 21 00000000',
        industry: 'Manufacturing',
        requirements:
          'We need leadership training for 200 staff across multiple departments.',
        consentAccepted: true,
        status: 'approved',
        hasPassword: true,
        isActive: false,
        mustChangePassword: false,
        createdAt: '<date>',
        updatedAt: '<date>',
      });

      const reactivated = await h
        .send('patch', path, { cookie, body: { isActive: true } })
        .expect(200);
      expectSuccessKeys(reactivated.body, instituteDetailKeys);
      expect(reactivated.body.data.isActive).toBe(true);
    });

    it('returns 422 for an invalid or unknown account field', async () => {
      const { id } = await h.seedInstitute();
      const path = `/admin/institute-applications/${id}/account`;
      const cookie = await adminCookie();

      const invalid = await h
        .send('patch', path, { cookie, body: { isActive: 'no' } })
        .expect(422);
      expectApiError(invalid.body, 422, `/api/v1${path}`, {
        message: 'Validation failed',
        hasDetails: true,
      });
      expectValidationDetail(invalid.body, 'isActive');

      const unknown = await h
        .send('patch', path, {
          cookie,
          body: { isActive: false, unexpected: true },
        })
        .expect(422);
      expectValidationDetail(unknown.body, 'unexpected');
    });

    it('returns 404 for a valid but unknown id', async () => {
      const path = `/admin/institute-applications/${nonexistentId('institute')}/account`;
      const response = await h
        .send('patch', path, {
          cookie: await adminCookie(),
          body: { isActive: false },
        })
        .expect(404);
      expectApiError(response.body, 404, `/api/v1${path}`, {
        message: 'Institute application not found',
      });
    });

    it('returns 400 with details for an invalid id', async () => {
      const path = `/admin/institute-applications/${INVALID_ID}/account`;
      const response = await h
        .send('patch', path, {
          cookie: await adminCookie(),
          body: { isActive: false },
        })
        .expect(400);
      expectApiError(response.body, 400, `/api/v1${path}`, {
        hasDetails: true,
      });
    });
  });

  describe('11. POST /admin/institute-applications/:id/temporary-password', () => {
    it('returns 401 without an admin cookie', async () => {
      const path = `/admin/institute-applications/${nonexistentId('institute')}/temporary-password`;
      const response = await h.send('post', path).expect(401);
      expectApiError(response.body, 401, `/api/v1${path}`);
    });

    it('returns exactly temporaryPassword with no-store caching', async () => {
      const { id } = await h.seedInstitute();
      const path = `/admin/institute-applications/${id}/temporary-password`;
      const response = await h
        .send('post', path, { cookie: await adminCookie() })
        .expect(200);

      expect(response.headers['cache-control']).toBe('no-store');
      expectSuccessKeys(response.body, ['temporaryPassword']);
      expect(typeof response.body.data.temporaryPassword).toBe('string');
      expect(response.body.data.temporaryPassword.length).toBeGreaterThan(0);

      const saved = await h.models.institute
        .findById(id)
        .select('+passwordHash');
      expect(saved?.mustChangePassword).toBe(true);
      expect(saved?.passwordHash).toBeDefined();
      expect(saved?.passwordHash).not.toBe(
        response.body.data.temporaryPassword,
      );
      expect(JSON.stringify(response.body)).not.toContain('passwordHash');
    });

    it('returns 404 for a valid but unknown id', async () => {
      const path = `/admin/institute-applications/${nonexistentId('institute')}/temporary-password`;
      const response = await h
        .send('post', path, { cookie: await adminCookie() })
        .expect(404);
      expectApiError(response.body, 404, `/api/v1${path}`, {
        message: 'Institute application not found',
      });
    });

    it('returns 400 with details for an invalid id', async () => {
      const path = `/admin/institute-applications/${INVALID_ID}/temporary-password`;
      const response = await h
        .send('post', path, { cookie: await adminCookie() })
        .expect(400);
      expectApiError(response.body, 400, `/api/v1${path}`, {
        hasDetails: true,
      });
    });
  });

  // -------------------------------------------------------------------------
  // Trainer applications (4 endpoints)
  // -------------------------------------------------------------------------

  describe('12. POST /trainer-applications', () => {
    it('creates an individual application with the exact success envelope', async () => {
      const response = await h
        .send('post', '/trainer-applications', {
          body: trainerIndividualBody,
        })
        .expect(201);

      expectSuccessKeys(response.body, createResultKeys);
      expectStringId(response.body.data.id);
      expect(response.body.data.message).toBe(applicationSuccessMessage);

      const saved = await h.models.trainer.findById(response.body.data.id);
      expect(saved?.registrationType).toBe('individual');
      expect(saved?.status).toBe(ApplicationStatus.Pending);
    });

    it('returns 201 with a null id when the honeypot is filled', async () => {
      const response = await h
        .send('post', '/trainer-applications', {
          body: { ...trainerIndividualBody, website: 'https://spam.example' },
        })
        .expect(201);

      expectHoneypotResult(response.body, applicationSuccessMessage);
      expect(await h.models.trainer.countDocuments()).toBe(0);
    });

    it('returns 409 for a duplicate email in the same registration type', async () => {
      const path = '/api/v1/trainer-applications';
      await h
        .send('post', '/trainer-applications', {
          body: trainerIndividualBody,
        })
        .expect(201);

      const response = await h
        .send('post', '/trainer-applications', {
          body: {
            ...trainerIndividualBody,
            email: 'APPLICANT@example.com',
          },
        })
        .expect(409);

      expectApiError(response.body, 409, path, {
        message: duplicateTrainerMessage,
      });
    });

    it('returns 422 with details for invalid fields and unknown fields', async () => {
      const invalid = await h
        .send('post', '/trainer-applications', {
          body: { ...trainerIndividualBody, email: 'not-an-email' },
        })
        .expect(422);
      expectApiError(invalid.body, 422, '/api/v1/trainer-applications', {
        message: 'Validation failed',
        hasDetails: true,
      });
      expectValidationDetail(invalid.body, 'email');

      const unknown = await h
        .send('post', '/trainer-applications', {
          body: { ...trainerIndividualBody, hacker: 'nope' },
        })
        .expect(422);
      expectValidationDetail(unknown.body, 'hacker');
      expect(await h.models.trainer.countDocuments()).toBe(0);
    });

    it('returns 422 with details for institute fields on an individual submission', async () => {
      const response = await h
        .send('post', '/trainer-applications', {
          body: {
            ...trainerIndividualBody,
            organizationName: trainerInstituteBody.organizationName,
            organizationSize: trainerInstituteBody.organizationSize,
            industryFocus: trainerInstituteBody.industryFocus,
            registrationNumber: trainerInstituteBody.registrationNumber,
          },
        })
        .expect(422);

      expectValidationDetail(response.body, 'organizationName');
      expectValidationDetail(response.body, 'organizationSize');
      expectValidationDetail(response.body, 'industryFocus');
      expectValidationDetail(response.body, 'registrationNumber');
      expect(await h.models.trainer.countDocuments()).toBe(0);
    });
  });

  describe('13. GET /admin/trainer-applications', () => {
    const path = '/admin/trainer-applications';

    it('returns 401 without an admin cookie', async () => {
      const response = await h.send('get', path).expect(401);
      expectApiError(response.body, 401, `/api/v1${path}`);
    });

    it('returns a paginated list with exact individual item keys and meta', async () => {
      await h.seedTrainer({ email: 'alice@example.com' });
      await h.seedTrainer({
        email: 'bob@example.com',
        fullName: 'Bob Applicant',
      });

      const cookie = await adminCookie();
      const response = await h
        .send('get', path, { cookie, query: { limit: 1 } })
        .expect(200);

      expectPaginatedListKeys(response.body, trainerListKeysIndividual);
      expect(response.body.meta).toEqual({
        page: 1,
        limit: 1,
        total: 2,
        totalPages: 2,
      });
      expectStringId(response.body.data[0].id);
      expectIsoDate(response.body.data[0].createdAt);
    });

    it('returns exact item keys per registration type', async () => {
      await h.seedTrainer({ email: 'alice@example.com' });
      await h.seedTrainer({
        registrationType: 'institute',
        email: 'beta@example.com',
        fullName: undefined,
        organizationName: 'Beta Institute',
        expertise: undefined,
        yearsOfExperience: undefined,
        organizationSize: '11-50',
      });

      const cookie = await adminCookie();

      const individuals = await h
        .send('get', path, {
          cookie,
          query: { registrationType: 'individual' },
        })
        .expect(200);
      expectPaginatedListKeys(individuals.body, trainerListKeysIndividual);
      expect(individuals.body.meta.total).toBe(1);

      const institutes = await h
        .send('get', path, {
          cookie,
          query: { registrationType: 'institute' },
        })
        .expect(200);
      expectPaginatedListKeys(institutes.body, trainerListKeysInstitute);
      expect(institutes.body.meta.total).toBe(1);
      expect(institutes.body.data[0].displayName).toBe('Beta Institute');
    });

    it('filters by status and search and sorts by createdAt', async () => {
      await h.seedTrainer({ email: 'alice@example.com' });
      await h.seedTrainer({
        email: 'bob@example.com',
        fullName: 'Bob Applicant',
        status: ApplicationStatus.Approved,
      });

      const cookie = await adminCookie();

      const byStatus = await h
        .send('get', path, { cookie, query: { status: 'approved' } })
        .expect(200);
      expectPaginatedListKeys(byStatus.body, trainerListKeysIndividual);
      expect(byStatus.body.meta).toEqual({
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
      });
      expect(byStatus.body.data[0].status).toBe('approved');

      const bySearch = await h
        .send('get', path, { cookie, query: { search: 'bob' } })
        .expect(200);
      expectPaginatedListKeys(bySearch.body, trainerListKeysIndividual);
      expect(bySearch.body.data).toHaveLength(1);

      const asc = await h
        .send('get', path, {
          cookie,
          query: { sortBy: 'createdAt', order: 'asc' },
        })
        .expect(200);
      expectPaginatedListKeys(asc.body, trainerListKeysIndividual);
      expect(
        new Date(asc.body.data[0].createdAt).getTime(),
      ).toBeLessThanOrEqual(new Date(asc.body.data[1].createdAt).getTime());

      const outOfRange = await h
        .send('get', path, { cookie, query: { from: '2030-01-01' } })
        .expect(200);
      expectPaginatedListKeys(outOfRange.body, trainerListKeysIndividual);
      expect(outOfRange.body.meta).toEqual({
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 0,
      });
    });
  });

  describe('14. GET /admin/trainer-applications/:id', () => {
    it('returns 401 without an admin cookie', async () => {
      const path = `/admin/trainer-applications/${nonexistentId('trainer')}`;
      const response = await h.send('get', path).expect(401);
      expectApiError(response.body, 401, `/api/v1${path}`);
    });

    it('returns the exact individual detail key set', async () => {
      const { id } = await h.seedTrainer();
      const response = await h
        .send('get', `/admin/trainer-applications/${id}`, {
          cookie: await adminCookie(),
        })
        .expect(200);

      expectSuccessKeys(response.body, trainerDetailKeysIndividual);
      expectIsoDate(response.body.data.createdAt);
      expectIsoDate(response.body.data.updatedAt);
      expect(normalizeVolatile(response.body.data)).toEqual({
        id: '<id>',
        registrationType: 'individual',
        displayName: 'Contract Trainer',
        fullName: 'Contract Trainer',
        email: 'contract-trainer@example.com',
        phone: '+92 300 0000000',
        city: 'Karachi',
        expertise: 'Leadership',
        yearsOfExperience: 7,
        keySkills: [],
        introduction:
          'I design and deliver interactive leadership workshops for mid-level managers.',
        consentAccepted: true,
        status: 'pending',
        createdAt: '<date>',
        updatedAt: '<date>',
      });
    });

    it('returns a different exact detail key set for an institute', async () => {
      const { id } = await h.seedTrainer({
        registrationType: 'institute',
        email: 'contract-trainer-institute@example.com',
        organizationName: 'Alpha Institute',
        industryFocus: 'Corporate training',
        organizationSize: '11-50',
        registrationNumber: 'SECP-654321',
        fullName: undefined,
        professionalTitle: undefined,
        expertise: undefined,
        yearsOfExperience: undefined,
        keySkills: [],
      });
      const response = await h
        .send('get', `/admin/trainer-applications/${id}`, {
          cookie: await adminCookie(),
        })
        .expect(200);

      expectSuccessKeys(response.body, trainerDetailKeysInstitute);
      expect(normalizeVolatile(response.body.data)).toEqual({
        id: '<id>',
        registrationType: 'institute',
        displayName: 'Alpha Institute',
        organizationName: 'Alpha Institute',
        email: 'contract-trainer-institute@example.com',
        phone: '+92 300 0000000',
        city: 'Karachi',
        keySkills: [],
        introduction:
          'I design and deliver interactive leadership workshops for mid-level managers.',
        industryFocus: 'Corporate training',
        organizationSize: '11-50',
        registrationNumber: 'SECP-654321',
        consentAccepted: true,
        status: 'pending',
        createdAt: '<date>',
        updatedAt: '<date>',
      });
      expect(response.body.data.fullName).toBeUndefined();
    });

    it('returns 404 for a valid but unknown id', async () => {
      const path = `/admin/trainer-applications/${nonexistentId('trainer')}`;
      const response = await h
        .send('get', path, { cookie: await adminCookie() })
        .expect(404);
      expectApiError(response.body, 404, `/api/v1${path}`, {
        message: 'Trainer application not found',
      });
    });

    it('returns 400 with details for an invalid id', async () => {
      const path = `/admin/trainer-applications/${INVALID_ID}`;
      const response = await h
        .send('get', path, { cookie: await adminCookie() })
        .expect(400);
      expectApiError(response.body, 400, `/api/v1${path}`, {
        hasDetails: true,
      });
      expectValidationDetail(response.body, 'id');
    });
  });

  describe('15. PATCH /admin/trainer-applications/:id', () => {
    it('returns 401 without an admin cookie', async () => {
      const path = `/admin/trainer-applications/${nonexistentId('trainer')}`;
      const response = await h
        .send('patch', path, { body: { status: 'approved' } })
        .expect(401);
      expectApiError(response.body, 401, `/api/v1${path}`);
    });

    it('updates status and notes with ISO audit fields and exact keys', async () => {
      const { id } = await h.seedTrainer();
      const response = await h
        .send('patch', `/admin/trainer-applications/${id}`, {
          cookie: await adminCookie(),
          body: { status: 'approved', adminNotes: 'Looks good.' },
        })
        .expect(200);

      expectSuccessKeys(response.body, [
        ...trainerDetailKeysIndividual,
        'adminNotes',
        'statusUpdatedAt',
        'statusUpdatedBy',
      ]);
      expectIsoDate(response.body.data.statusUpdatedAt);
      expectExactKeys(response.body.data.statusUpdatedBy, ['id', 'name']);
      expectStringId(response.body.data.statusUpdatedBy.id);
      expect(normalizeVolatile(response.body.data)).toEqual({
        id: '<id>',
        registrationType: 'individual',
        displayName: 'Contract Trainer',
        fullName: 'Contract Trainer',
        email: 'contract-trainer@example.com',
        phone: '+92 300 0000000',
        city: 'Karachi',
        expertise: 'Leadership',
        yearsOfExperience: 7,
        keySkills: [],
        introduction:
          'I design and deliver interactive leadership workshops for mid-level managers.',
        consentAccepted: true,
        status: 'approved',
        adminNotes: 'Looks good.',
        statusUpdatedAt: '<date>',
        statusUpdatedBy: { id: '<id>', name: 'Contract Admin' },
        createdAt: '<date>',
        updatedAt: '<date>',
      });
    });

    it('updates adminNotes without stamping status audit fields', async () => {
      const { id } = await h.seedTrainer({
        registrationType: 'institute',
        email: 'notes-institute@example.com',
        organizationName: 'Notes Institute',
        industryFocus: 'Corporate training',
        organizationSize: '11-50',
        registrationNumber: 'SECP-654321',
        fullName: undefined,
        expertise: undefined,
        yearsOfExperience: undefined,
      });
      const response = await h
        .send('patch', `/admin/trainer-applications/${id}`, {
          cookie: await adminCookie(),
          body: { adminNotes: 'Called on Monday.' },
        })
        .expect(200);

      expectSuccessKeys(response.body, [
        ...trainerDetailKeysInstitute,
        'adminNotes',
      ]);
      expect(response.body.data.statusUpdatedAt).toBeUndefined();
      expect(response.body.data.statusUpdatedBy).toBeUndefined();
      expect(response.body.data.adminNotes).toBe('Called on Monday.');
    });

    it('returns 422 for an empty update and an invalid status', async () => {
      const { id } = await h.seedTrainer();
      const path = `/admin/trainer-applications/${id}`;
      const cookie = await adminCookie();

      const empty = await h
        .send('patch', path, { cookie, body: {} })
        .expect(422);
      expectApiError(empty.body, 422, `/api/v1${path}`, {
        message: 'Provide at least one of status or adminNotes',
      });

      const invalid = await h
        .send('patch', path, { cookie, body: { status: 'unknown' } })
        .expect(422);
      expectErrorEnvelope(invalid.body, 422, {
        path: `/api/v1${path}`,
        hasDetails: true,
      });
      expectValidationDetail(invalid.body, 'status');
    });

    it('returns 404 for a valid but unknown id', async () => {
      const path = `/admin/trainer-applications/${nonexistentId('trainer')}`;
      const response = await h
        .send('patch', path, {
          cookie: await adminCookie(),
          body: { status: 'approved' },
        })
        .expect(404);
      expectApiError(response.body, 404, `/api/v1${path}`, {
        message: 'Trainer application not found',
      });
    });

    it('returns 400 with details for an invalid id', async () => {
      const path = `/admin/trainer-applications/${INVALID_ID}`;
      const response = await h
        .send('patch', path, {
          cookie: await adminCookie(),
          body: { status: 'approved' },
        })
        .expect(400);
      expectApiError(response.body, 400, `/api/v1${path}`, {
        hasDetails: true,
      });
    });
  });
});
