import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import type {
  ProgramImageMeta,
  ProgramImageStorage,
  StoredProgramImage,
} from './program-image-storage.js';

/** Copy into the ArrayBuffer-backed byte view required by generated Prisma types. */
function prismaBytes(data: Buffer): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(data.byteLength);
  bytes.set(data);
  return bytes;
}

/** SQL-backed program image storage. Image bytes stay in `program_images`. */
@Injectable()
export class SqlProgramImageStorage implements ProgramImageStorage {
  constructor(private readonly prisma: PrismaService) {}

  async save(
    programId: string,
    image: Omit<StoredProgramImage, 'contentType'> & { contentType: 'image/webp' },
  ): Promise<ProgramImageMeta> {
    const id = this.requiredId(programId);
    const values = {
      contentType: image.contentType,
      data: prismaBytes(image.data),
      width: image.width,
      height: image.height,
      bytes: image.bytes,
      sha256: image.sha256,
    };

    // One upsert, inside one transaction, keeps replacement atomic.
    await this.prisma.$transaction((tx) =>
      tx.programImage.upsert({
        where: { programId: id },
        create: { programId: id, ...values },
        update: values,
      }),
    );

    return { programId, sha256: image.sha256 };
  }

  async get(programId: string): Promise<StoredProgramImage | null> {
    const id = this.optionalId(programId);
    if (id === null) return null;

    // The binary column is selected only for explicit image reads.
    const row = await this.prisma.programImage.findUnique({
      where: { programId: id },
      select: {
        contentType: true,
        data: true,
        width: true,
        height: true,
        bytes: true,
        sha256: true,
      },
    });
    if (!row) return null;

    return {
      contentType: row.contentType as 'image/webp',
      data: Buffer.from(row.data),
      width: row.width,
      height: row.height,
      bytes: row.bytes,
      sha256: row.sha256,
    };
  }

  async getMeta(programId: string): Promise<ProgramImageMeta | null> {
    const id = this.optionalId(programId);
    if (id === null) return null;
    const row = await this.prisma.programImage.findUnique({
      where: { programId: id },
      select: { programId: true, sha256: true },
    });
    return row ? { programId: String(row.programId), sha256: row.sha256 } : null;
  }

  async getMetas(programIds: string[]): Promise<Map<string, ProgramImageMeta>> {
    const rows = await this.findMetaRows(programIds);
    return new Map(
      rows.map((row) => [
        String(row.programId),
        { programId: String(row.programId), sha256: row.sha256 },
      ]),
    );
  }

  /** Returns the eight-character sha256 prefix without reading `data`. */
  async versionHashes(programIds: string[]): Promise<Map<string, string>> {
    const rows = await this.findMetaRows(programIds);
    return new Map(
      rows.map((row) => [String(row.programId), row.sha256.slice(0, 8)]),
    );
  }

  async remove(programId: string): Promise<void> {
    const id = this.optionalId(programId);
    if (id === null) return;
    await this.prisma.programImage.deleteMany({ where: { programId: id } });
  }

  private async findMetaRows(programIds: string[]) {
    const ids = this.sqlIds(programIds);
    if (ids.length === 0) return [];
    return this.prisma.programImage.findMany({
      where: { programId: { in: ids } },
      select: { programId: true, sha256: true },
    });
  }

  private sqlIds(programIds: string[]): number[] {
    return [...new Set(programIds)]
      .map((id) => this.optionalId(id))
      .filter((id): id is number => id !== null);
  }

  private optionalId(value: string): number | null {
    if (!/^\d+$/.test(value)) return null;
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  }

  private requiredId(value: string): number {
    const id = this.optionalId(value);
    if (id === null) throw new NotFoundException('Program not found');
    return id;
  }
}
