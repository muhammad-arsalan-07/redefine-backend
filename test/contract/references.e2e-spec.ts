import {
  createContractHarness,
  expectErrorEnvelope,
  expectExactKeys,
  expectIsoDate,
  expectStringId,
  expectSuccessKeys,
  expectSuccessListKeys,
  normalizeVolatile,
  type SeedReferenceResult,
} from './support.js';
import { closeTestApp } from '../support/create-test-app.js';
import { INVALID_ID, nonexistentId } from '../support/ids.js';

type Harness = Awaited<ReturnType<typeof createContractHarness>>;

interface ResourceConfig {
  label: string;
  singular: string;
  capitalizedSingular: string;
  basePath: string;
  idResource: 'category' | 'location';
  seed: (harness: Harness, name: string) => Promise<SeedReferenceResult>;
  seedPartner: (harness: Harness) => Promise<SeedReferenceResult>;
  seedUse: (
    harness: Harness,
    itemId: string,
    partnerId: string,
  ) => Promise<unknown>;
  rawName: string;
  normalizedName: string;
  slugPrefix: string;
  renameName: string;
  duplicateName: string;
  inUseMessage: (count: number) => string;
  inUseDetailsField: string;
}

const ITEM_KEYS = [
  'id',
  'name',
  'slug',
  'programCount',
  'createdAt',
  'updatedAt',
];

const RESOURCES: ResourceConfig[] = [
  {
    label: 'admin categories',
    singular: 'category',
    capitalizedSingular: 'Category',
    basePath: '/admin/categories',
    idResource: 'category',
    seed: (harness, name) => harness.seedCategory(name),
    seedPartner: (harness) => harness.seedLocation('Partner City'),
    seedUse: (harness, itemId, partnerId) =>
      harness.seedProgram({ categoryId: itemId, locationId: partnerId }),
    rawName: '  Executive   &  Team   Retreats  ',
    normalizedName: 'Executive & Team Retreats',
    slugPrefix: 'executive-team-retreats',
    renameName: 'Executive Retreats Updated',
    duplicateName: 'Professional Coaching',
    inUseMessage: (count) =>
      `Category is used by ${count} program${count === 1 ? '' : 's'} and cannot be deleted.`,
    inUseDetailsField: 'category',
  },
  {
    label: 'admin locations',
    singular: 'location',
    capitalizedSingular: 'Location',
    basePath: '/admin/locations',
    idResource: 'location',
    seed: (harness, name) => harness.seedLocation(name),
    seedPartner: (harness) => harness.seedCategory('Partner Program Type'),
    seedUse: (harness, itemId, partnerId) =>
      harness.seedProgram({ categoryId: partnerId, locationId: itemId }),
    rawName: '  Karachi   Central  ',
    normalizedName: 'Karachi Central',
    slugPrefix: 'karachi-central',
    renameName: 'Karachi Central Updated',
    duplicateName: 'Lahore',
    inUseMessage: (count) =>
      `Location is used by ${count} program${count === 1 ? '' : 's'} and cannot be deleted.`,
    inUseDetailsField: 'location',
  },
];

describe('Contract: admin reference catalogs', () => {
  let h: Harness;
  let adminCookie: string;

  beforeAll(async () => {
    h = await createContractHarness();
  }, 120_000);

  afterAll(async () => {
    await closeTestApp(h.app);
  }, 30_000);

  beforeEach(async () => {
    await h.reset();
    await h.seedAdmin();
    adminCookie = await h.loginAdmin();
  });

  function expectItemShape(value: unknown): Record<string, unknown> {
    expectExactKeys(value, ITEM_KEYS);
    const item = value as Record<string, unknown>;
    expectStringId(item.id);
    expect(typeof item.name).toBe('string');
    expect(typeof item.slug).toBe('string');
    expect(typeof item.programCount).toBe('number');
    expectIsoDate(item.createdAt);
    expectIsoDate(item.updatedAt);
    return item;
  }

  async function issueInstituteCookie(): Promise<string> {
    await h.seedInstitute();
    return h.loginInstitute();
  }

  async function assertAdminOnly(
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    body?: unknown,
  ): Promise<void> {
    const cookie = await issueInstituteCookie();
    const options = body === undefined ? {} : { body };

    const missing = await h.send(method, path, options);
    expect(missing.status).toBe(401);
    expectErrorEnvelope(missing.body, 401);

    const institute = await h.send(method, path, { ...options, cookie });
    expect(institute.status).toBe(401);
    expectErrorEnvelope(institute.body, 401);
  }

  function expectFieldDetails(body: unknown, field: string): void {
    const details = (body as { details: Array<{ field: string }> }).details;
    expect(details.some((detail) => detail.field === field)).toBe(true);
  }

  describe.each(RESOURCES)('$label', (cfg) => {
    describe('GET list', () => {
      it('returns a sorted success list with exact item keys and program counts', async () => {
        const alpha = await cfg.seed(h, 'Alpha Track');
        const mike = await cfg.seed(h, 'Mike Track');
        const zulu = await cfg.seed(h, 'Zulu Track');
        const partner = await cfg.seedPartner(h);
        await cfg.seedUse(h, alpha.id, partner.id);
        await cfg.seedUse(h, zulu.id, partner.id);

        const res = await h.send('get', cfg.basePath, {
          cookie: adminCookie,
        }).expect(200);

        expectSuccessListKeys(res.body, ITEM_KEYS);
        const data = (res.body as { data: unknown[] }).data;
        expect(data).toHaveLength(3);
        expect(
          data.map((item) => (item as { name: string }).name),
        ).toEqual(['Alpha Track', 'Mike Track', 'Zulu Track']);
        for (const item of data) {
          expectItemShape(item);
        }
        expect(normalizeVolatile(res.body)).toEqual(
          normalizeVolatile({
            success: true,
            data: [
              {
                id: alpha.id,
                name: 'Alpha Track',
                slug: alpha.slug,
                programCount: 1,
                createdAt: '<date>',
                updatedAt: '<date>',
              },
              {
                id: mike.id,
                name: 'Mike Track',
                slug: mike.slug,
                programCount: 0,
                createdAt: '<date>',
                updatedAt: '<date>',
              },
              {
                id: zulu.id,
                name: 'Zulu Track',
                slug: zulu.slug,
                programCount: 1,
                createdAt: '<date>',
                updatedAt: '<date>',
              },
            ],
          }),
        );
      });

      it('rejects requests without an admin cookie', async () => {
        await assertAdminOnly('get', cfg.basePath);
      });
    });

    describe('POST create', () => {
      it('normalizes the name and returns the exact item shape', async () => {
        const res = await h.send('post', cfg.basePath, {
          cookie: adminCookie,
          body: { name: cfg.rawName },
        }).expect(201);

        expectSuccessKeys(res.body, ITEM_KEYS);
        const item = expectItemShape((res.body as { data: unknown }).data);
        expect(item.name).toBe(cfg.normalizedName);
        expect(item.slug).toMatch(
          new RegExp(`^${cfg.slugPrefix}-[a-z0-9]{6}$`),
        );
        expect(item.programCount).toBe(0);
        expect(normalizeVolatile(res.body)).toEqual({
          success: true,
          data: {
            id: '<id>',
            name: cfg.normalizedName,
            slug: item.slug,
            programCount: 0,
            createdAt: '<date>',
            updatedAt: '<date>',
          },
        });
      });

      it('rejects invalid names with a 422 detail envelope', async () => {
        const res = await h.send('post', cfg.basePath, {
          cookie: adminCookie,
          body: { name: '' },
        }).expect(422);

        expectErrorEnvelope(res.body, 422, {
          hasDetails: true,
          message: 'Validation failed',
        });
        expectFieldDetails(res.body, 'name');
      });

      it('rejects case-insensitive duplicate names with 409 details', async () => {
        await h.send('post', cfg.basePath, {
          cookie: adminCookie,
          body: { name: cfg.duplicateName },
        }).expect(201);

        const res = await h.send('post', cfg.basePath, {
          cookie: adminCookie,
          body: { name: cfg.duplicateName.toUpperCase() },
        }).expect(409);

        expectErrorEnvelope(res.body, 409, {
          hasDetails: true,
          message: `A ${cfg.singular} with this name already exists.`,
        });
        expectFieldDetails(res.body, 'name');
      });

      it('rejects requests without an admin cookie', async () => {
        await assertAdminOnly('post', cfg.basePath, {
          name: cfg.normalizedName,
        });
      });
    });

    describe('PATCH update', () => {
      it('renames without changing the slug and returns the exact item shape', async () => {
        const seeded = await cfg.seed(h, 'Original Track');
        const partner = await cfg.seedPartner(h);
        await cfg.seedUse(h, seeded.id, partner.id);

        const res = await h.send('patch', `${cfg.basePath}/${seeded.id}`, {
          cookie: adminCookie,
          body: { name: cfg.renameName },
        }).expect(200);

        expectSuccessKeys(res.body, ITEM_KEYS);
        const item = expectItemShape((res.body as { data: unknown }).data);
        expect(item.id).toBe(seeded.id);
        expect(item.name).toBe(cfg.renameName);
        expect(item.slug).toBe(seeded.slug);
        expect(item.programCount).toBe(1);
        expect(normalizeVolatile(res.body)).toEqual({
          success: true,
          data: {
            id: '<id>',
            name: cfg.renameName,
            slug: seeded.slug,
            programCount: 1,
            createdAt: '<date>',
            updatedAt: '<date>',
          },
        });
      });

      it('returns 404 for a well-formed but nonexistent id', async () => {
        const res = await h.send(
          'patch',
          `${cfg.basePath}/${nonexistentId(cfg.idResource)}`,
          { cookie: adminCookie, body: { name: cfg.renameName } },
        ).expect(404);

        expectErrorEnvelope(res.body, 404, {
          message: `${cfg.capitalizedSingular} not found`,
        });
      });

      it('returns 400 for an invalid id', async () => {
        const res = await h.send('patch', `${cfg.basePath}/${INVALID_ID}`, {
          cookie: adminCookie,
          body: { name: cfg.renameName },
        }).expect(400);

        expectErrorEnvelope(res.body, 400, {
          hasDetails: true,
          message: 'Invalid id',
        });
        expectFieldDetails(res.body, 'id');
      });

      it('returns 409 with details when renaming to a duplicate name', async () => {
        await cfg.seed(h, cfg.duplicateName);
        const target = await cfg.seed(h, 'Target Track');

        const res = await h.send('patch', `${cfg.basePath}/${target.id}`, {
          cookie: adminCookie,
          body: { name: cfg.duplicateName.toUpperCase() },
        }).expect(409);

        expectErrorEnvelope(res.body, 409, {
          hasDetails: true,
          message: `A ${cfg.singular} with this name already exists.`,
        });
        expectFieldDetails(res.body, 'name');
      });

      it('rejects invalid names with a 422 detail envelope', async () => {
        const seeded = await cfg.seed(h, 'Valid Original');

        const res = await h.send('patch', `${cfg.basePath}/${seeded.id}`, {
          cookie: adminCookie,
          body: { name: '' },
        }).expect(422);

        expectErrorEnvelope(res.body, 422, {
          hasDetails: true,
          message: 'Validation failed',
        });
        expectFieldDetails(res.body, 'name');
      });

      it('rejects requests without an admin cookie', async () => {
        await assertAdminOnly(
          'patch',
          `${cfg.basePath}/${nonexistentId(cfg.idResource)}`,
          { name: cfg.renameName },
        );
      });
    });

    describe('DELETE remove', () => {
      it('deletes an unused item and returns its id', async () => {
        const seeded = await cfg.seed(h, 'Deletable Track');

        const res = await h.send('delete', `${cfg.basePath}/${seeded.id}`, {
          cookie: adminCookie,
        }).expect(200);

        expectSuccessKeys(res.body, ['id', 'deleted']);
        const data = (res.body as { data: { id: string; deleted: boolean } })
          .data;
        expect(data.id).toBe(seeded.id);
        expect(data.deleted).toBe(true);
        expect(normalizeVolatile(res.body)).toEqual({
          success: true,
          data: { id: '<id>', deleted: true },
        });
      });

      it('returns 404 for a well-formed but nonexistent id', async () => {
        const res = await h.send(
          'delete',
          `${cfg.basePath}/${nonexistentId(cfg.idResource)}`,
          { cookie: adminCookie },
        ).expect(404);

        expectErrorEnvelope(res.body, 404, {
          message: `${cfg.capitalizedSingular} not found`,
        });
      });

      it('returns 400 for an invalid id', async () => {
        const res = await h.send(
          'delete',
          `${cfg.basePath}/${INVALID_ID}`,
          { cookie: adminCookie },
        ).expect(400);

        expectErrorEnvelope(res.body, 400, {
          hasDetails: true,
          message: 'Invalid id',
        });
        expectFieldDetails(res.body, 'id');
      });

      it('returns 409 with details when programs use the item', async () => {
        const seeded = await cfg.seed(h, 'In Use Track');
        const partner = await cfg.seedPartner(h);
        await cfg.seedUse(h, seeded.id, partner.id);
        await cfg.seedUse(h, seeded.id, partner.id);

        const res = await h.send('delete', `${cfg.basePath}/${seeded.id}`, {
          cookie: adminCookie,
        }).expect(409);

        expectErrorEnvelope(res.body, 409, {
          hasDetails: true,
          message: cfg.inUseMessage(2),
        });
        expectFieldDetails(res.body, cfg.inUseDetailsField);
      });

      it('rejects requests without an admin cookie', async () => {
        await assertAdminOnly(
          'delete',
          `${cfg.basePath}/${nonexistentId(cfg.idResource)}`,
        );
      });
    });
  });
});
