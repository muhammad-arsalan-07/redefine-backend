import type { Prisma, Program as SqlProgram } from '../../src/generated/prisma/client.js';
import type { PrismaService } from '../../src/prisma/prisma.service.js';

/**
 * E2E fixture adapter that seeds the SQL `programs` table. IDs are exposed as
 * numeric strings on the wire and as `_id` strings to the shared fixture shape.
 */
export const SQL_PROGRAM_MODEL = Symbol('SQL_PROGRAM_MODEL');

export interface SqlProgramTestDocument {
  id: string;
  _id: string;
  title: string;
  slug: string;
  category: string;
  categoryId: string;
  description: string;
  shortDescription: string;
  startDate: Date;
  startTime: string;
  location: string;
  locationId: string;
  totalSeats: number;
  totalDays: number;
  price: number;
  currency: string;
  source: string;
  institute?: string;
  instituteId: string | null;
  status: string;
  isPublished: boolean;
  reviewNote?: string;
  reviewedAt?: Date;
  reviewedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

type LegacyProgramData = Record<string, unknown>;

interface IdQuery {
  _id?: string | number;
  id?: string | number;
}

function toId(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0 ? value : undefined;
  }
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return undefined;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

function requiredId(value: unknown, field: string): number {
  const id = toId(value);
  if (id === undefined) {
    throw new TypeError(`${field} must be a positive numeric SQL id`);
  }
  return id;
}

function optionalId(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  return requiredId(value, 'id');
}

function toDate(value: unknown, field: string): Date {
  if (value instanceof Date) return value;
  if (typeof value === 'string' || typeof value === 'number') {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date;
  }
  throw new TypeError(`${field} must be a date`);
}

function text(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function toCreateInput(data: LegacyProgramData): Prisma.ProgramUncheckedCreateInput {
  const slug =
    typeof data.slug === 'string' && data.slug
      ? data.slug
      : `fixture-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    title: text(data.title, 'Fixture Program'),
    slug,
    categoryId: requiredId(data.categoryId ?? data.category, 'category'),
    description: text(data.description, 'Fixture program description.'),
    shortDescription: text(data.shortDescription, 'Fixture program summary.'),
    startDate: toDate(data.startDate, 'startDate'),
    startTime: text(data.startTime, '09:30'),
    locationId: requiredId(data.locationId ?? data.location, 'location'),
    totalSeats: Number(data.totalSeats ?? 40),
    totalDays: Number(data.totalDays ?? 2),
    price: Number(data.price ?? 0),
    currency: text(data.currency, 'PKR'),
    source: text(data.source, 'admin') as Prisma.ProgramUncheckedCreateInput['source'],
    instituteId: optionalId(data.instituteId ?? data.institute),
    status: text(data.status, 'pending') as Prisma.ProgramUncheckedCreateInput['status'],
    isPublished: Boolean(data.isPublished ?? false),
    reviewNote:
      data.reviewNote === undefined || data.reviewNote === null
        ? null
        : text(data.reviewNote, ''),
    reviewedAt:
      data.reviewedAt === undefined || data.reviewedAt === null
        ? null
        : toDate(data.reviewedAt, 'reviewedAt'),
    reviewedById: optionalId(data.reviewedBy ?? data.reviewedById),
    ...(data.createdAt === undefined ? {} : { createdAt: toDate(data.createdAt, 'createdAt') }),
    ...(data.updatedAt === undefined ? {} : { updatedAt: toDate(data.updatedAt, 'updatedAt') }),
  };
}

function toUpdateInput(update: LegacyProgramData): Prisma.ProgramUncheckedUpdateInput {
  const data: Prisma.ProgramUncheckedUpdateInput = {};
  if (update.title !== undefined) data.title = text(update.title, '');
  if (update.slug !== undefined) data.slug = text(update.slug, '');
  if (update.category !== undefined || update.categoryId !== undefined) {
    data.categoryId = requiredId(update.categoryId ?? update.category, 'category');
  }
  if (update.description !== undefined) data.description = text(update.description, '');
  if (update.shortDescription !== undefined) {
    data.shortDescription = text(update.shortDescription, '');
  }
  if (update.startDate !== undefined) {
    data.startDate = toDate(update.startDate, 'startDate');
  }
  if (update.startTime !== undefined) data.startTime = text(update.startTime, '');
  if (update.location !== undefined || update.locationId !== undefined) {
    data.locationId = requiredId(update.locationId ?? update.location, 'location');
  }
  if (update.totalSeats !== undefined) data.totalSeats = Number(update.totalSeats);
  if (update.totalDays !== undefined) data.totalDays = Number(update.totalDays);
  if (update.price !== undefined) data.price = Number(update.price);
  if (update.source !== undefined) {
    data.source = text(update.source, '') as Prisma.ProgramUncheckedUpdateInput['source'];
  }
  if (update.institute !== undefined || update.instituteId !== undefined) {
    data.instituteId = optionalId(update.instituteId ?? update.institute);
  }
  if (update.status !== undefined) {
    data.status = text(update.status, '') as Prisma.ProgramUncheckedUpdateInput['status'];
  }
  if (update.isPublished !== undefined) data.isPublished = Boolean(update.isPublished);
  if (update.reviewNote !== undefined) {
    data.reviewNote =
      update.reviewNote === null ? null : text(update.reviewNote, '');
  }
  if (update.reviewedAt !== undefined) {
    data.reviewedAt =
      update.reviewedAt === null ? null : toDate(update.reviewedAt, 'reviewedAt');
  }
  if (update.reviewedBy !== undefined || update.reviewedById !== undefined) {
    data.reviewedById = optionalId(update.reviewedBy ?? update.reviewedById);
  }
  return data;
}

function toDocument(row: SqlProgram): SqlProgramTestDocument {
  return {
    id: String(row.id),
    _id: String(row.id),
    title: row.title,
    slug: row.slug,
    category: String(row.categoryId),
    categoryId: String(row.categoryId),
    description: row.description,
    shortDescription: row.shortDescription,
    startDate: row.startDate,
    startTime: row.startTime,
    location: String(row.locationId),
    locationId: String(row.locationId),
    totalSeats: row.totalSeats,
    totalDays: row.totalDays,
    price: Number(row.price),
    currency: row.currency,
    source: row.source,
    institute: row.instituteId === null ? undefined : String(row.instituteId),
    instituteId: row.instituteId === null ? null : String(row.instituteId),
    status: row.status,
    isPublished: row.isPublished,
    reviewNote: row.reviewNote ?? undefined,
    reviewedAt: row.reviewedAt ?? undefined,
    reviewedBy: row.reviewedById === null ? undefined : String(row.reviewedById),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function idFromWhere(where: IdQuery = {}): number | undefined {
  return toId(where._id ?? where.id);
}

export class SqlProgramTestModel {
  constructor(private readonly prisma: PrismaService) {}

  get collection() {
    return {
      insertOne: async (
        data: LegacyProgramData,
      ): Promise<{ insertedId: string }> => {
        const row = await this.prisma.program.create({ data: toCreateInput(data) });
        return { insertedId: String(row.id) };
      },
    };
  }

  async deleteMany(_where?: unknown): Promise<number> {
    return (await this.prisma.program.deleteMany()).count;
  }

  async countDocuments(where: IdQuery = {}): Promise<number> {
    const id = idFromWhere(where);
    return this.prisma.program.count(
      id === undefined ? { where: {} } : { where: { id } },
    );
  }

  async create(data: LegacyProgramData): Promise<SqlProgramTestDocument> {
    return toDocument(await this.prisma.program.create({ data: toCreateInput(data) }));
  }

  async insertMany(
    docs: LegacyProgramData[],
  ): Promise<SqlProgramTestDocument[]> {
    const created: SqlProgramTestDocument[] = [];
    for (const doc of docs) {
      created.push(await this.create(doc));
    }
    return created;
  }

  async findById(id: string | number): Promise<SqlProgramTestDocument | null> {
    const programId = toId(id);
    if (programId === undefined) return null;
    const row = await this.prisma.program.findUnique({ where: { id: programId } });
    return row ? toDocument(row) : null;
  }

  async findOne(where: IdQuery = {}): Promise<SqlProgramTestDocument | null> {
    const id = idFromWhere(where);
    return id === undefined ? null : this.findById(id);
  }

  async findByIdAndUpdate(
    id: string | number,
    update: LegacyProgramData,
  ): Promise<SqlProgramTestDocument | null> {
    const programId = toId(id);
    if (programId === undefined) return null;
    const row = await this.prisma.program.update({
      where: { id: programId },
      data: toUpdateInput(update),
    });
    return toDocument(row);
  }
}
