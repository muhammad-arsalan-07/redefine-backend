import {
  Prisma,
  type ApplicationStatus as SqlApplicationStatus,
  type InstituteApplication as SqlInstituteApplication,
} from '../../src/generated/prisma/client.js';
import type { PrismaService } from '../../src/prisma/prisma.service.js';

/**
 * E2E fixture adapter that seeds the SQL `institute_applications` table using
 * the shared fixture setup shape.
 */
export const SQL_INSTITUTE_MODEL = Symbol('SQL_INSTITUTE_MODEL');

export interface SqlInstituteTestDocument {
  id: number;
  _id: string;
  companyName: string;
  contactPersonName: string;
  email: string;
  phone: string;
  industry: string;
  requirements: string;
  message?: string;
  consentAccepted: boolean;
  status: SqlApplicationStatus;
  adminNotes?: string;
  reviewNote?: string;
  passwordHash?: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  tokenVersion: number;
  failedLoginAttempts: number;
  lockUntil?: Date | null;
  lastLoginAt?: Date | null;
  approvedAt?: Date | null;
  approvedBy?: string;
  statusUpdatedAt?: Date | null;
  statusUpdatedBy?: string;
  approvedById?: number | null;
  statusUpdatedById?: number | null;
  createdAt: Date;
  updatedAt: Date;
  select(fields?: string): SqlInstituteTestDocument;
  save(): Promise<SqlInstituteTestDocument>;
  toObject(): SqlInstituteTestDocument;
}

/**
 * Legacy fixtures sometimes call `.select('+passwordHash')` on a query. SQL
 * already returns every column to the fixture adapter, so `select` is inert.
 */
export type SqlInstituteTestQuery = Promise<SqlInstituteTestDocument | null> & {
  select(fields?: string): SqlInstituteTestQuery;
};

function asQuery(
  promise: Promise<SqlInstituteTestDocument | null>,
): SqlInstituteTestQuery {
  const query = promise as SqlInstituteTestQuery;
  query.select = () => query;
  return query;
}

interface InstituteModelLike {
  countDocuments(where?: Record<string, unknown>): Promise<number>;
  create(data: Record<string, unknown>): Promise<SqlInstituteTestDocument>;
  deleteMany(where?: Record<string, unknown>): Promise<number>;
  findById(id: string | number): SqlInstituteTestQuery;
  findByIdAndUpdate(
    id: string | number,
    update: Record<string, unknown>,
  ): Promise<SqlInstituteTestDocument | null>;
  findOne(where: Record<string, unknown>): SqlInstituteTestQuery;
  updateOne(
    filter: Record<string, unknown>,
    update: Record<string, unknown>,
  ): Promise<SqlInstituteTestDocument | null>;
}

function parseId(value: unknown): number | null {
  const id = typeof value === 'number' ? value : Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function requiredString(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function emailFilter(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function optionalDate(value: unknown): Date | undefined {
  return value instanceof Date ? value : undefined;
}

function adminId(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  return parseId(value) ?? undefined;
}

function companyNameKey(value: unknown): string {
  return requiredString(value, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function buildCreateData(data: Record<string, unknown>): Prisma.InstituteApplicationCreateInput {
  return {
    companyName: requiredString(data.companyName, 'Fixture Institute'),
    companyNameKey: companyNameKey(data.companyName),
    contactPersonName: requiredString(data.contactPersonName, 'Fixture Contact'),
    email: requiredString(data.email, 'fixture@example.com').trim().toLowerCase(),
    phone: requiredString(data.phone, '+92 21 00000000'),
    industry: requiredString(data.industry, 'Manufacturing'),
    requirements: requiredString(
      data.requirements,
      'We need leadership training for our team.',
    ),
    message: optionalString(data.message),
    consentAccepted: data.consentAccepted === true,
    status: (data.status as SqlApplicationStatus | undefined) ?? 'pending',
    adminNotes: optionalString(data.adminNotes),
    reviewNote: optionalString(data.reviewNote),
    passwordHash:
      data.passwordHash === null ? null : optionalString(data.passwordHash),
    isActive: data.isActive !== false,
    mustChangePassword: data.mustChangePassword === true,
    tokenVersion: typeof data.tokenVersion === 'number' ? data.tokenVersion : 0,
    failedLoginAttempts:
      typeof data.failedLoginAttempts === 'number'
        ? data.failedLoginAttempts
        : 0,
    lockUntil: optionalDate(data.lockUntil),
    lastLoginAt: optionalDate(data.lastLoginAt),
    approvedAt: optionalDate(data.approvedAt),
    statusUpdatedAt: optionalDate(data.statusUpdatedAt),
    ...(adminId(data.approvedBy ?? data.approvedById)
      ? { approvedBy: { connect: { id: adminId(data.approvedBy ?? data.approvedById)! } } }
      : {}),
    ...(adminId(data.statusUpdatedBy ?? data.statusUpdatedById)
      ? {
          statusUpdatedBy: {
            connect: { id: adminId(data.statusUpdatedBy ?? data.statusUpdatedById)! },
          },
        }
      : {}),
    ...(optionalDate(data.createdAt) ? { createdAt: optionalDate(data.createdAt)! } : {}),
    ...(optionalDate(data.updatedAt) ? { updatedAt: optionalDate(data.updatedAt)! } : {}),
  };
}

function buildUpdateData(update: Record<string, unknown>): Prisma.InstituteApplicationUpdateInput {
  const set = (
    update.$set && typeof update.$set === 'object'
      ? update.$set
      : update
  ) as Record<string, unknown>;
  const data: Prisma.InstituteApplicationUpdateInput = {};

  for (const field of [
    'companyName',
    'contactPersonName',
    'email',
    'phone',
    'industry',
    'requirements',
    'message',
    'adminNotes',
    'reviewNote',
    'status',
  ] as const) {
    if (set[field] !== undefined) {
      Object.assign(data, { [field]: set[field] });
    }
  }

  if (set.companyName !== undefined) {
    data.companyNameKey = companyNameKey(set.companyName);
  }

  for (const field of ['isActive', 'mustChangePassword'] as const) {
    if (typeof set[field] === 'boolean') {
      Object.assign(data, { [field]: set[field] });
    }
  }

  for (const field of ['tokenVersion', 'failedLoginAttempts'] as const) {
    if (typeof set[field] === 'number') {
      Object.assign(data, { [field]: set[field] });
    }
  }

  for (const field of ['lockUntil', 'lastLoginAt', 'approvedAt', 'statusUpdatedAt'] as const) {
    if (set[field] !== undefined) {
      Object.assign(data, { [field]: optionalDate(set[field]) ?? null });
    }
  }

  if (set.passwordHash !== undefined) {
    data.passwordHash = typeof set.passwordHash === 'string' ? set.passwordHash : null;
  }

  const approvedById = adminId(set.approvedBy ?? set.approvedById);
  if (approvedById) {
    data.approvedBy = { connect: { id: approvedById } };
  }

  const statusUpdatedById = adminId(set.statusUpdatedBy ?? set.statusUpdatedById);
  if (statusUpdatedById) {
    data.statusUpdatedBy = { connect: { id: statusUpdatedById } };
  }

  return data;
}

export class SqlInstituteTestModel implements InstituteModelLike {
  constructor(private readonly prisma: PrismaService) {}

  async deleteMany(_where: Record<string, unknown> = {}): Promise<number> {
    return (await this.prisma.instituteApplication.deleteMany()).count;
  }

  async countDocuments(where: Record<string, unknown> = {}): Promise<number> {
    return this.prisma.instituteApplication.count({
      where: {
        ...(emailFilter(where.email) ? { email: emailFilter(where.email) } : {}),
        ...(where.status ? { status: where.status as SqlApplicationStatus } : {}),
      },
    });
  }

  async create(data: Record<string, unknown>): Promise<SqlInstituteTestDocument> {
    const record = await this.prisma.instituteApplication.create({
      data: buildCreateData(data),
    });
    return this.toDocument(record);
  }

  findOne(where: Record<string, unknown>): SqlInstituteTestQuery {
    const id = parseId(where._id ?? where.id);
    return asQuery(
      this.prisma.instituteApplication
        .findFirst({
          where: {
            ...(id ? { id } : {}),
            ...(emailFilter(where.email) ? { email: emailFilter(where.email) } : {}),
          },
        })
        .then((record) => (record ? this.toDocument(record) : null)),
    );
  }

  findById(id: string | number): SqlInstituteTestQuery {
    const applicationId = parseId(id);
    if (!applicationId) {
      return asQuery(Promise.resolve(null));
    }

    return asQuery(
      this.prisma.instituteApplication
        .findUnique({ where: { id: applicationId } })
        .then((record) => (record ? this.toDocument(record) : null)),
    );
  }

  async findByIdAndUpdate(
    id: string | number,
    update: Record<string, unknown>,
  ): Promise<SqlInstituteTestDocument | null> {
    const applicationId = parseId(id);
    if (!applicationId) return null;
    const record = await this.prisma.instituteApplication.update({
      where: { id: applicationId },
      data: buildUpdateData(update),
    });
    return this.toDocument(record);
  }

  async updateOne(
    filter: Record<string, unknown>,
    update: Record<string, unknown>,
  ): Promise<SqlInstituteTestDocument | null> {
    const id = parseId(filter._id ?? filter.id);
    if (!id) return null;
    return this.findByIdAndUpdate(id, update);
  }

  async persist(
    document: SqlInstituteTestDocument,
  ): Promise<SqlInstituteTestDocument> {
    const data: Prisma.InstituteApplicationUpdateInput = {};
    for (const field of [
      'companyName',
      'contactPersonName',
      'email',
      'phone',
      'industry',
      'requirements',
      'message',
      'adminNotes',
      'reviewNote',
      'status',
      'passwordHash',
      'isActive',
      'mustChangePassword',
      'tokenVersion',
      'failedLoginAttempts',
      'lockUntil',
      'lastLoginAt',
      'approvedAt',
      'statusUpdatedAt',
    ] as const) {
      Object.assign(data, { [field]: document[field] ?? null });
    }
    const record = await this.prisma.instituteApplication.update({
      where: { id: document.id },
      data,
    });
    return this.toDocument(record);
  }

  private toDocument(
    record: SqlInstituteApplication,
  ): SqlInstituteTestDocument {
    const document: SqlInstituteTestDocument = {
      id: record.id,
      _id: String(record.id),
      companyName: record.companyName,
      contactPersonName: record.contactPersonName,
      email: record.email,
      phone: record.phone,
      industry: record.industry,
      requirements: record.requirements,
      consentAccepted: record.consentAccepted,
      status: record.status,
      isActive: record.isActive,
      mustChangePassword: record.mustChangePassword,
      tokenVersion: record.tokenVersion,
      failedLoginAttempts: record.failedLoginAttempts,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      select: () => document,
      save: () => this.persist(document),
      toObject: () => document,
    };

    for (const field of [
      'message',
      'adminNotes',
      'reviewNote',
      'passwordHash',
      'lockUntil',
      'lastLoginAt',
      'approvedAt',
      'statusUpdatedAt',
    ] as const) {
      if (record[field] !== null && record[field] !== undefined) {
        Object.assign(document, { [field]: record[field] });
      }
    }

    // Fixture assertions read the admin relation as a string id, matching the
    // HTTP contract.
    document.approvedById = record.approvedById;
    document.statusUpdatedById = record.statusUpdatedById;
    if (record.approvedById !== null) {
      document.approvedBy = String(record.approvedById);
    }
    if (record.statusUpdatedById !== null) {
      document.statusUpdatedBy = String(record.statusUpdatedById);
    }

    return document;
  }
}
