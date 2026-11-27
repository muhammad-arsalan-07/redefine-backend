import 'dotenv/config';
import { ConflictException } from '@nestjs/common';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { CreateCategoryDto } from '../../src/categories/dto/create-category.dto.js';
import { CategoriesService } from '../../src/categories/categories.service.js';
import { CategoryUsageService } from '../../src/categories/category-usage.service.js';
import { CreateLocationDto } from '../../src/locations/dto/create-location.dto.js';
import { LocationsService } from '../../src/locations/locations.service.js';
import { LocationUsageService } from '../../src/locations/location-usage.service.js';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import type { PrismaService } from '../../src/prisma/prisma.service.js';
import { seedDefaultCategories } from '../../src/scripts/db-seed-categories.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createSqlTestDatabase,
  sqlAdminTargets,
  type SqlTestDatabase,
} from '../support/sql-test-db.js';

function createClient(url: string): PrismaClient {
  const parsed = new URL(url);
  return new PrismaClient({
    adapter: new PrismaMariaDb({
      host: parsed.hostname,
      port: Number.parseInt(parsed.port || '3306', 10),
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database: decodeURIComponent(parsed.pathname.slice(1)),
      connectionLimit: 2,
      allowPublicKeyRetrieval: true,
      timezone: 'Z',
    }),
  });
}

describe.each(sqlAdminTargets())('SQL categories and locations on $label', (target) => {
  let database: SqlTestDatabase;
  let prisma: PrismaClient;
  let categories: CategoriesService;
  let locations: LocationsService;

  beforeAll(async () => {
    database = await createSqlTestDatabase(target.url, target.label);
    prisma = createClient(database.url);
    const servicePrisma = prisma as unknown as PrismaService;
    categories = new CategoriesService(
      servicePrisma,
      new CategoryUsageService(servicePrisma),
    );
    locations = new LocationsService(
      servicePrisma,
      new LocationUsageService(servicePrisma),
    );
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await database?.cleanup();
  });

  beforeEach(async () => {
    await prisma.program.deleteMany();
    await prisma.category.deleteMany();
    await prisma.location.deleteMany();
  });

  it('creates normalized categories/locations, keeps slugs stable and sorts by name', async () => {
    const category = Object.assign(new CreateCategoryDto(), {
      name: '  Executive   &  Team   Retreats  ',
    });
    const created = await categories.create(category);

    expect(created.name).toBe('Executive & Team Retreats');
    expect(created.id).toMatch(/^\d+$/);
    expect(created.slug).toMatch(/^[a-z0-9-]+$/);
    expect(created.programCount).toBe(0);

    const renamed = await categories.update(created.id,
      Object.assign(new CreateCategoryDto(), { name: 'Executive Retreats' }),
    );
    expect(renamed.slug).toBe(created.slug);

    await categories.create(
      Object.assign(new CreateCategoryDto(), { name: 'AI Programs' }),
    );
    const listed = await categories.findAll();
    expect(listed.map((item) => item.name)).toEqual([
      'AI Programs',
      'Executive Retreats',
    ]);

    const location = await locations.create(
      Object.assign(new CreateLocationDto(), { name: '  Karachi   Central ' }),
    );
    expect(location.name).toBe('Karachi Central');
    expect(location.id).toMatch(/^\d+$/);
  });

  it('maps duplicate name_key to 409 on create and rename', async () => {
    const first = Object.assign(new CreateCategoryDto(), {
      name: 'Professional Coaching',
    });
    await categories.create(first);

    await expect(
      categories.create(
        Object.assign(new CreateCategoryDto(), { name: 'professional   coaching' }),
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    const second = await categories.create(
      Object.assign(new CreateCategoryDto(), { name: 'AI Programs' }),
    );
    await expect(
      categories.update(
        second.id,
        Object.assign(new CreateCategoryDto(), {
          name: 'PROFESSIONAL   COACHING',
        }),
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('treats Unicode names case-insensitively for duplicates', async () => {
    await categories.create(
      Object.assign(new CreateCategoryDto(), { name: 'Café Leadership' }),
    );

    await expect(
      categories.create(
        Object.assign(new CreateCategoryDto(), { name: 'CAFÉ   LEADERSHIP' }),
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('allows only one of two concurrent duplicate creates', async () => {
    const results = await Promise.allSettled([
      categories.create(
        Object.assign(new CreateCategoryDto(), { name: 'Concurrent Category' }),
      ),
      categories.create(
        Object.assign(new CreateCategoryDto(), { name: 'concurrent   category' }),
      ),
    ]);

    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
      ConflictException,
    );
  });

  it('maps a foreign-key restriction to 409 on delete', async () => {
    const category = await categories.create(
      Object.assign(new CreateCategoryDto(), { name: 'Referenced Category' }),
    );
    const location = await locations.create(
      Object.assign(new CreateLocationDto(), { name: 'Referenced City' }),
    );
    await prisma.program.create({
      data: {
        title: 'FK Program',
        slug: 'fk-program',
        categoryId: Number(category.id),
        locationId: Number(location.id),
        description: 'A long enough description for the SQL schema test.',
        shortDescription: 'Short description',
        startDate: new Date('2026-03-01T00:00:00.000Z'),
        startTime: '09:00',
        totalSeats: 30,
        totalDays: 3,
        price: '12345.67',
        source: 'admin',
      },
    });

    expect(
      (await categories.findAll()).find((item) => item.id === category.id)
        ?.programCount,
    ).toBe(1);
    expect(
      (await locations.findAll()).find((item) => item.id === location.id)
        ?.programCount,
    ).toBe(1);

    await expect(categories.remove(category.id)).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(locations.remove(location.id)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(await prisma.category.count()).toBe(1);
    expect(await prisma.location.count()).toBe(1);
  });

  it('seeds only the six default categories idempotently', async () => {
    const first = await seedDefaultCategories({
      apply: true,
      prisma: prisma as never,
      log: () => undefined,
    });
    expect(first.created).toHaveLength(6);
    expect(first.totalAfter).toBe(6);

    const second = await seedDefaultCategories({
      apply: true,
      prisma: prisma as never,
      log: () => undefined,
    });
    expect(second.created).toEqual([]);
    expect(second.existing).toHaveLength(6);
    expect(await prisma.category.count()).toBe(6);
  });
});
