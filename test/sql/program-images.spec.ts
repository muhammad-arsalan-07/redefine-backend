import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PROGRAM_IMAGE_MAX_STORED_BYTES } from '../../src/programs/programs.constants.js';
import { SqlProgramImageStorage } from '../../src/programs/image-storage/sql-program-image-storage.js';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import type { PrismaService } from '../../src/prisma/prisma.service.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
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

async function seedProgram(prisma: PrismaClient): Promise<number> {
  const suffix = randomBytes(4).toString('hex');
  const category = await prisma.category.create({
    data: {
      name: `Image Category ${suffix}`,
      nameKey: `image category ${suffix}`,
      slug: `image-category-${suffix}`,
    },
  });
  const location = await prisma.location.create({
    data: {
      name: `Image Location ${suffix}`,
      nameKey: `image location ${suffix}`,
      slug: `image-location-${suffix}`,
    },
  });
  const program = await prisma.program.create({
    data: {
      title: 'Image Storage Program',
      slug: `image-storage-${suffix}`,
      categoryId: category.id,
      description: 'A program used to verify SQL-backed image storage.',
      shortDescription: 'SQL image storage fixture',
      startDate: new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`),
      startTime: '09:30',
      locationId: location.id,
      totalSeats: 40,
      totalDays: 2,
      price: 45000,
      source: 'admin',
      status: 'approved',
      isPublished: true,
    },
  });
  return program.id;
}

function image(sha256: string, size = 2048) {
  return {
    contentType: 'image/webp' as const,
    data: Buffer.alloc(size, sha256.charCodeAt(0)),
    width: 1200,
    height: 750,
    bytes: size,
    sha256,
  };
}

describe.each(sqlAdminTargets())('SQL program images on $label', (target) => {
  let database: SqlTestDatabase;
  let prisma: PrismaClient;
  let storage: SqlProgramImageStorage;

  beforeAll(async () => {
    database = await createSqlTestDatabase(target.url, target.label);
    prisma = createClient(database.url);
    storage = new SqlProgramImageStorage(prisma as unknown as PrismaService);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await database?.cleanup();
  });

  beforeEach(async () => {
    await prisma.programImage.deleteMany();
    await prisma.program.deleteMany();
    await prisma.category.deleteMany();
    await prisma.location.deleteMany();
    vi.restoreAllMocks();
  });

  it('upserts bytes in one transaction and returns them byte-for-byte', async () => {
    const programId = await seedProgram(prisma);
    const first = image('a'.repeat(64));
    const second = image('b'.repeat(64), PROGRAM_IMAGE_MAX_STORED_BYTES);

    const transactionSpy = vi.spyOn(prisma, '$transaction');
    expect(await storage.save(String(programId), first)).toEqual({
      programId: String(programId),
      sha256: first.sha256,
    });
    expect(transactionSpy).toHaveBeenCalledTimes(1);
    transactionSpy.mockRestore();

    let row = await prisma.programImage.findUniqueOrThrow({
      where: { programId },
    });
    expect(Buffer.from(row.data)).toEqual(first.data);
    expect(row.bytes).toBe(first.bytes);

    await storage.save(String(programId), second);
    expect(await prisma.programImage.count()).toBe(1);
    row = await prisma.programImage.findUniqueOrThrow({
      where: { programId },
    });
    expect(Buffer.from(row.data)).toEqual(second.data);
    const loaded = await storage.get(String(programId));
    expect(loaded).toBeTruthy();
    expect(loaded!.data).toEqual(second.data);
  });

  it('reads metadata and version hashes without selecting the binary column', async () => {
    const programId = await seedProgram(prisma);
    const stored = image('c'.repeat(64));
    await storage.save(String(programId), stored);

    const findManySpy = vi.spyOn(prisma.programImage, 'findMany');
    const findUniqueSpy = vi.spyOn(prisma.programImage, 'findUnique');

    expect(await storage.versionHashes([String(programId)])).toEqual(
      new Map([[String(programId), 'cccccccc']]),
    );
    expect(await storage.getMetas([String(programId)])).toEqual(
      new Map([
        [
          String(programId),
          { programId: String(programId), sha256: stored.sha256 },
        ],
      ]),
    );
    expect(await storage.getMeta(String(programId))).toEqual({
      programId: String(programId),
      sha256: stored.sha256,
    });

    for (const call of findManySpy.mock.calls) {
      expect(call[0]).toMatchObject({ select: { programId: true, sha256: true } });
      expect(call[0]?.select).not.toHaveProperty('data');
    }
    for (const call of findUniqueSpy.mock.calls) {
      expect(call[0]).toMatchObject({ select: { programId: true, sha256: true } });
      expect(call[0]?.select).not.toHaveProperty('data');
    }

    findUniqueSpy.mockClear();
    expect(await storage.get(String(programId))).toMatchObject({
      contentType: 'image/webp',
      sha256: stored.sha256,
    });
    expect(findUniqueSpy.mock.calls[0]?.[0]?.select).toHaveProperty('data', true);
  });

  it('rolls back failed writes and removes images idempotently', async () => {
    const programId = await seedProgram(prisma);
    const stored = image('d'.repeat(64));
    await storage.save(String(programId), stored);

    await expect(
      storage.save('999999999', image('e'.repeat(64))),
    ).rejects.toThrow();
    const unchanged = await prisma.programImage.findUniqueOrThrow({
      where: { programId },
    });
    expect(unchanged.sha256).toBe(stored.sha256);

    await storage.remove(String(programId));
    await storage.remove(String(programId));
    expect(await prisma.programImage.count()).toBe(0);
  });

  it('deletes images through the program FK cascade', async () => {
    const programId = await seedProgram(prisma);
    await storage.save(String(programId), image('f'.repeat(64)));
    expect(await prisma.programImage.count()).toBe(1);

    await prisma.program.delete({ where: { id: programId } });
    expect(await prisma.programImage.count()).toBe(0);

    // The service-level removal remains harmless after the cascade.
    await expect(storage.remove(String(programId))).resolves.toBeUndefined();
  });
});
