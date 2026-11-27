import { Prisma } from '../generated/prisma/client.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import { DEFAULT_CATEGORY_NAMES } from '../categories/categories.constants.js';
import { buildCategoryNameKey } from '../categories/category-fields.js';
import { seedDefaultCategories } from './db-seed-categories.js';

interface Row {
  id: number;
  name: string;
  nameKey: string;
  slug: string;
}

function duplicateError(target: string): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('duplicate', {
    code: 'P2002',
    clientVersion: 'test',
    meta: { target: [target] },
  });
}

describe('db-seed-categories', () => {
  let rows: Row[];
  let logs: string[];
  let prisma: PrismaClient;

  beforeEach(() => {
    rows = [];
    logs = [];
    prisma = {
      category: {
        findMany: async () => rows.map((row) => ({ nameKey: row.nameKey })),
        create: async ({ data }: { data: Omit<Row, 'id'> }) => {
          if (rows.some((row) => row.nameKey === data.nameKey)) {
            throw duplicateError('name_key');
          }
          if (rows.some((row) => row.slug === data.slug)) {
            throw duplicateError('slug');
          }
          const row = { id: rows.length + 1, ...data };
          rows.push(row);
          return row;
        },
        count: async () => rows.length,
      },
    } as unknown as PrismaClient;
  });

  function options(apply = false) {
    return { apply, prisma, log: (message: string) => logs.push(message) };
  }

  it('dry-runs by default without writing anything', async () => {
    const report = await seedDefaultCategories(options());

    expect(report.apply).toBe(false);
    expect(report.created).toEqual([...DEFAULT_CATEGORY_NAMES]);
    expect(report.existing).toEqual([]);
    expect(report.totalAfter).toBe(DEFAULT_CATEGORY_NAMES.length);
    expect(rows).toHaveLength(0);
    expect(logs.join('\n')).toContain('DRY RUN');
    expect(logs.join('\n')).toContain('No writes performed');
  });

  it('creates only the six defaults when applied and is idempotent on re-run', async () => {
    const first = await seedDefaultCategories(options(true));

    expect(first.apply).toBe(true);
    expect(first.created).toEqual([...DEFAULT_CATEGORY_NAMES]);
    expect(rows).toHaveLength(6);
    expect(rows.map((row) => row.name).sort()).toEqual(
      [...DEFAULT_CATEGORY_NAMES].sort(),
    );

    const second = await seedDefaultCategories(options(true));

    expect(second.created).toEqual([]);
    expect(second.existing).toEqual([...DEFAULT_CATEGORY_NAMES]);
    expect(second.totalAfter).toBe(6);
    expect(rows).toHaveLength(6);
  });

  it('treats existing names case-insensitively with normalized spacing', async () => {
    rows.push({
      id: 1,
      name: ' professional   coaching ',
      nameKey: buildCategoryNameKey('Professional Coaching'),
      slug: 'professional-coaching-existing',
    });

    const report = await seedDefaultCategories(options(true));

    expect(report.existing).toContain('Professional Coaching');
    expect(report.created).not.toContain('Professional Coaching');
    expect(rows).toHaveLength(DEFAULT_CATEGORY_NAMES.length);
    expect(new Set(rows.map((row) => row.nameKey)).size).toBe(
      DEFAULT_CATEGORY_NAMES.length,
    );
  });
});
