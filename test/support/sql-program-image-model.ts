import type { ProgramImage } from '../../src/generated/prisma/client.js';
import type { PrismaService } from '../../src/prisma/prisma.service.js';

/**
 * E2E fixture adapter that writes image bytes to the SQL `program_images`
 * table using the shared fixture document shape.
 */
export interface SqlProgramImageDocument {
  program: string;
  contentType: 'image/webp';
  data: Buffer;
  width: number;
  height: number;
  bytes: number;
  sha256: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface SqlProgramImageCreateData {
  program: string;
  contentType?: 'image/webp';
  data: Buffer;
  width: number;
  height: number;
  bytes: number;
  sha256: string;
  createdAt?: Date;
  updatedAt?: Date;
}

interface ImageQuery {
  program?: string;
}

function prismaBytes(data: Buffer): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(data.byteLength);
  bytes.set(data);
  return bytes;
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

function toDocument(row: ProgramImage): SqlProgramImageDocument {
  return {
    program: String(row.programId),
    contentType: row.contentType as 'image/webp',
    data: Buffer.from(row.data),
    width: row.width,
    height: row.height,
    bytes: row.bytes,
    sha256: row.sha256,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class SqlProgramImageTestModel {
  constructor(private readonly prisma: PrismaService) {}

  get collection() {
    return {
      insertOne: async (
        data: SqlProgramImageCreateData,
      ): Promise<{ insertedId: string }> => {
        const row = await this.create(data);
        return { insertedId: row.program };
      },
    };
  }

  async deleteMany(where: ImageQuery = {}): Promise<number> {
    if (where.program === undefined) {
      return (await this.prisma.programImage.deleteMany()).count;
    }
    const id = toId(where.program);
    if (id === undefined) return 0;
    return (
      await this.prisma.programImage.deleteMany({
        where: { programId: id },
      })
    ).count;
  }

  async countDocuments(where: ImageQuery = {}): Promise<number> {
    if (where.program === undefined) {
      return this.prisma.programImage.count();
    }
    const id = toId(where.program);
    if (id === undefined) return 0;
    return this.prisma.programImage.count({ where: { programId: id } });
  }

  async create(data: SqlProgramImageCreateData): Promise<SqlProgramImageDocument> {
    return toDocument(
      await this.prisma.programImage.create({
        data: {
          programId: requiredId(data.program, 'program'),
          contentType: data.contentType ?? 'image/webp',
          data: prismaBytes(data.data),
          width: data.width,
          height: data.height,
          bytes: data.bytes,
          sha256: data.sha256,
          ...(data.createdAt === undefined ? {} : { createdAt: data.createdAt }),
          ...(data.updatedAt === undefined ? {} : { updatedAt: data.updatedAt }),
        },
      }),
    );
  }

  async findOne(where: ImageQuery = {}): Promise<SqlProgramImageDocument | null> {
    const id = toId(where.program);
    if (id === undefined) return null;
    const row = await this.prisma.programImage.findUnique({
      where: { programId: id },
    });
    return row ? toDocument(row) : null;
  }
}
