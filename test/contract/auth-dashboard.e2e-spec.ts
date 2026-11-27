import request from 'supertest';
import { ApplicationStatus } from '../../src/common/constants/status.js';
import { INSTITUTE_AUTH_COOKIE_NAME } from '../../src/institute-auth/institute-auth.constants.js';
import {
  ADMIN_COOKIE,
  createContractHarness,
  expectErrorEnvelope,
  expectExactKeys,
  expectIsoDate,
  expectNumber,
  expectStringId,
  expectSuccessKeys,
  normalizeVolatile,
} from './support.js';
import { closeTestApp } from '../support/create-test-app.js';

/** Test-only credentials matching the harness seed helpers. */
const ADMIN_PASSWORD = 'ContractAdminPass1!';
const NEW_ADMIN_PASSWORD = 'ReplacementAdminPass!234';
const INSTITUTE_PASSWORD = 'ContractInstitutePass1!';
const NEW_INSTITUTE_PASSWORD = 'ChangedInstitutePass1!';

function cookieHeader(response: request.Response, name: string): string {
  const raw = response.headers['set-cookie'];
  const cookies = raw
    ? Array.isArray(raw)
      ? raw
      : [String(raw)]
    : [];
  const header = cookies.find((entry) => entry.startsWith(`${name}=`));
  if (!header) throw new Error(`Missing Set-Cookie header for ${name}`);
  return header;
}

describe('Contract: auth and dashboard (M1)', () => {
  let h: Awaited<ReturnType<typeof createContractHarness>>;

  beforeAll(async () => {
    h = await createContractHarness();
  }, 120_000);

  afterAll(async () => {
    await closeTestApp(h.app);
  }, 30_000);

  beforeEach(async () => {
    await h.reset();
  });

  describe('1. POST /api/v1/auth/login', () => {
    it('returns the admin summary and sets a httpOnly SameSite=Lax cookie', async () => {
      const admin = await h.seedAdmin();

      const response = await h.send('post', '/auth/login', {
        body: { email: admin.email, password: ADMIN_PASSWORD },
      }).expect(200);

      expectSuccessKeys(response.body, ['admin']);
      expectExactKeys(response.body.data.admin, ['id', 'name', 'email']);
      const bodyAdmin = response.body.data.admin;
      expectStringId(bodyAdmin.id);
      expect(bodyAdmin.id).toBe(admin.id);
      expect(bodyAdmin.name).toBe(admin.name);
      expect(bodyAdmin.email).toBe(admin.email);

      const cookie = cookieHeader(response, ADMIN_COOKIE);
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=Lax');
      expect(cookie).toContain('Path=/');
      expect(cookie).not.toContain('Secure');
      expect(JSON.stringify(response.body)).not.toContain('token');
    });

    it('returns a generic 401 error envelope for bad credentials', async () => {
      await h.seedAdmin();

      const response = await h.send('post', '/auth/login', {
        body: { email: 'contract-admin@example.com', password: 'WrongPass1!' },
      }).expect(401);

      expectErrorEnvelope(response.body, 401, {
        message: 'Invalid email or password',
        path: '/api/v1/auth/login',
      });
      expect(response.headers['set-cookie']).toBeUndefined();
    });

    it('returns a 422 validation envelope with details for an invalid payload', async () => {
      const response = await h.send('post', '/auth/login', {
        body: { email: 'not-an-email', password: '' },
      }).expect(422);

      expectErrorEnvelope(response.body, 422, {
        message: 'Validation failed',
        path: '/api/v1/auth/login',
        hasDetails: true,
      });
      const details = response.body.details as { field: string }[];
      expect(details.map((detail) => detail.field)).toContain('email');
    });
  });

  describe('2. POST /api/v1/auth/logout', () => {
    it('clears the admin cookie', async () => {
      await h.seedAdmin();
      const cookie = await h.loginAdmin();

      const response = await h.send('post', '/auth/logout', { cookie }).expect(
        200,
      );

      expectSuccessKeys(response.body, ['loggedOut']);
      expect(response.body.data).toEqual({ loggedOut: true });
      expect(cookieHeader(response, ADMIN_COOKIE)).toContain(
        'Expires=Thu, 01 Jan 1970',
      );
    });

    it('is public in the current implementation and succeeds without a cookie', async () => {
      const response = await h.send('post', '/auth/logout').expect(200);

      expectSuccessKeys(response.body, ['loggedOut']);
      expect(response.body.data).toEqual({ loggedOut: true });
      expect(cookieHeader(response, ADMIN_COOKIE)).toContain(
        'Expires=Thu, 01 Jan 1970',
      );
    });
  });

  describe('3. GET /api/v1/auth/me', () => {
    it('returns the current admin with an ISO lastLoginAt', async () => {
      const admin = await h.seedAdmin();
      const cookie = await h.loginAdmin(admin.email);

      const response = await h.send('get', '/auth/me', { cookie }).expect(200);

      expectSuccessKeys(response.body, ['admin']);
      expectExactKeys(response.body.data.admin, [
        'id',
        'name',
        'email',
        'lastLoginAt',
      ]);
      expectStringId(response.body.data.admin.id);
      expect(response.body.data.admin.id).toBe(admin.id);
      expect(response.body.data.admin.name).toBe(admin.name);
      expect(response.body.data.admin.email).toBe(admin.email);
      expectIsoDate(response.body.data.admin.lastLoginAt);
    });

    it('returns a 401 error envelope including the request path without a cookie', async () => {
      const response = await h.send('get', '/auth/me').expect(401);

      expectErrorEnvelope(response.body, 401, {
        path: '/api/v1/auth/me',
      });
    });
  });

  describe('4. POST /api/v1/auth/change-password', () => {
    it('issues a new cookie, revokes the old token and accepts the new password', async () => {
      const admin = await h.seedAdmin();
      const oldCookie = await h.loginAdmin(admin.email);

      const response = await h.send('post', '/auth/change-password', {
        cookie: oldCookie,
        body: {
          currentPassword: ADMIN_PASSWORD,
          newPassword: NEW_ADMIN_PASSWORD,
        },
      }).expect(200);

      expectSuccessKeys(response.body, ['changed']);
      expect(response.body.data).toEqual({ changed: true });
      const newCookie = h.getCookie(response, ADMIN_COOKIE);
      expect(newCookie).not.toBe(oldCookie);

      const oldToken = await h.send('get', '/auth/me', { cookie: oldCookie })
        .expect(401);
      expectErrorEnvelope(oldToken.body, 401, { path: '/api/v1/auth/me' });

      const newToken = await h.send('get', '/auth/me', { cookie: newCookie })
        .expect(200);
      expectSuccessKeys(newToken.body, ['admin']);
    });

    it('returns 400 when the current password is wrong', async () => {
      const admin = await h.seedAdmin();
      const cookie = await h.loginAdmin(admin.email);

      const response = await h.send('post', '/auth/change-password', {
        cookie,
        body: {
          currentPassword: 'WrongCurrent1!',
          newPassword: NEW_ADMIN_PASSWORD,
        },
      }).expect(400);

      expectErrorEnvelope(response.body, 400, {
        message: 'Current password is incorrect',
        path: '/api/v1/auth/change-password',
      });
    });

    it('returns 422 with details for a weak new password', async () => {
      const admin = await h.seedAdmin();
      const cookie = await h.loginAdmin(admin.email);

      const response = await h.send('post', '/auth/change-password', {
        cookie,
        body: { currentPassword: ADMIN_PASSWORD, newPassword: 'short' },
      }).expect(422);

      expectErrorEnvelope(response.body, 422, {
        path: '/api/v1/auth/change-password',
        hasDetails: true,
      });
    });
  });

  describe('5. POST /api/v1/institute/auth/login', () => {
    it('returns the institute profile and sets an isolated cookie with the required flags', async () => {
      const institute = await h.seedInstitute();

      const response = await h.send('post', '/institute/auth/login', {
        body: { email: institute.email, password: INSTITUTE_PASSWORD },
      }).expect(200);

      expectSuccessKeys(response.body, ['institute']);
      const profile = response.body.data.institute;
      expectExactKeys(profile, [
        'id',
        'companyName',
        'email',
        'status',
        'mustChangePassword',
      ]);
      expectStringId(profile.id);
      expect(profile.id).toBe(institute.id);
      expect(profile.companyName).toBe(institute.companyName);
      expect(profile.email).toBe(institute.email);
      expect(profile.status).toBe(ApplicationStatus.Approved);
      expect(profile.mustChangePassword).toBe(false);

      const cookie = cookieHeader(response, INSTITUTE_AUTH_COOKIE_NAME);
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=Lax');
      expect(cookie).toContain('Path=/');
      expect(cookie).toContain('Max-Age=28800');
      expect(cookie).not.toContain('Secure');
      expect(JSON.stringify(response.body)).not.toContain('token');
    });

    it('returns the generic 401 error envelope for bad credentials', async () => {
      await h.seedInstitute();

      const response = await h.send('post', '/institute/auth/login', {
        body: { email: 'contract-institute@example.com', password: 'Wrong1!' },
      }).expect(401);

      expectErrorEnvelope(response.body, 401, {
        message: 'Invalid email or password',
        path: '/api/v1/institute/auth/login',
      });
      expect(response.headers['set-cookie']).toBeUndefined();
    });

    it('returns 403 for a pending institute even with correct credentials', async () => {
      const institute = await h.seedInstitute({
        email: 'pending-institute@example.com',
        status: ApplicationStatus.Pending,
      });

      const response = await h.send('post', '/institute/auth/login', {
        body: { email: institute.email, password: INSTITUTE_PASSWORD },
      }).expect(403);

      expectErrorEnvelope(response.body, 403, {
        message: 'Your application is pending approval',
        path: '/api/v1/institute/auth/login',
      });
      expect(response.headers['set-cookie']).toBeUndefined();
    });
  });

  describe('6. POST /api/v1/institute/auth/logout', () => {
    it('clears the institute cookie', async () => {
      await h.seedInstitute();
      const cookie = await h.loginInstitute();

      const response = await h.send('post', '/institute/auth/logout', {
        cookie,
      }).expect(200);

      expectSuccessKeys(response.body, ['loggedOut']);
      expect(response.body.data).toEqual({ loggedOut: true });
      expect(cookieHeader(response, INSTITUTE_AUTH_COOKIE_NAME)).toContain(
        'Expires=Thu, 01 Jan 1970',
      );
    });

    it('returns a 401 error envelope without a cookie', async () => {
      const response = await h.send('post', '/institute/auth/logout').expect(
        401,
      );

      expectErrorEnvelope(response.body, 401, {
        path: '/api/v1/institute/auth/logout',
      });
    });
  });

  describe('7. GET /api/v1/institute/auth/me', () => {
    it('returns exactly the institute profile keys for a valid cookie', async () => {
      const institute = await h.seedInstitute();
      const cookie = await h.loginInstitute(institute.email);

      const response = await h.send('get', '/institute/auth/me', {
        cookie,
      }).expect(200);

      expectSuccessKeys(response.body, ['institute']);
      const profile = response.body.data.institute;
      expectExactKeys(profile, [
        'id',
        'companyName',
        'email',
        'status',
        'mustChangePassword',
      ]);
      expectStringId(profile.id);
      expect(profile.id).toBe(institute.id);
      expect(profile.companyName).toBe(institute.companyName);
      expect(profile.email).toBe(institute.email);
      expect(profile.status).toBe(ApplicationStatus.Approved);
      expect(profile.mustChangePassword).toBe(false);
    });

    it('returns a 401 error envelope without a cookie', async () => {
      const response = await h.send('get', '/institute/auth/me').expect(401);

      expectErrorEnvelope(response.body, 401, {
        path: '/api/v1/institute/auth/me',
      });
    });
  });

  describe('8. POST /api/v1/institute/auth/change-password', () => {
    it('issues a new cookie and revokes the old one', async () => {
      const institute = await h.seedInstitute();
      const oldCookie = await h.loginInstitute(institute.email);

      const response = await h.send('post', '/institute/auth/change-password', {
        cookie: oldCookie,
        body: {
          currentPassword: INSTITUTE_PASSWORD,
          newPassword: NEW_INSTITUTE_PASSWORD,
        },
      }).expect(200);

      expectSuccessKeys(response.body, ['changed']);
      expect(response.body.data).toEqual({ changed: true });
      const newCookie = h.getCookie(response, INSTITUTE_AUTH_COOKIE_NAME);
      expect(newCookie).not.toBe(oldCookie);

      const oldToken = await h.send('get', '/institute/auth/me', {
        cookie: oldCookie,
      }).expect(401);
      expectErrorEnvelope(oldToken.body, 401, {
        path: '/api/v1/institute/auth/me',
      });

      const newToken = await h.send('get', '/institute/auth/me', {
        cookie: newCookie,
      }).expect(200);
      expectSuccessKeys(newToken.body, ['institute']);
    });

    it('returns 400 when the current password is wrong', async () => {
      const institute = await h.seedInstitute();
      const cookie = await h.loginInstitute(institute.email);

      const response = await h.send('post', '/institute/auth/change-password', {
        cookie,
        body: {
          currentPassword: 'WrongCurrent1!',
          newPassword: NEW_INSTITUTE_PASSWORD,
        },
      }).expect(400);

      expectErrorEnvelope(response.body, 400, {
        message: 'Current password is incorrect',
        path: '/api/v1/institute/auth/change-password',
      });
    });

    it('returns 422 with details for an invalid password', async () => {
      const institute = await h.seedInstitute();
      const cookie = await h.loginInstitute(institute.email);

      const response = await h.send('post', '/institute/auth/change-password', {
        cookie,
        body: { currentPassword: INSTITUTE_PASSWORD, newPassword: 'short' },
      }).expect(422);

      expectErrorEnvelope(response.body, 422, {
        path: '/api/v1/institute/auth/change-password',
        hasDetails: true,
      });
    });
  });

  describe('9. GET /api/v1/admin/dashboard/stats', () => {
    it('returns zeroed counts and empty recent lists with no data', async () => {
      await h.seedAdmin();
      const cookie = await h.loginAdmin();

      const response = await h.send('get', '/admin/dashboard/stats', {
        cookie,
      }).expect(200);

      expectSuccessKeys(response.body, [
        'trainerApplications',
        'instituteApplications',
        'contactMessages',
        'programs',
        'recent',
      ]);
      const data = response.body.data;
      expectExactKeys(data.trainerApplications, [
        'total',
        'pending',
        'contacted',
        'approved',
        'rejected',
      ]);
      expectExactKeys(data.instituteApplications, [
        'total',
        'pending',
        'contacted',
        'approved',
        'rejected',
      ]);
      expectExactKeys(data.contactMessages, ['total', 'new', 'handled']);
      expectExactKeys(data.programs, [
        'total',
        'pending',
        'approved',
        'rejected',
      ]);
      expectExactKeys(data.recent, [
        'trainerApplications',
        'instituteApplications',
        'contactMessages',
      ]);
      expect(data.trainerApplications).toEqual({
        total: 0,
        pending: 0,
        contacted: 0,
        approved: 0,
        rejected: 0,
      });
      expect(data.instituteApplications).toEqual({
        total: 0,
        pending: 0,
        contacted: 0,
        approved: 0,
        rejected: 0,
      });
      expect(data.contactMessages).toEqual({ total: 0, new: 0, handled: 0 });
      expect(data.programs).toEqual({
        total: 0,
        pending: 0,
        approved: 0,
        rejected: 0,
      });
      expect(data.recent).toEqual({
        trainerApplications: [],
        instituteApplications: [],
        contactMessages: [],
      });
    });

    it('counts seeded records and returns at most five normalized recent items', async () => {
      await h.seedAdmin();
      const [trainer, institute, contact] = await Promise.all([
        h.seedTrainer(),
        h.seedInstitute(),
        h.seedContact(),
      ]);
      const category = await h.seedCategory();
      const location = await h.seedLocation();
      await h.seedProgram({ categoryId: category.id, locationId: location.id });
      const cookie = await h.loginAdmin();

      const response = await h.send('get', '/admin/dashboard/stats', {
        cookie,
      }).expect(200);

      expectSuccessKeys(response.body, [
        'trainerApplications',
        'instituteApplications',
        'contactMessages',
        'programs',
        'recent',
      ]);
      const data = response.body.data;
      expect(data.trainerApplications).toEqual({
        total: 1,
        pending: 1,
        contacted: 0,
        approved: 0,
        rejected: 0,
      });
      expect(data.instituteApplications).toEqual({
        total: 1,
        pending: 0,
        contacted: 0,
        approved: 1,
        rejected: 0,
      });
      expect(data.contactMessages).toEqual({ total: 1, new: 1, handled: 0 });
      expect(data.programs).toEqual({
        total: 1,
        pending: 0,
        approved: 1,
        rejected: 0,
      });
      for (const group of [
        data.trainerApplications,
        data.instituteApplications,
        data.contactMessages,
        data.programs,
      ]) {
        for (const value of Object.values(group)) expectNumber(value);
      }

      expectExactKeys(data.recent, [
        'trainerApplications',
        'instituteApplications',
        'contactMessages',
      ]);
      for (const items of [
        data.recent.trainerApplications,
        data.recent.instituteApplications,
        data.recent.contactMessages,
      ]) {
        expect(items.length).toBeLessThanOrEqual(5);
        expect(items).toHaveLength(1);
      }

      const recentTrainer = data.recent.trainerApplications[0];
      const recentInstitute = data.recent.instituteApplications[0];
      const recentContact = data.recent.contactMessages[0];
      expectStringId(recentTrainer.id);
      expectStringId(recentInstitute.id);
      expectStringId(recentContact.id);
      expectIsoDate(recentTrainer.createdAt);
      expectIsoDate(recentInstitute.createdAt);
      expectIsoDate(recentContact.createdAt);
      expect(recentTrainer.id).toBe(trainer.id);
      expect(recentInstitute.id).toBe(institute.id);
      expect(recentContact.id).toBe(contact.id);

      // IDs and timestamps are volatile; the helper pins the stable shape.
      expect(normalizeVolatile(data.recent)).toEqual({
        trainerApplications: [
          {
            id: '<id>',
            fullName: 'Contract Trainer',
            status: ApplicationStatus.Pending,
            createdAt: '<date>',
          },
        ],
        instituteApplications: [
          {
            id: '<id>',
            companyName: 'Contract Institute Ltd',
            status: ApplicationStatus.Approved,
            createdAt: '<date>',
          },
        ],
        contactMessages: [
          {
            id: '<id>',
            name: 'Contract Sender',
            subject: 'Leadership workshop enquiry',
            status: 'new',
            createdAt: '<date>',
          },
        ],
      });
    });

    it('returns a 401 error envelope without an admin cookie', async () => {
      const response = await h.send('get', '/admin/dashboard/stats').expect(
        401,
      );

      expectErrorEnvelope(response.body, 401, {
        path: '/api/v1/admin/dashboard/stats',
      });
    });
  });

  describe('10. GET /api/v1/health', () => {
    it('reports ok status and an up database', async () => {
      const response = await h.send('get', '/health').expect(200);

      expectSuccessKeys(response.body, ['status', 'database']);
      expect(response.body.data).toEqual({ status: 'ok', database: 'up' });
    });
  });
});
