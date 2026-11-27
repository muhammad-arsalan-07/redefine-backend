import sharp from 'sharp';
import { describe, expect } from 'vitest';
import { ProgramSource, ProgramStatus } from '../../src/programs/programs.constants.js';
import {
  IMAGE_CACHE_CONTROL,
  PRIVATE_NO_STORE,
  PUBLIC_CACHE_CONTROL,
  createContractHarness,
  expectErrorEnvelope,
  expectExactKeys,
  expectIsoDate,
  expectNumber,
  expectPaginationMeta,
  expectPaginatedListKeys,
  expectStringId,
  expectSuccessKeys,
  expectSuccessListKeys,
  normalizeVolatile,
} from './support.js';
import { closeTestApp } from '../support/create-test-app.js';
import { INVALID_ID, nonexistentId } from '../support/ids.js';

/** Endpoint-by-endpoint characterization of the current programs API. */

const PUBLIC_KEYS = [
  'id',
  'slug',
  'title',
  'category',
  'description',
  'shortDescription',
  'startDate',
  'startTime',
  'location',
  'totalSeats',
  'totalDays',
  'price',
  'currency',
  'source',
  'imageUrl',
];

const REF_KEYS = ['id', 'name', 'slug'];
const OPTION_KEYS = ['id', 'name'];

/** Keys emitted by `ProgramsService.toDetail` when every optional field is set. */
const DETAIL_KEYS = [
  'id',
  'title',
  'slug',
  'category',
  'description',
  'shortDescription',
  'startDate',
  'startTime',
  'location',
  'totalSeats',
  'totalDays',
  'price',
  'currency',
  'source',
  'institute',
  'status',
  'isPublished',
  'reviewNote',
  'reviewedAt',
  'reviewedBy',
  'imageUrl',
  'createdAt',
  'updatedAt',
];

/** `toDetail` plus the admin-only company-name field. */
const ADMIN_DETAIL_KEYS = [...DETAIL_KEYS, 'instituteCompanyName'];

/** Newly created records have no review audit fields yet. */
const CREATED_INSTITUTE_KEYS = DETAIL_KEYS.filter(
  (key) => !['reviewNote', 'reviewedAt', 'reviewedBy'].includes(key),
);
/** `toAdminDetail` always emits `institute`, as `null` for admin-owned programs. */
const CREATED_ADMIN_KEYS = CREATED_INSTITUTE_KEYS;

const DESCRIPTION =
  'A practical leadership development workshop for junior and mid-level managers across corporate teams.';
const SHORT_DESCRIPTION = 'A practical leadership development workshop.';
const DEFAULT_SHA = '0123456789abcdef0123456789abcdef';
const VERSION = '?v=01234567';
const IMAGE_BYTES = Buffer.from('contract-image-bytes', 'utf8');

type AnyRecord = Record<string, any>;

function isoDate(daysFromToday: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + daysFromToday);
  return date.toISOString().slice(0, 10);
}

async function makeImage(): Promise<Buffer> {
  return sharp({
    create: {
      width: 900,
      height: 600,
      channels: 3,
      background: { r: 120, g: 80, b: 200 },
    },
  })
    .jpeg({ quality: 90 })
    .toBuffer();
}

let h: Awaited<ReturnType<typeof createContractHarness>>;

let category: { id: string; name: string; slug: string };
let location: { id: string; name: string; slug: string };
let secondCategory: { id: string; name: string; slug: string };
let secondLocation: { id: string; name: string; slug: string };
let admin: { id: string; email: string; name: string };
let instituteA: { id: string; email: string; companyName: string };
let instituteB: { id: string; email: string; companyName: string };
let adminCookie: string;
let instituteCookieA: string;
let instituteCookieB: string;

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    title: 'Leadership Foundations Workshop',
    categoryId: category.id,
    description: DESCRIPTION,
    startDate: isoDate(7),
    startTime: '09:30',
    locationId: location.id,
    totalSeats: 40,
    totalDays: 2,
    price: 45000,
    ...overrides,
  };
}

async function createInstituteProgram(
  overrides: Record<string, unknown> = {},
): Promise<AnyRecord> {
  const response = await h
    .send('post', '/institute/programs', {
      cookie: instituteCookieA,
      body: validBody(overrides),
    })
    .expect(201);
  return response.body.data;
}

async function createAdminProgram(
  overrides: Record<string, unknown> = {},
): Promise<AnyRecord> {
  const response = await h
    .send('post', '/admin/programs', {
      cookie: adminCookie,
      body: validBody(overrides),
    })
    .expect(201);
  return response.body.data;
}

function checkPublicRef(value: unknown): void {
  expectExactKeys(value, REF_KEYS);
  const ref = value as AnyRecord;
  expectStringId(ref.id);
  expect(typeof ref.name).toBe('string');
  expect(typeof ref.slug).toBe('string');
}

/** Managed program refs expose id/name only (no slug). */
function checkRef(value: unknown): void {
  expectExactKeys(value, OPTION_KEYS);
  const ref = value as AnyRecord;
  expectStringId(ref.id);
  expect(typeof ref.name).toBe('string');
}

function checkDetailBasics(
  data: AnyRecord,
  refs: 'public' | 'managed' = 'managed',
): void {
  expectStringId(data.id);
  const check = refs === 'public' ? checkPublicRef : checkRef;
  check(data.category);
  check(data.location);
  expectIsoDate(data.startDate);
  expectNumber(data.price);
  expectNumber(data.totalSeats);
  expectNumber(data.totalDays);
  expect(typeof data.currency).toBe('string');
  expect(typeof data.source).toBe('string');
}

function checkImageHeaders(response: { headers: AnyRecord }, cache: string): void {
  expect(response.headers['content-type']).toContain('image/webp');
  expect(response.headers['x-content-type-options']).toBe('nosniff');
  expect(response.headers['etag']).toBe(`"${DEFAULT_SHA}"`);
  expect(response.headers['cache-control']).toBe(cache);
}

function fullDetailFixture(overrides: AnyRecord = {}): AnyRecord {
  return {
    title: 'Leadership Foundations Workshop',
    slug: 'contract-fixture-slug',
    category: { id: category.id, name: category.name },
    description: DESCRIPTION,
    shortDescription: SHORT_DESCRIPTION,
    startDate: new Date().toISOString(),
    startTime: '09:30',
    location: { id: location.id, name: location.name },
    totalSeats: 40,
    totalDays: 2,
    price: 45000,
    currency: 'PKR',
    source: ProgramSource.Admin,
    status: ProgramStatus.Approved,
    isPublished: true,
    reviewNote: 'Contract fixture review note',
    reviewedAt: new Date().toISOString(),
    reviewedBy: admin.id,
    imageUrl: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe('Program endpoints (contract)', () => {
  beforeAll(async () => {
    h = await createContractHarness();
  }, 120_000);

  afterAll(async () => {
    await closeTestApp(h.app);
  }, 30_000);

  beforeEach(async () => {
    await h.reset();
    [category, secondCategory] = await Promise.all([
      h.seedCategory(),
      h.seedCategory('Customized Corporate Training'),
    ]);
    [location, secondLocation] = await Promise.all([
      h.seedLocation(),
      h.seedLocation('Karachi'),
    ]);
    admin = await h.seedAdmin();
    instituteA = await h.seedInstitute({
      email: 'contract-institute-a@example.com',
      companyName: 'Alpha Institute Ltd',
    });
    instituteB = await h.seedInstitute({
      email: 'contract-institute-b@example.com',
      companyName: 'Beta Institute Ltd',
    });
    adminCookie = await h.loginAdmin(admin.email);
    instituteCookieA = await h.loginInstitute(instituteA.email);
    instituteCookieB = await h.loginInstitute(instituteB.email);
  });

  // ---------------------------------------------------------------- Public
  // 1. GET /programs
  describe('1. GET /programs', () => {
    it('returns exact public item keys, refs, dates and image version with public caching', async () => {
      const program = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
      });
      await h.seedProgramImage(program.id);

      const response = await h.send('get', '/programs').expect(200);
      expect(response.headers['cache-control']).toBe(PUBLIC_CACHE_CONTROL);
      expectSuccessListKeys(response.body, PUBLIC_KEYS);
      expect(response.body.meta).toBeUndefined();
      expect(response.body.data).toHaveLength(1);

      const item = response.body.data[0] as AnyRecord;
      expect(item.id).toBe(program.id);
      expect(item.imageUrl).toBe(
        `/api/v1/programs/${program.slug}/image${VERSION}`,
      );
      checkDetailBasics(item, 'public');
    });

    it('shows only approved/published eligible programs, filters by category/location/search and sorts by startDate then title', async () => {
      await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
        status: ProgramStatus.Pending,
        slug: 'hidden-pending',
      });
      await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
        isPublished: false,
        slug: 'hidden-unpublished',
      });
      await h.seedProgram({
        categoryId: secondCategory.id,
        locationId: secondLocation.id,
        title: 'Project Management Basics',
        startDate: new Date(Date.now() + 9 * 86_400_000),
        slug: 'later-program',
      });
      const sharedDate = new Date(Date.now() + 3 * 86_400_000);
      const beta = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
        title: 'Beta Workshop',
        startDate: sharedDate,
        slug: 'beta-workshop',
      });
      const alpha = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
        title: 'Alpha Workshop',
        startDate: sharedDate,
        slug: 'alpha-workshop',
      });

      const list = await h.send('get', '/programs').expect(200);
      expect(list.body.data.map((item: AnyRecord) => item.id)).toEqual([
        alpha.id,
        beta.id,
        ...list.body.data
          .slice(2)
          .map((item: AnyRecord) => item.id as string),
      ]);
      expect(list.body.data).toHaveLength(3);

      const byCategory = await h
        .send('get', '/programs', { query: { category: category.slug } })
        .expect(200);
      expect(byCategory.body.data.map((item: AnyRecord) => item.slug)).toEqual([
        'alpha-workshop',
        'beta-workshop',
      ]);

      const byLocation = await h
        .send('get', '/programs', { query: { location: secondLocation.slug } })
        .expect(200);
      expect(byLocation.body.data.map((item: AnyRecord) => item.slug)).toEqual([
        'later-program',
      ]);

      const bySearch = await h
        .send('get', '/programs', { query: { search: 'Alpha Workshop' } })
        .expect(200);
      expect(bySearch.body.data.map((item: AnyRecord) => item.id)).toEqual([
        alpha.id,
      ]);

      const noMatch = await h
        .send('get', '/programs', { query: { category: 'unknown-slug' } })
        .expect(200);
      expect(noMatch.body.data).toEqual([]);
    });
  });

  // 2. GET /programs/filter-options
  describe('2. GET /programs/filter-options', () => {
    it('returns only referenced categories/locations with id, name and string ids', async () => {
      const hiddenCategory = await h.seedCategory('Hidden Category');
      const hiddenLocation = await h.seedLocation('Hidden Location');
      const visible = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
      });
      await h.seedProgram({
        categoryId: hiddenCategory.id,
        locationId: hiddenLocation.id,
        isPublished: false,
      });

      const response = await h
        .send('get', '/programs/filter-options')
        .expect(200);
      expect(response.headers['cache-control']).toBe(PUBLIC_CACHE_CONTROL);
      expectSuccessKeys(response.body, ['categories', 'locations']);
      expect(response.body.data.categories).toEqual([
        { id: category.id, name: category.name, slug: category.slug },
      ]);
      expect(response.body.data.locations).toEqual([
        { id: location.id, name: location.name, slug: location.slug },
      ]);
      for (const item of [
        ...response.body.data.categories,
        ...response.body.data.locations,
      ]) {
        expectExactKeys(item, REF_KEYS);
        expectStringId(item.id);
      }
      expect(visible.id).not.toBeUndefined();
    });
  });

  // 3. GET /programs/:slug/image
  describe('3. GET /programs/:slug/image', () => {
    it('streams raw stored bytes with immutable public cache headers', async () => {
      const program = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
      });
      await h.seedProgramImage(program.id);

      const response = await h
        .send('get', `/programs/${program.slug}/image`)
        .buffer(true)
        .expect(200);
      expect(Buffer.isBuffer(response.body)).toBe(true);
      expect(Buffer.from(response.body as Buffer)).toEqual(IMAGE_BYTES);
      checkImageHeaders(response, IMAGE_CACHE_CONTROL);
    });

    it('returns an envelope 404 for a missing slug', async () => {
      const response = await h
        .send('get', '/programs/no-such-program/image')
        .expect(404);
      expectErrorEnvelope(response.body, 404, { message: 'Program not found' });
    });
  });

  // 4. GET /programs/:slug
  describe('4. GET /programs/:slug', () => {
    it('returns exactly the 15 public keys with typed values and cached response', async () => {
      const program = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
      });
      await h.seedProgramImage(program.id);

      const response = await h
        .send('get', `/programs/${program.slug}`)
        .expect(200);
      expect(response.headers['cache-control']).toBe(PUBLIC_CACHE_CONTROL);
      expectSuccessKeys(response.body, PUBLIC_KEYS);
      const data = response.body.data as AnyRecord;
      expect(data.id).toBe(program.id);
      expect(data.imageUrl).toBe(
        `/api/v1/programs/${program.slug}/image${VERSION}`,
      );
      checkDetailBasics(data, 'public');
      expectIsoDate(data.startDate);
      expectNumber(data.price);
      for (const hidden of [
        'institute',
        'instituteCompanyName',
        'status',
        'isPublished',
        'reviewNote',
        'reviewedAt',
        'reviewedBy',
        'createdAt',
        'updatedAt',
      ]) {
        expect(data).not.toHaveProperty(hidden);
      }
    });

    it('returns an envelope 404 for a hidden or missing program', async () => {
      const hidden = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
        isPublished: false,
      });
      for (const slug of [hidden.slug, 'missing-slug']) {
        const response = await h.send('get', `/programs/${slug}`).expect(404);
        expectErrorEnvelope(response.body, 404, {
          message: 'Program not found',
        });
      }
    });
  });

  // -------------------------------------------------------------- Institute
  // 5. POST /institute/programs
  describe('5. POST /institute/programs', () => {
    it('creates a pending, unpublished, institute-owned program with server defaults', async () => {
      const response = await h
        .send('post', '/institute/programs', {
          cookie: instituteCookieA,
          body: validBody(),
        })
        .expect(201);
      expectSuccessKeys(response.body, CREATED_INSTITUTE_KEYS);
      const data = response.body.data as AnyRecord;
      checkDetailBasics(data);
      expect(data).toMatchObject({
        title: validBody().title,
        source: ProgramSource.Institute,
        status: ProgramStatus.Pending,
        isPublished: false,
        institute: instituteA.id,
        currency: 'PKR',
        imageUrl: null,
      });
      expect(data.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*-[a-z0-9]{6}$/);
      expect(data.shortDescription.length).toBeLessThanOrEqual(140);
      expect((await h.models.program.findById(data.id))?.status).toBe(
        ProgramStatus.Pending,
      );
    });

    it('rejects invalid content and forbidden server-owned fields with a 422 envelope', async () => {
      const invalid = await h
        .send('post', '/institute/programs', {
          cookie: instituteCookieA,
          body: validBody({ title: 'A' }),
        })
        .expect(422);
      expectErrorEnvelope(invalid.body, 422, {
        message: 'Validation failed',
        hasDetails: true,
      });

      const forbidden = await h
        .send('post', '/institute/programs', {
          cookie: instituteCookieA,
          body: {
            ...validBody(),
            status: ProgramStatus.Approved,
            isPublished: true,
            source: ProgramSource.Admin,
            institute: instituteB.id,
            slug: 'client-slug',
          },
        })
        .expect(422);
      expectErrorEnvelope(forbidden.body, 422, { hasDetails: true });
      const fields = forbidden.body.details.map(
        (detail: AnyRecord) => detail.field,
      );
      expect(fields).toEqual(
        expect.arrayContaining([
          'status',
          'isPublished',
          'source',
          'institute',
          'slug',
        ]),
      );
    });
  });

  // 6. GET /institute/programs
  describe('6. GET /institute/programs', () => {
    it('lists only the token institute with exact detail keys and pagination meta', async () => {
      await createInstituteProgram({ title: 'Leadership Core Workshop' });
      await createInstituteProgram({
        title: 'Project Management Basics',
        categoryId: secondCategory.id,
      });
      await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
        source: ProgramSource.Institute,
        instituteId: instituteB.id,
        slug: 'other-institute-program',
      });

      const response = await h
        .send('get', '/institute/programs', {
          cookie: instituteCookieA,
          query: { search: 'Leadership Core', page: 1, limit: 1 },
        })
        .expect(200);
      expectPaginatedListKeys(response.body, CREATED_INSTITUTE_KEYS);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.meta).toEqual({
        page: 1,
        limit: 1,
        total: 1,
        totalPages: 1,
      });
      checkDetailBasics(response.body.data[0]);

      const statusFiltered = await h
        .send('get', '/institute/programs', {
          cookie: instituteCookieA,
          query: { status: 'pending', limit: 10 },
        })
        .expect(200);
      expect(statusFiltered.body.data).toHaveLength(2);
      expect(
        await h
          .send('get', '/institute/programs', {
            cookie: instituteCookieA,
            query: { status: 'unknown' },
          })
          .expect(422),
      ).toBeTruthy();
    });
  });

  // 7. GET /institute/programs/:id
  describe('7. GET /institute/programs/:id', () => {
    it('returns the full detail key set and stable normalized content', async () => {
      const seeded = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
        source: ProgramSource.Institute,
        instituteId: instituteA.id,
        status: ProgramStatus.Approved,
        isPublished: true,
        slug: 'institute-detail-program',
      });

      const response = await h
        .send('get', `/institute/programs/${seeded.id}`, {
          cookie: instituteCookieA,
        })
        .expect(200);
      expectSuccessKeys(response.body, DETAIL_KEYS);
      checkDetailBasics(response.body.data);
      const expected = fullDetailFixture({
        id: seeded.id,
        slug: seeded.slug,
        source: ProgramSource.Institute,
        institute: instituteA.id,
        instituteCompanyName: undefined,
        reviewedAt: new Date().toISOString(),
        reviewedBy: admin.id,
      });
      delete expected.instituteCompanyName;
      expect(normalizeVolatile(response.body.data)).toEqual(
        normalizeVolatile(expected),
      );
    });

    it('returns 400 for INVALID_ID and 404 for a valid-but-missing id or another institute program', async () => {
      const badId = await h
        .send('get', `/institute/programs/${INVALID_ID}`, {
          cookie: instituteCookieA,
        })
        .expect(400);
      expectErrorEnvelope(badId.body, 400, { hasDetails: true });

      const missing = await h
        .send('get', `/institute/programs/${nonexistentId('program')}`, {
          cookie: instituteCookieA,
        })
        .expect(404);
      expectErrorEnvelope(missing.body, 404, {
        message: 'Program not found',
      });

      const owned = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
        source: ProgramSource.Institute,
        instituteId: instituteA.id,
      });
      const foreign = await h
        .send('get', `/institute/programs/${owned.id}`, {
          cookie: instituteCookieB,
        })
        .expect(404);
      expectErrorEnvelope(foreign.body, 404, {
        message: 'Program not found',
      });
    });
  });

  // 8. GET /institute/programs/:id/image
  describe('8. GET /institute/programs/:id/image', () => {
    it('streams raw bytes with private no-store headers and ETag', async () => {
      const seeded = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
        source: ProgramSource.Institute,
        instituteId: instituteA.id,
      });
      await h.seedProgramImage(seeded.id);

      const response = await h
        .send('get', `/institute/programs/${seeded.id}/image`, {
          cookie: instituteCookieA,
        })
        .buffer(true)
        .expect(200);
      expect(Buffer.isBuffer(response.body)).toBe(true);
      expect(Buffer.from(response.body as Buffer)).toEqual(IMAGE_BYTES);
      checkImageHeaders(response, PRIVATE_NO_STORE);
    });

    it('returns 400 for INVALID_ID, 404 for missing program/image and 404 for foreign ownership', async () => {
      const badId = await h
        .send('get', `/institute/programs/${INVALID_ID}/image`, {
          cookie: instituteCookieA,
        })
        .expect(400);
      expectErrorEnvelope(badId.body, 400, { hasDetails: true });

      const missing = await h
        .send('get', `/institute/programs/${nonexistentId('program')}/image`, {
          cookie: instituteCookieA,
        })
        .expect(404);
      expectErrorEnvelope(missing.body, 404);

      const noImage = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
        source: ProgramSource.Institute,
        instituteId: instituteA.id,
      });
      const noImageResponse = await h
        .send('get', `/institute/programs/${noImage.id}/image`, {
          cookie: instituteCookieA,
        })
        .expect(404);
      expectErrorEnvelope(noImageResponse.body, 404);

      const foreign = await h
        .send('get', `/institute/programs/${noImage.id}/image`, {
          cookie: instituteCookieB,
        })
        .expect(404);
      expectErrorEnvelope(foreign.body, 404);
    });
  });

  // 9. PUT /institute/programs/:id/image
  describe('9. PUT /institute/programs/:id/image', () => {
    it('stores a valid upload and returns details with an 8-hex image version', async () => {
      const created = await createInstituteProgram();
      const response = await h
        .send('put', `/institute/programs/${created.id}/image`, {
          cookie: instituteCookieA,
        })
        .attach('image', await makeImage(), {
          filename: 'x.jpg',
          contentType: 'image/jpeg',
        })
        .expect(200);
      expectSuccessKeys(response.body, DETAIL_KEYS.filter((key) => key !== 'reviewNote' && key !== 'reviewedAt' && key !== 'reviewedBy'));
      const data = response.body.data as AnyRecord;
      expect(data.imageUrl).toMatch(
        new RegExp(
          `^/api/v1/institute/programs/${created.id}/image\\?v=[a-f0-9]{8}$`,
        ),
      );
      expect(data.status).toBe(ProgramStatus.Pending);
      expect(data.isPublished).toBe(false);
      expect(await h.models.image.countDocuments({ program: created.id })).toBe(
        1,
      );
    });

    it('returns a 400 envelope with details when no file is attached', async () => {
      const created = await createInstituteProgram();
      const response = await h
        .send('put', `/institute/programs/${created.id}/image`, {
          cookie: instituteCookieA,
        })
        .expect(400);
      expectErrorEnvelope(response.body, 400, { hasDetails: true });
    });

    it('rejects INVALID_ID, missing programs and foreign ownership', async () => {
      const badId = await h
        .send('put', `/institute/programs/${INVALID_ID}/image`, {
          cookie: instituteCookieA,
        })
        .attach('image', await makeImage(), {
          filename: 'x.jpg',
          contentType: 'image/jpeg',
        })
        .expect(400);
      expectErrorEnvelope(badId.body, 400, { hasDetails: true });

      const missing = await h
        .send(
          'put',
          `/institute/programs/${nonexistentId('program')}/image`,
          { cookie: instituteCookieA },
        )
        .attach('image', await makeImage(), {
          filename: 'x.jpg',
          contentType: 'image/jpeg',
        })
        .expect(404);
      expectErrorEnvelope(missing.body, 404);

      const owned = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
        source: ProgramSource.Institute,
        instituteId: instituteA.id,
      });
      const foreign = await h
        .send('put', `/institute/programs/${owned.id}/image`, {
          cookie: instituteCookieB,
        })
        .attach('image', await makeImage(), {
          filename: 'x.jpg',
          contentType: 'image/jpeg',
        })
        .expect(404);
      expectErrorEnvelope(foreign.body, 404);
    });
  });

  // 10. DELETE /institute/programs/:id/image
  describe('10. DELETE /institute/programs/:id/image', () => {
    it('removes the image and returns the current full-detail success shape', async () => {
      const seeded = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
        source: ProgramSource.Institute,
        instituteId: instituteA.id,
        slug: 'remove-image-program',
      });
      await h.seedProgramImage(seeded.id);

      const response = await h
        .send('delete', `/institute/programs/${seeded.id}/image`, {
          cookie: instituteCookieA,
        })
        .expect(200);
      expectSuccessKeys(response.body, DETAIL_KEYS);
      expect((response.body.data as AnyRecord).id).toBe(seeded.id);
      expect((response.body.data as AnyRecord).imageUrl).toBeNull();
      expect(await h.models.image.countDocuments({ program: seeded.id })).toBe(
        0,
      );
    });

    it('returns 400/404 envelopes for bad ids and missing programs; absent images are idempotent', async () => {
      const badId = await h
        .send('delete', `/institute/programs/${INVALID_ID}/image`, {
          cookie: instituteCookieA,
        })
        .expect(400);
      expectErrorEnvelope(badId.body, 400, { hasDetails: true });

      const missing = await h
        .send(
          'delete',
          `/institute/programs/${nonexistentId('program')}/image`,
          { cookie: instituteCookieA },
        )
        .expect(404);
      expectErrorEnvelope(missing.body, 404);

      const noImage = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
        source: ProgramSource.Institute,
        instituteId: instituteA.id,
      });
      // Deleting an absent image is currently idempotent: storage.remove is a no-op.
      const noImageResponse = await h
        .send('delete', `/institute/programs/${noImage.id}/image`, {
          cookie: instituteCookieA,
        })
        .expect(200);
      expectSuccessKeys(noImageResponse.body, DETAIL_KEYS);
      expect((noImageResponse.body.data as AnyRecord).imageUrl).toBeNull();

      await h.seedProgramImage(noImage.id);
      const foreign = await h
        .send('delete', `/institute/programs/${noImage.id}/image`, {
          cookie: instituteCookieB,
        })
        .expect(404);
      expectErrorEnvelope(foreign.body, 404);
    });
  });

  // 11. PATCH /institute/programs/:id
  describe('11. PATCH /institute/programs/:id', () => {
    it('edits content, regenerates the slug and resets an approved program to pending', async () => {
      const seeded = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
        source: ProgramSource.Institute,
        instituteId: instituteA.id,
        status: ProgramStatus.Approved,
        isPublished: true,
        slug: 'before-edit-program',
      });

      const response = await h
        .send('patch', `/institute/programs/${seeded.id}`, {
          cookie: instituteCookieA,
          body: { title: 'Advanced Leadership Workshop', totalSeats: 55 },
        })
        .expect(200);
      expectSuccessKeys(response.body, DETAIL_KEYS);
      const data = response.body.data as AnyRecord;
      checkDetailBasics(data);
      expect(data).toMatchObject({
        id: seeded.id,
        title: 'Advanced Leadership Workshop',
        totalSeats: 55,
        status: ProgramStatus.Pending,
        isPublished: false,
      });
      expect(data.slug).toContain('advanced-leadership-workshop');
      expect(data.slug).not.toBe(seeded.slug);
      expect((normalizeVolatile(data) as AnyRecord).reviewNote).toBe(
        'Contract fixture review note',
      );
    });

    it('rejects forbidden fields, empty updates and bad ids', async () => {
      const created = await createInstituteProgram();
      const forbidden = await h
        .send('patch', `/institute/programs/${created.id}`, {
          cookie: instituteCookieA,
          body: { status: ProgramStatus.Approved, isPublished: true },
        })
        .expect(422);
      expectErrorEnvelope(forbidden.body, 422, { hasDetails: true });

      const empty = await h
        .send('patch', `/institute/programs/${created.id}`, {
          cookie: instituteCookieA,
          body: {},
        })
        .expect(422);
      expectErrorEnvelope(empty.body, 422, { hasDetails: true });

      const badId = await h
        .send('patch', `/institute/programs/${INVALID_ID}`, {
          cookie: instituteCookieA,
          body: { totalSeats: 20 },
        })
        .expect(400);
      expectErrorEnvelope(badId.body, 400, { hasDetails: true });

      const missing = await h
        .send(
          'patch',
          `/institute/programs/${nonexistentId('program')}`,
          { cookie: instituteCookieA, body: { totalSeats: 20 } },
        )
        .expect(404);
      expectErrorEnvelope(missing.body, 404, {
        message: 'Program not found',
      });

      const foreign = await h
        .send('patch', `/institute/programs/${created.id}`, {
          cookie: instituteCookieB,
          body: { totalSeats: 99 },
        })
        .expect(404);
      expectErrorEnvelope(foreign.body, 404);
    });
  });

  // 12. DELETE /institute/programs/:id
  describe('12. DELETE /institute/programs/:id', () => {
    it('hard-deletes a pending program with exact { id, deleted } data', async () => {
      const created = await createInstituteProgram();
      const response = await h
        .send('delete', `/institute/programs/${created.id}`, {
          cookie: instituteCookieA,
        })
        .expect(200);
      expectSuccessKeys(response.body, ['id', 'deleted']);
      expect(response.body.data).toEqual({ id: created.id, deleted: true });
      expect(await h.models.program.findById(created.id)).toBeNull();
    });

    it('returns 409 for an approved program', async () => {
      const seeded = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
        source: ProgramSource.Institute,
        instituteId: instituteA.id,
        status: ProgramStatus.Approved,
        isPublished: true,
      });
      const response = await h
        .send('delete', `/institute/programs/${seeded.id}`, {
          cookie: instituteCookieA,
        })
        .expect(409);
      expectErrorEnvelope(response.body, 409, {
        message: 'Ask the RE-DEFINE team to unpublish it',
      });
      expect(await h.models.program.findById(seeded.id)).not.toBeNull();
    });

    it('returns 400/404 envelopes for bad ids, missing programs and foreign ownership', async () => {
      const badId = await h
        .send('delete', `/institute/programs/${INVALID_ID}`, {
          cookie: instituteCookieA,
        })
        .expect(400);
      expectErrorEnvelope(badId.body, 400, { hasDetails: true });

      const missing = await h
        .send('delete', `/institute/programs/${nonexistentId('program')}`, {
          cookie: instituteCookieA,
        })
        .expect(404);
      expectErrorEnvelope(missing.body, 404, {
        message: 'Program not found',
      });

      const created = await createInstituteProgram();
      const foreign = await h
        .send('delete', `/institute/programs/${created.id}`, {
          cookie: instituteCookieB,
        })
        .expect(404);
      expectErrorEnvelope(foreign.body, 404);
    });
  });

  // 13. GET /institute/program-options
  describe('13. GET /institute/program-options', () => {
    it('returns all categories and locations as id/name option pairs', async () => {
      const response = await h
        .send('get', '/institute/program-options', {
          cookie: instituteCookieA,
        })
        .expect(200);
      expectSuccessKeys(response.body, ['categories', 'locations']);
      for (const item of [
        ...response.body.data.categories,
        ...response.body.data.locations,
      ]) {
        expectExactKeys(item, OPTION_KEYS);
        expectStringId(item.id);
      }
      // Reference options are sorted by name, not by insertion order.
      expect(response.body.data.categories).toEqual([
        { id: secondCategory.id, name: secondCategory.name },
        { id: category.id, name: category.name },
      ]);
      expect(response.body.data.locations).toEqual([
        { id: secondLocation.id, name: secondLocation.name },
        { id: location.id, name: location.name },
      ]);
    });
  });

  // ------------------------------------------------------------------ Admin
  // 14. GET /admin/programs
  describe('14. GET /admin/programs', () => {
    it('paginates with exact meta and applies all documented filters and sorting', async () => {
      const adminProgram = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
        title: 'Leadership Core Basics',
        slug: 'admin-core-basics',
      });
      const adminPending = await h.seedProgram({
        categoryId: secondCategory.id,
        locationId: location.id,
        status: ProgramStatus.Pending,
        slug: 'admin-pending-basics',
      });
      const adminRejected = await h.seedProgram({
        categoryId: category.id,
        locationId: secondLocation.id,
        status: ProgramStatus.Rejected,
        slug: 'admin-rejected-basics',
      });
      const pending = await h.seedProgram({
        categoryId: secondCategory.id,
        locationId: location.id,
        source: ProgramSource.Institute,
        instituteId: instituteB.id,
        status: ProgramStatus.Pending,
        slug: 'vendor-leadership-overview',
      });
      const rejected = await h.seedProgram({
        categoryId: category.id,
        locationId: secondLocation.id,
        source: ProgramSource.Institute,
        instituteId: instituteA.id,
        status: ProgramStatus.Rejected,
        slug: 'rejected-retreat-planning',
      });

      const all = await h
        .send('get', '/admin/programs', {
          cookie: adminCookie,
          query: { source: ProgramSource.Admin, limit: 10 },
        })
        .expect(200);
      expectPaginatedListKeys(
        all.body,
        DETAIL_KEYS.filter((key) => key !== 'instituteCompanyName'),
      );
      expect(all.body.data).toHaveLength(3);
      expectPaginationMeta(all.body.meta);
      expect(all.body.meta).toEqual({
        page: 1,
        limit: 10,
        total: 3,
        totalPages: 1,
      });

      const forInstitute = await h
        .send('get', '/admin/programs', {
          cookie: adminCookie,
          query: { source: ProgramSource.Institute, institute: instituteA.id },
        })
        .expect(200);
      expect(forInstitute.body.data.map((item: AnyRecord) => item.id)).toEqual([
        rejected.id,
      ]);
      expectExactKeys(forInstitute.body.data[0], ADMIN_DETAIL_KEYS);
      expect(forInstitute.body.data[0].instituteCompanyName).toBe(
        instituteA.companyName,
      );

      const byCategory = await h
        .send('get', '/admin/programs', {
          cookie: adminCookie,
          query: { category: secondCategory.id, source: ProgramSource.Admin },
        })
        .expect(200);
      expect(byCategory.body.data.map((item: AnyRecord) => item.id)).toEqual([
        adminPending.id,
      ]);

      const byLocation = await h
        .send('get', '/admin/programs', {
          cookie: adminCookie,
          query: { location: secondLocation.id, source: ProgramSource.Institute },
        })
        .expect(200);
      expect(byLocation.body.data.map((item: AnyRecord) => item.id)).toEqual([
        rejected.id,
      ]);

      const byStatus = await h
        .send('get', '/admin/programs', {
          cookie: adminCookie,
          query: { status: ProgramStatus.Approved, source: ProgramSource.Admin },
        })
        .expect(200);
      expect(byStatus.body.data.map((item: AnyRecord) => item.id)).toEqual([
        adminProgram.id,
      ]);

      const bySearch = await h
        .send('get', '/admin/programs', {
          cookie: adminCookie,
          query: { search: 'Leadership Core', source: ProgramSource.Admin },
        })
        .expect(200);
      expect(bySearch.body.data.map((item: AnyRecord) => item.id)).toEqual([
        adminProgram.id,
      ]);

      const sorted = await h
        .send('get', '/admin/programs', {
          cookie: adminCookie,
          query: {
            source: ProgramSource.Admin,
            sortBy: 'startDate',
            order: 'asc',
            limit: 10,
          },
        })
        .expect(200);
      expect(sorted.body.data).toHaveLength(3);

      const rejectedAdmin = await h
        .send('get', '/admin/programs', {
          cookie: adminCookie,
          query: { source: ProgramSource.Admin, status: ProgramStatus.Rejected },
        })
        .expect(200);
      expect(rejectedAdmin.body.data.map((item: AnyRecord) => item.id)).toEqual([
        adminRejected.id,
      ]);

      const pendingInstitute = await h
        .send('get', '/admin/programs', {
          cookie: adminCookie,
          query: {
            source: ProgramSource.Institute,
            status: ProgramStatus.Pending,
          },
        })
        .expect(200);
      expect(
        pendingInstitute.body.data.map((item: AnyRecord) => item.id),
      ).toEqual([pending.id]);

      const paged = await h
        .send('get', '/admin/programs', {
          cookie: adminCookie,
          query: { source: ProgramSource.Admin, page: 2, limit: 1 },
        })
        .expect(200);
      expect(paged.body.meta).toEqual({
        page: 2,
        limit: 1,
        total: 3,
        totalPages: 3,
      });

      const invalid = await h
        .send('get', '/admin/programs', {
          cookie: adminCookie,
          query: { status: 'unknown' },
        })
        .expect(422);
      expectErrorEnvelope(invalid.body, 422, { hasDetails: true });
    });
  });

  // 15. GET /admin/programs/:id
  describe('15. GET /admin/programs/:id', () => {
    it('returns full admin detail including a null institute for admin programs', async () => {
      const seeded = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
        slug: 'admin-full-detail',
      });
      await h.seedProgramImage(seeded.id);

      const response = await h
        .send('get', `/admin/programs/${seeded.id}`, { cookie: adminCookie })
        .expect(200);
      expectSuccessKeys(response.body, DETAIL_KEYS);
      checkDetailBasics(response.body.data);
      const expected = fullDetailFixture({
        id: seeded.id,
        slug: seeded.slug,
        institute: null,
        imageUrl: `/api/v1/admin/programs/${seeded.id}/image${VERSION}`,
      });
      expect(normalizeVolatile(response.body.data)).toEqual(
        normalizeVolatile(expected),
      );
    });

    it('adds instituteCompanyName only for institute-sourced programs', async () => {
      const seeded = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
        source: ProgramSource.Institute,
        instituteId: instituteB.id,
      });
      const response = await h
        .send('get', `/admin/programs/${seeded.id}`, { cookie: adminCookie })
        .expect(200);
      expectSuccessKeys(response.body, ADMIN_DETAIL_KEYS);
      expect(response.body.data.institute).toBe(instituteB.id);
      expect(response.body.data.instituteCompanyName).toBe(
        instituteB.companyName,
      );
    });

    it('returns 400 and 404 envelopes for bad and missing ids', async () => {
      const badId = await h
        .send('get', `/admin/programs/${INVALID_ID}`, { cookie: adminCookie })
        .expect(400);
      expectErrorEnvelope(badId.body, 400, { hasDetails: true });

      const missing = await h
        .send('get', `/admin/programs/${nonexistentId('program')}`, {
          cookie: adminCookie,
        })
        .expect(404);
      expectErrorEnvelope(missing.body, 404, {
        message: 'Program not found',
      });
    });
  });

  // 16. GET /admin/programs/:id/image
  describe('16. GET /admin/programs/:id/image', () => {
    it('streams raw bytes with private no-store headers and ETag', async () => {
      const seeded = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
      });
      await h.seedProgramImage(seeded.id);

      const response = await h
        .send('get', `/admin/programs/${seeded.id}/image`, {
          cookie: adminCookie,
        })
        .buffer(true)
        .expect(200);
      expect(Buffer.isBuffer(response.body)).toBe(true);
      expect(Buffer.from(response.body as Buffer)).toEqual(IMAGE_BYTES);
      checkImageHeaders(response, PRIVATE_NO_STORE);
    });

    it('returns 400/404 envelopes for bad ids, missing programs and missing images', async () => {
      const badId = await h
        .send('get', `/admin/programs/${INVALID_ID}/image`, {
          cookie: adminCookie,
        })
        .expect(400);
      expectErrorEnvelope(badId.body, 400, { hasDetails: true });

      const missing = await h
        .send('get', `/admin/programs/${nonexistentId('program')}/image`, {
          cookie: adminCookie,
        })
        .expect(404);
      expectErrorEnvelope(missing.body, 404);

      const noImage = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
      });
      const response = await h
        .send('get', `/admin/programs/${noImage.id}/image`, {
          cookie: adminCookie,
        })
        .expect(404);
      expectErrorEnvelope(response.body, 404, {
        message: 'Program image not found',
      });
    });
  });

  // 17. POST /admin/programs
  describe('17. POST /admin/programs', () => {
    it('creates an approved, published admin program with exact keys', async () => {
      const response = await h
        .send('post', '/admin/programs', {
          cookie: adminCookie,
          body: validBody({ startDate: isoDate(-30) }),
        })
        .expect(201);
      expectSuccessKeys(response.body, CREATED_ADMIN_KEYS);
      const data = response.body.data as AnyRecord;
      checkDetailBasics(data);
      expect(data).toMatchObject({
        source: ProgramSource.Admin,
        status: ProgramStatus.Approved,
        isPublished: true,
        currency: 'PKR',
        imageUrl: null,
        institute: null,
      });
      expect(data.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*-[a-z0-9]{6}$/);
    });

    it('returns 422 for invalid content and forbidden server-owned fields', async () => {
      const invalid = await h
        .send('post', '/admin/programs', {
          cookie: adminCookie,
          body: validBody({ title: 'A' }),
        })
        .expect(422);
      expectErrorEnvelope(invalid.body, 422, {
        message: 'Validation failed',
        hasDetails: true,
      });

      const forbidden = await h
        .send('post', '/admin/programs', {
          cookie: adminCookie,
          body: {
            ...validBody(),
            source: ProgramSource.Institute,
            status: ProgramStatus.Pending,
            institute: instituteA.id,
            slug: 'client-slug',
          },
        })
        .expect(422);
      expectErrorEnvelope(forbidden.body, 422, { hasDetails: true });
      expect(
        forbidden.body.details.map((detail: AnyRecord) => detail.field),
      ).toEqual(
        expect.arrayContaining(['source', 'status', 'institute', 'slug']),
      );
    });
  });

  // 18. PUT /admin/programs/:id/image
  describe('18. PUT /admin/programs/:id/image', () => {
    it('stores a valid upload keeping admin status and returning an 8-hex version', async () => {
      const created = await createAdminProgram();
      const response = await h
        .send('put', `/admin/programs/${created.id}/image`, {
          cookie: adminCookie,
        })
        .attach('image', await makeImage(), {
          filename: 'x.jpg',
          contentType: 'image/jpeg',
        })
        .expect(200);
      expectSuccessKeys(response.body, CREATED_ADMIN_KEYS);
      const data = response.body.data as AnyRecord;
      expect(data.imageUrl).toMatch(
        new RegExp(
          `^/api/v1/admin/programs/${created.id}/image\\?v=[a-f0-9]{8}$`,
        ),
      );
      expect(data.status).toBe(ProgramStatus.Approved);
      expect(data.isPublished).toBe(true);
    });

    it('returns 400/404 envelopes for a missing file, bad id and missing program', async () => {
      const created = await createAdminProgram();
      const noFile = await h
        .send('put', `/admin/programs/${created.id}/image`, {
          cookie: adminCookie,
        })
        .expect(400);
      expectErrorEnvelope(noFile.body, 400, { hasDetails: true });

      const badId = await h
        .send('put', `/admin/programs/${INVALID_ID}/image`, {
          cookie: adminCookie,
        })
        .attach('image', await makeImage(), {
          filename: 'x.jpg',
          contentType: 'image/jpeg',
        })
        .expect(400);
      expectErrorEnvelope(badId.body, 400, { hasDetails: true });

      const missing = await h
        .send('put', `/admin/programs/${nonexistentId('program')}/image`, {
          cookie: adminCookie,
        })
        .attach('image', await makeImage(), {
          filename: 'x.jpg',
          contentType: 'image/jpeg',
        })
        .expect(404);
      expectErrorEnvelope(missing.body, 404);
    });
  });

  // 19. DELETE /admin/programs/:id/image
  describe('19. DELETE /admin/programs/:id/image', () => {
    it('removes the image and returns the current full-detail success shape', async () => {
      const seeded = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
      });
      await h.seedProgramImage(seeded.id);
      const response = await h
        .send('delete', `/admin/programs/${seeded.id}/image`, {
          cookie: adminCookie,
        })
        .expect(200);
      expectSuccessKeys(response.body, DETAIL_KEYS);
      expect((response.body.data as AnyRecord).imageUrl).toBeNull();
      expect(await h.models.image.countDocuments({ program: seeded.id })).toBe(
        0,
      );
    });

    it('returns 400/404 envelopes for bad ids and missing programs; absent images are idempotent', async () => {
      const badId = await h
        .send('delete', `/admin/programs/${INVALID_ID}/image`, {
          cookie: adminCookie,
        })
        .expect(400);
      expectErrorEnvelope(badId.body, 400, { hasDetails: true });

      const missing = await h
        .send('delete', `/admin/programs/${nonexistentId('program')}/image`, {
          cookie: adminCookie,
        })
        .expect(404);
      expectErrorEnvelope(missing.body, 404);

      const noImage = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
      });
      // Deleting an absent image is currently idempotent: storage.remove is a no-op.
      const response = await h
        .send('delete', `/admin/programs/${noImage.id}/image`, {
          cookie: adminCookie,
        })
        .expect(200);
      expectSuccessKeys(response.body, DETAIL_KEYS);
      expect((response.body.data as AnyRecord).imageUrl).toBeNull();
    });
  });

  // 20. PATCH /admin/programs/:id/review
  describe('20. PATCH /admin/programs/:id/review', () => {
    it('approves an institute program and records review audit fields', async () => {
      const seeded = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
        source: ProgramSource.Institute,
        instituteId: instituteA.id,
        status: ProgramStatus.Pending,
        isPublished: false,
        reviewNote: undefined,
        reviewedAt: undefined,
      });
      const response = await h
        .send('patch', `/admin/programs/${seeded.id}/review`, {
          cookie: adminCookie,
          body: { status: ProgramStatus.Approved, reviewNote: 'Meets standards' },
        })
        .expect(200);
      expectSuccessKeys(response.body, ADMIN_DETAIL_KEYS);
      const data = response.body.data as AnyRecord;
      checkDetailBasics(data);
      expect(data).toMatchObject({
        id: seeded.id,
        status: ProgramStatus.Approved,
        isPublished: true,
        reviewNote: 'Meets standards',
        reviewedBy: admin.id,
        institute: instituteA.id,
        instituteCompanyName: instituteA.companyName,
      });
      expectIsoDate(data.reviewedAt);
    });

    it('returns 422 for invalid review payloads and admin-source programs', async () => {
      const seeded = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
        source: ProgramSource.Institute,
        instituteId: instituteA.id,
      });
      const empty = await h
        .send('patch', `/admin/programs/${seeded.id}/review`, {
          cookie: adminCookie,
          body: {},
        })
        .expect(422);
      expectErrorEnvelope(empty.body, 422, { hasDetails: true });

      const adminProgram = await createAdminProgram();
      const wrongSource = await h
        .send('patch', `/admin/programs/${adminProgram.id}/review`, {
          cookie: adminCookie,
          body: { status: ProgramStatus.Approved },
        })
        .expect(422);
      expectErrorEnvelope(wrongSource.body, 422, { hasDetails: true });

      const badId = await h
        .send('patch', `/admin/programs/${INVALID_ID}/review`, {
          cookie: adminCookie,
          body: { status: ProgramStatus.Approved },
        })
        .expect(400);
      expectErrorEnvelope(badId.body, 400, { hasDetails: true });

      const missing = await h
        .send(
          'patch',
          `/admin/programs/${nonexistentId('program')}/review`,
          { cookie: adminCookie, body: { status: ProgramStatus.Approved } },
        )
        .expect(404);
      expectErrorEnvelope(missing.body, 404);
    });
  });

  // 21. PATCH /admin/programs/:id/publish
  describe('21. PATCH /admin/programs/:id/publish', () => {
    it('publishes and unpublishes an approved program with exact detail keys', async () => {
      const seeded = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
        status: ProgramStatus.Approved,
        isPublished: false,
      });
      const published = await h
        .send('patch', `/admin/programs/${seeded.id}/publish`, {
          cookie: adminCookie,
          body: { isPublished: true },
        })
        .expect(200);
      expectSuccessKeys(published.body, DETAIL_KEYS);
      expect((published.body.data as AnyRecord).isPublished).toBe(true);

      const unpublished = await h
        .send('patch', `/admin/programs/${seeded.id}/publish`, {
          cookie: adminCookie,
          body: { isPublished: false },
        })
        .expect(200);
      expectSuccessKeys(unpublished.body, DETAIL_KEYS);
      expect((unpublished.body.data as AnyRecord).isPublished).toBe(false);
    });

    it('returns 409 for pending or rejected programs and 422 for invalid payloads', async () => {
      for (const status of [ProgramStatus.Pending, ProgramStatus.Rejected]) {
        const seeded = await h.seedProgram({
          categoryId: category.id,
          locationId: location.id,
          status,
          isPublished: false,
        });
        const conflict = await h
          .send('patch', `/admin/programs/${seeded.id}/publish`, {
            cookie: adminCookie,
            body: { isPublished: true },
          })
          .expect(409);
        expectErrorEnvelope(conflict.body, 409, {
          message: 'Only approved programs can be published or unpublished',
        });
      }

      const approved = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
      });
      const invalid = await h
        .send('patch', `/admin/programs/${approved.id}/publish`, {
          cookie: adminCookie,
          body: {},
        })
        .expect(422);
      expectErrorEnvelope(invalid.body, 422, { hasDetails: true });

      const badId = await h
        .send('patch', `/admin/programs/${INVALID_ID}/publish`, {
          cookie: adminCookie,
          body: { isPublished: true },
        })
        .expect(400);
      expectErrorEnvelope(badId.body, 400, { hasDetails: true });

      const missing = await h
        .send(
          'patch',
          `/admin/programs/${nonexistentId('program')}/publish`,
          { cookie: adminCookie, body: { isPublished: true } },
        )
        .expect(404);
      expectErrorEnvelope(missing.body, 404);
    });
  });

  // 22. PATCH /admin/programs/:id
  describe('22. PATCH /admin/programs/:id', () => {
    it('edits content without changing ownership, status or publication', async () => {
      const seeded = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
        source: ProgramSource.Institute,
        instituteId: instituteA.id,
        status: ProgramStatus.Approved,
        isPublished: true,
        slug: 'admin-edit-before',
      });
      const response = await h
        .send('patch', `/admin/programs/${seeded.id}`, {
          cookie: adminCookie,
          body: { title: 'Advanced Leadership Workshop', totalSeats: 55 },
        })
        .expect(200);
      expectSuccessKeys(response.body, ADMIN_DETAIL_KEYS);
      const data = response.body.data as AnyRecord;
      checkDetailBasics(data);
      expect(data).toMatchObject({
        id: seeded.id,
        title: 'Advanced Leadership Workshop',
        totalSeats: 55,
        status: ProgramStatus.Approved,
        isPublished: true,
        source: ProgramSource.Institute,
        institute: instituteA.id,
        instituteCompanyName: instituteA.companyName,
      });
      expect(data.slug).toContain('advanced-leadership-workshop');
    });

    it('rejects forbidden fields and bad ids with envelopes', async () => {
      const seeded = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
      });
      const forbidden = await h
        .send('patch', `/admin/programs/${seeded.id}`, {
          cookie: adminCookie,
          body: { status: ProgramStatus.Pending, institute: instituteB.id },
        })
        .expect(422);
      expectErrorEnvelope(forbidden.body, 422, { hasDetails: true });

      const empty = await h
        .send('patch', `/admin/programs/${seeded.id}`, {
          cookie: adminCookie,
          body: {},
        })
        .expect(422);
      expectErrorEnvelope(empty.body, 422, { hasDetails: true });

      const badId = await h
        .send('patch', `/admin/programs/${INVALID_ID}`, {
          cookie: adminCookie,
          body: { price: 1 },
        })
        .expect(400);
      expectErrorEnvelope(badId.body, 400, { hasDetails: true });

      const missing = await h
        .send('patch', `/admin/programs/${nonexistentId('program')}`, {
          cookie: adminCookie,
          body: { price: 1 },
        })
        .expect(404);
      expectErrorEnvelope(missing.body, 404);
    });
  });

  // 23. DELETE /admin/programs/:id
  describe('23. DELETE /admin/programs/:id', () => {
    it('hard-deletes a program with exact { id, deleted } data', async () => {
      const seeded = await h.seedProgram({
        categoryId: category.id,
        locationId: location.id,
      });
      const response = await h
        .send('delete', `/admin/programs/${seeded.id}`, { cookie: adminCookie })
        .expect(200);
      expectSuccessKeys(response.body, ['id', 'deleted']);
      expect(response.body.data).toEqual({ id: seeded.id, deleted: true });
      expect(await h.models.program.findById(seeded.id)).toBeNull();
    });

    it('returns 400 and 404 envelopes for bad and missing ids', async () => {
      const badId = await h
        .send('delete', `/admin/programs/${INVALID_ID}`, { cookie: adminCookie })
        .expect(400);
      expectErrorEnvelope(badId.body, 400, { hasDetails: true });

      const missing = await h
        .send('delete', `/admin/programs/${nonexistentId('program')}`, {
          cookie: adminCookie,
        })
        .expect(404);
      expectErrorEnvelope(missing.body, 404, {
        message: 'Program not found',
      });
    });
  });

  describe('protected route authentication (all 19 institute/admin endpoints)', () => {
    function protectedRoutes(): Array<{
      method: 'get' | 'post' | 'patch' | 'put' | 'delete';
      path: string;
      body?: unknown;
      area: 'institute' | 'admin';
    }> {
      const otherId = nonexistentId('program');
      return [
      { method: 'post', path: '/institute/programs', body: validBody(), area: 'institute' },
      { method: 'get', path: '/institute/programs', area: 'institute' },
      { method: 'get', path: `/institute/programs/${otherId}`, area: 'institute' },
      { method: 'get', path: `/institute/programs/${otherId}/image`, area: 'institute' },
      { method: 'put', path: `/institute/programs/${otherId}/image`, area: 'institute' },
      { method: 'delete', path: `/institute/programs/${otherId}/image`, area: 'institute' },
      {
        method: 'patch',
        path: `/institute/programs/${otherId}`,
        body: { totalSeats: 20 },
        area: 'institute',
      },
      { method: 'delete', path: `/institute/programs/${otherId}`, area: 'institute' },
      { method: 'get', path: '/institute/program-options', area: 'institute' },
      { method: 'get', path: '/admin/programs', area: 'admin' },
      { method: 'get', path: `/admin/programs/${otherId}`, area: 'admin' },
      { method: 'get', path: `/admin/programs/${otherId}/image`, area: 'admin' },
      { method: 'post', path: '/admin/programs', body: validBody(), area: 'admin' },
      { method: 'put', path: `/admin/programs/${otherId}/image`, area: 'admin' },
      { method: 'delete', path: `/admin/programs/${otherId}/image`, area: 'admin' },
      {
        method: 'patch',
        path: `/admin/programs/${otherId}/review`,
        body: { status: ProgramStatus.Approved },
        area: 'admin',
      },
      {
        method: 'patch',
        path: `/admin/programs/${otherId}/publish`,
        body: { isPublished: true },
        area: 'admin',
      },
      {
        method: 'patch',
        path: `/admin/programs/${otherId}`,
        body: { totalSeats: 20 },
        area: 'admin',
      },
      { method: 'delete', path: `/admin/programs/${otherId}`, area: 'admin' },
      ];
    }

    it('returns 401 envelopes without a cookie', async () => {
      for (const route of protectedRoutes()) {
        const response = await h
          .send(route.method, route.path, { body: route.body })
          .expect(401);
        expectErrorEnvelope(response.body, 401);
      }
    });

    it('returns 401 when the wrong role cookie is supplied', async () => {
      for (const route of protectedRoutes()) {
        const response = await h
          .send(route.method, route.path, {
            cookie:
              route.area === 'institute' ? adminCookie : instituteCookieA,
            ...(route.body !== undefined ? { body: route.body } : {}),
          })
          .expect(401);
        expectErrorEnvelope(response.body, 401);
      }
    });
  });
});
