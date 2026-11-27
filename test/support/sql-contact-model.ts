import {
  Prisma,
  type ContactMessage as SqlContactMessage,
  type ContactMessageStatus as SqlContactMessageStatus,
} from '../../src/generated/prisma/client.js';
import type { PrismaService } from '../../src/prisma/prisma.service.js';

/**
 * E2E fixture adapter that seeds the SQL `contact_messages` table using the
 * shared fixture setup shape.
 */
export const SQL_CONTACT_MODEL = Symbol('SQL_CONTACT_MODEL');

export interface SqlContactTestDocument {
  id: number;
  _id: string;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  consentAccepted: boolean;
  status: SqlContactMessageStatus;
  handledAt?: Date;
  handledBy?: { id: string; name: string };
  createdAt: Date;
  updatedAt: Date;
}

type ContactWithAdmin = SqlContactMessage & {
  handledBy: { id: number; name: string } | null;
};

function parseId(id: string | number): number {
  const value = typeof id === 'number' ? id : Number(id);
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`Invalid SQL contact message id: ${String(id)}`);
  }
  return value;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

/**
 * Legacy fixtures used both `handledById` and a `handledBy` alias holding the
 * admin id. A few also pass the resolved `{ id, name }` shape.
 */
function resolveAdminId(value: unknown): number | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }

  if (typeof value === 'object' && 'id' in value) {
    return parseId((value as { id: string | number }).id);
  }

  return parseId(value as string | number);
}

export class SqlContactTestModel {
  constructor(private readonly prisma: PrismaService) {}

  async deleteMany(_where?: unknown): Promise<number> {
    return (await this.prisma.contactMessage.deleteMany()).count;
  }

  async countDocuments(): Promise<number> {
    return this.prisma.contactMessage.count();
  }

  async findOne(where: { email?: string }): Promise<SqlContactTestDocument | null> {
    const record = await this.prisma.contactMessage.findFirst({
      where: where.email ? { email: where.email } : {},
      include: { handledBy: true },
    });
    return record ? toDocument(record) : null;
  }

  async findById(id: string | number): Promise<SqlContactTestDocument | null> {
    const record = await this.prisma.contactMessage.findUnique({
      where: { id: parseId(id) },
      include: { handledBy: true },
    });
    return record ? toDocument(record) : null;
  }

  async create(data: Record<string, unknown> = {}): Promise<SqlContactTestDocument> {
    const handledById = resolveAdminId(data.handledById ?? data.handledBy);
    const createData: Prisma.ContactMessageCreateInput = {
      name: String(data.name),
      email: String(data.email),
      phone: optionalString(data.phone),
      subject: String(data.subject),
      message: String(data.message),
      consentAccepted: data.consentAccepted === true,
      status: (data.status as SqlContactMessageStatus | undefined) ?? 'new',
      ...(data.handledAt instanceof Date ? { handledAt: data.handledAt } : {}),
      ...(handledById !== undefined
        ? { handledBy: { connect: { id: handledById } } }
        : {}),
      ...(data.createdAt instanceof Date ? { createdAt: data.createdAt } : {}),
      ...(data.updatedAt instanceof Date ? { updatedAt: data.updatedAt } : {}),
    };

    const created = await this.prisma.contactMessage.create({
      data: createData,
      include: { handledBy: true },
    });

    return toDocument(created);
  }
}

function toDocument(record: ContactWithAdmin): SqlContactTestDocument {
  const document: SqlContactTestDocument = {
    id: record.id,
    _id: String(record.id),
    name: record.name,
    email: record.email,
    subject: record.subject,
    message: record.message,
    consentAccepted: record.consentAccepted,
    status: record.status,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };

  if (record.phone !== null) {
    document.phone = record.phone;
  }
  if (record.handledAt !== null) {
    document.handledAt = record.handledAt;
  }
  if (record.handledBy) {
    document.handledBy = {
      id: String(record.handledBy.id),
      name: record.handledBy.name,
    };
  }

  return document;
}
