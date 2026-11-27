import type { Category, Location } from '../../src/generated/prisma/client.js';
import type { PrismaService } from '../../src/prisma/prisma.service.js';

/**
 * E2E fixture adapters that seed the SQL `categories` and `locations` tables
 * using the shared fixture document shape.
 */
export const SQL_CATEGORY_MODEL = Symbol('SQL_CATEGORY_MODEL');
export const SQL_LOCATION_MODEL = Symbol('SQL_LOCATION_MODEL');

export interface SqlReferenceDocument {
  id: string;
  _id: string;
  name: string;
  nameKey: string;
  slug: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface SqlReferenceCreateData {
  name: string;
  nameKey: string;
  slug: string;
}

interface IdQuery {
  _id?: string | number;
  id?: string | number;
}

function toDocument(row: Category | Location): SqlReferenceDocument {
  return {
    id: String(row.id),
    _id: String(row.id),
    name: row.name,
    nameKey: row.nameKey,
    slug: row.slug,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function idFromWhere(where: IdQuery = {}): number | undefined {
  const raw = where._id ?? where.id;
  if (raw === undefined) return undefined;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

export class SqlCategoryTestModel {
  constructor(private readonly prisma: PrismaService) {}

  async deleteMany(_where?: unknown): Promise<number> {
    return (await this.prisma.category.deleteMany()).count;
  }

  async countDocuments(where: IdQuery = {}): Promise<number> {
    const id = idFromWhere(where);
    return this.prisma.category.count(
      id === undefined ? { where: {} } : { where: { id } },
    );
  }

  async create(data: SqlReferenceCreateData): Promise<SqlReferenceDocument> {
    return toDocument(await this.prisma.category.create({ data }));
  }

  async findOne(where: IdQuery = {}): Promise<SqlReferenceDocument | null> {
    const id = idFromWhere(where);
    if (id === undefined) return null;
    const row = await this.prisma.category.findUnique({ where: { id } });
    return row ? toDocument(row) : null;
  }
}

export class SqlLocationTestModel {
  constructor(private readonly prisma: PrismaService) {}

  async deleteMany(_where?: unknown): Promise<number> {
    return (await this.prisma.location.deleteMany()).count;
  }

  async countDocuments(where: IdQuery = {}): Promise<number> {
    const id = idFromWhere(where);
    return this.prisma.location.count(
      id === undefined ? { where: {} } : { where: { id } },
    );
  }

  async create(data: SqlReferenceCreateData): Promise<SqlReferenceDocument> {
    return toDocument(await this.prisma.location.create({ data }));
  }

  async findOne(where: IdQuery = {}): Promise<SqlReferenceDocument | null> {
    const id = idFromWhere(where);
    if (id === undefined) return null;
    const row = await this.prisma.location.findUnique({ where: { id } });
    return row ? toDocument(row) : null;
  }
}
