import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { PROGRAM_IMAGE_MAX_STORED_BYTES } from '../../src/programs/programs.constants.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createSqlTestDatabase,
  sqlAdminTargets,
  type SqlTestDatabase,
} from '../support/sql-test-db.js';

interface ProgramReferences {
  categoryId: number;
  locationId: number;
}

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

async function createReferences(prisma: PrismaClient, tag: string) {
  const [category, location] = await Promise.all([
    prisma.category.create({
      data: { name: `Category ${tag}`, nameKey: `category-${tag}`, slug: `category-${tag}` },
    }),
    prisma.location.create({
      data: { name: `Location ${tag}`, nameKey: `location-${tag}`, slug: `location-${tag}` },
    }),
  ]);
  return { categoryId: category.id, locationId: location.id };
}

async function createProgram(
  prisma: PrismaClient,
  references: ProgramReferences,
  slug: string,
  price = '12345.67',
) {
  return prisma.program.create({
    data: {
      title: `Program ${slug}`,
      slug,
      categoryId: references.categoryId,
      locationId: references.locationId,
      description: 'A long enough description for the SQL schema test.',
      shortDescription: 'Short description',
      startDate: new Date('2026-03-01T00:00:00.000Z'),
      startTime: '09:00',
      totalSeats: 30,
      totalDays: 3,
      price,
      source: 'admin',
    },
  });
}

describe.each(sqlAdminTargets())('SQL schema on $label', (target) => {
  let database: SqlTestDatabase;
  let prisma: PrismaClient;

  beforeAll(async () => {
    database = await createSqlTestDatabase(target.url, target.label);
    prisma = createClient(database.url);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await database?.cleanup();
  });

  it('creates nine InnoDB tables with utf8mb4_unicode_ci and no 0900 collation', async () => {
    const tables = await prisma.$queryRaw<
      Array<{ table_name: string; engine: string; table_collation: string }>
    >`SELECT TABLE_NAME AS table_name, ENGINE AS engine, TABLE_COLLATION AS table_collation
      FROM INFORMATION_SCHEMA.TABLES
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'
        AND TABLE_NAME <> '_prisma_migrations'`;

    expect(tables).toHaveLength(9);
    for (const table of tables) {
      expect(table.engine.toUpperCase()).toBe('INNODB');
      expect(table.table_collation).toBe('utf8mb4_unicode_ci');
    }
    expect(JSON.stringify(tables)).not.toContain('utf8mb4_0900_');
  });

  it('stores lowercase ENUM values and rejects unknown enum values', async () => {
    const columns = await prisma.$queryRaw<
      Array<{ column_type: string }>
    >`SELECT COLUMN_TYPE AS column_type FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'contact_messages'
        AND COLUMN_NAME = 'status'`;
    expect(columns[0]?.column_type.toLowerCase()).toContain("'new'");
    expect(columns[0]?.column_type.toLowerCase()).toContain("'handled'");

    await expect(
      prisma.$executeRaw`INSERT INTO contact_messages
        (name, email, subject, message, consent_accepted, status, created_at, updated_at)
        VALUES ('A', 'a@example.com', 'S', 'long message', true, ${'bogus'}, NOW(3), NOW(3))`,
    ).rejects.toThrow();
  });

  it('defines the exact lowercase ENUM value set on every SQL ENUM column', async () => {
    const expected = [
      { table: 'contact_messages', column: 'status', values: ['new', 'handled'] },
      {
        table: 'trainer_applications',
        column: 'registration_type',
        values: ['individual', 'institute'],
      },
      {
        table: 'trainer_applications',
        column: 'status',
        values: ['pending', 'contacted', 'approved', 'rejected'],
      },
      {
        table: 'institute_applications',
        column: 'status',
        values: ['pending', 'contacted', 'approved', 'rejected'],
      },
      {
        table: 'programs',
        column: 'status',
        values: ['pending', 'approved', 'rejected'],
      },
      { table: 'programs', column: 'source', values: ['admin', 'institute'] },
    ];

    for (const { table, column, values } of expected) {
      const rows = await prisma.$queryRaw<Array<{ column_type: string }>>`
        SELECT COLUMN_TYPE AS column_type FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ${table}
          AND COLUMN_NAME = ${column}
      `;
      const actual = rows[0]?.column_type.match(/'([^']*)'/g)?.map((value) =>
        value.slice(1, -1),
      );
      expect(actual).toEqual(values);
    }
  });

  it('applies defaults for status, active flags and token versions', async () => {
    const admin = await prisma.admin.create({
      data: { email: 'admin-default@example.com', name: 'Admin', passwordHash: 'hash' },
    });
    expect(admin).toMatchObject({
      isActive: true,
      tokenVersion: 0,
      failedLoginAttempts: 0,
    });

    const references = await createReferences(prisma, 'defaults');
    const program = await createProgram(prisma, references, 'defaults-program');
    expect(program).toMatchObject({ status: 'pending', isPublished: false, currency: 'PKR' });
  });

  it('enforces unique email, name keys, slugs and composite institute keys', async () => {
    await prisma.admin.create({
      data: { email: 'unique@example.com', name: 'Admin', passwordHash: 'hash' },
    });
    await expect(
      prisma.admin.create({
        data: { email: 'unique@example.com', name: 'Other', passwordHash: 'hash' },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });

    await createReferences(prisma, 'unique');
    await expect(
      prisma.category.create({
        data: { name: 'Other', nameKey: 'category-unique', slug: 'other' },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });

    await prisma.instituteApplication.create({
      data: {
        companyName: 'Acme',
        companyNameKey: 'acme',
        contactPersonName: 'Person',
        email: 'institute-unique@example.com',
        phone: '+1234567890',
        industry: 'Training',
        requirements: 'A sufficiently long requirements text.',
        consentAccepted: true,
      },
    });
    await expect(
      prisma.instituteApplication.create({
        data: {
          companyName: 'Acme Two',
          companyNameKey: 'acme two',
          contactPersonName: 'Person',
          email: 'institute-unique@example.com',
          phone: '+1234567890',
          industry: 'Training',
          requirements: 'A sufficiently long requirements text.',
          consentAccepted: true,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('indexes trainer registration type and cascades skills from the parent', async () => {
    const enumColumns = await prisma.$queryRaw<
      Array<{ column_type: string }>
    >`SELECT COLUMN_TYPE AS column_type FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trainer_applications'
        AND COLUMN_NAME = 'registration_type'`;
    expect(enumColumns[0]?.column_type.toLowerCase()).toContain("'individual'");
    expect(enumColumns[0]?.column_type.toLowerCase()).toContain("'institute'");

    const uniqueColumns = await prisma.$queryRaw<
      Array<{ column_name: string; non_unique: number | bigint }>
    >`SELECT COLUMN_NAME AS column_name, NON_UNIQUE AS non_unique
      FROM INFORMATION_SCHEMA.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trainer_applications'
        AND INDEX_NAME = 'trainer_applications_email_registration_type_key'
      ORDER BY SEQ_IN_INDEX`;
    expect(uniqueColumns.map((column) => column.column_name)).toEqual([
      'email',
      'registration_type',
    ]);
    expect(uniqueColumns.every((column) => Number(column.non_unique) === 0)).toBe(
      true,
    );

    const skillColumns = await prisma.$queryRaw<
      Array<{ column_name: string }>
    >`SELECT COLUMN_NAME AS column_name FROM INFORMATION_SCHEMA.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trainer_application_skills'
        AND INDEX_NAME = 'trainer_application_skills_application_position_idx'
      ORDER BY SEQ_IN_INDEX`;
    expect(skillColumns.map((column) => column.column_name)).toEqual([
      'application_id',
      'position',
    ]);

    const application = await prisma.trainerApplication.create({
      data: {
        email: 'cascade-trainer@example.com',
        phone: '+92 300 0000000',
        city: 'Karachi',
        introduction: 'A sufficiently long trainer introduction for SQL tests.',
        consentAccepted: true,
      },
    });
    await prisma.trainerApplicationSkill.create({
      data: { applicationId: application.id, skill: 'Leadership', position: 0 },
    });

    await prisma.trainerApplication.delete({ where: { id: application.id } });
    expect(
      await prisma.trainerApplicationSkill.count({
        where: { applicationId: application.id },
      }),
    ).toBe(0);
  });

  it('uses SET NULL for audit-actor foreign keys', async () => {
    const admin = await prisma.admin.create({
      data: { email: 'auditor@example.com', name: 'Auditor', passwordHash: 'hash' },
    });
    const contact = await prisma.contactMessage.create({
      data: {
        name: 'Contact',
        email: 'contact-audit@example.com',
        subject: 'Question',
        message: 'A long enough message body.',
        consentAccepted: true,
        handledById: admin.id,
      },
    });

    await prisma.admin.delete({ where: { id: admin.id } });
    const after = await prisma.contactMessage.findUniqueOrThrow({
      where: { id: contact.id },
    });
    expect(after.handledById).toBeNull();
  });

  it('uses RESTRICT for category and location references', async () => {
    const references = await createReferences(prisma, 'restrict');
    await createProgram(prisma, references, 'restrict-program');

    await expect(
      prisma.category.delete({ where: { id: references.categoryId } }),
    ).rejects.toMatchObject({ code: 'P2003' });
    await expect(
      prisma.location.delete({ where: { id: references.locationId } }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('uses CASCADE from program images to programs', async () => {
    const references = await createReferences(prisma, 'cascade');
    const program = await createProgram(prisma, references, 'cascade-program');
    await prisma.programImage.create({
      data: {
        programId: program.id,
        data: Buffer.from([1, 2, 3]),
        width: 1200,
        height: 750,
        bytes: 3,
        sha256: 'a'.repeat(64),
      },
    });

    await prisma.program.delete({ where: { id: program.id } });
    expect(await prisma.programImage.count({ where: { programId: program.id } })).toBe(0);
  });

  it('stores Unicode text exactly', async () => {
    const name = 'Café 東京 🎯';
    const category = await prisma.category.create({
      data: { name, nameKey: 'unicode-name', slug: 'unicode-slug' },
    });
    expect(category.name).toBe(name);
  });

  it('stores a 400 KB payload in MEDIUMBLOB', async () => {
    const references = await createReferences(prisma, 'blob');
    const program = await createProgram(prisma, references, 'blob-program');
    const payload = Buffer.alloc(400 * 1024, 7);
    const image = await prisma.programImage.create({
      data: {
        programId: program.id,
        data: payload,
        width: 1200,
        height: 750,
        bytes: payload.byteLength,
        sha256: 'b'.repeat(64),
      },
    });

    expect(image.data.byteLength).toBe(400 * 1024);
    const columns = await prisma.$queryRaw<
      Array<{ data_type: string }>
    >`SELECT DATA_TYPE AS data_type FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'program_images'
        AND COLUMN_NAME = 'data'`;
    expect(columns[0]?.data_type.toUpperCase()).toBe('MEDIUMBLOB');
  });

  it('allows a packet at least as large as the stored image ceiling', async () => {
    const rows = await prisma.$queryRaw<
      Array<{ max_allowed_packet: number | bigint }>
    >`SELECT @@max_allowed_packet AS max_allowed_packet`;

    expect(Number(rows[0]?.max_allowed_packet)).toBeGreaterThanOrEqual(
      PROGRAM_IMAGE_MAX_STORED_BYTES,
    );
  });

  it('preserves DECIMAL(12,2) values exactly', async () => {
    const references = await createReferences(prisma, 'decimal');
    const program = await createProgram(prisma, references, 'decimal-program', '12345.67');
    expect(program.price.toString()).toBe('12345.67');
  });

  it('keeps DATE values stable under UTC and Asia/Karachi', async () => {
    const references = await createReferences(prisma, 'date');
    const program = await createProgram(prisma, references, 'date-program');
    expect(program.startDate.toISOString()).toBe('2026-03-01T00:00:00.000Z');

    const probe = path.resolve(process.cwd(), 'test/support/sql-date-probe.mjs');
    const results = ['UTC', 'Asia/Karachi'].map((timezone) => {
      const output = execFileSync(process.execPath, [probe, database.url], {
        encoding: 'utf8',
        env: { ...process.env, TZ: timezone },
      });
      return JSON.parse(output) as { timezone: string; value: string };
    });

    expect(results.map((result) => result.value)).toEqual([
      '2026-03-01',
      '2026-03-01',
    ]);
  });

  it('writes millisecond timestamps and advances updatedAt on change', async () => {
    const category = await prisma.category.create({
      data: { name: 'Timed', nameKey: 'timed', slug: 'timed' },
    });
    expect(category.createdAt).toBeInstanceOf(Date);
    expect(category.updatedAt.getTime()).toBeGreaterThanOrEqual(
      category.createdAt.getTime(),
    );

    await new Promise((resolve) => setTimeout(resolve, 10));
    const updated = await prisma.category.update({
      where: { id: category.id },
      data: { name: 'Timed renamed' },
    });
    expect(updated.updatedAt.getTime()).toBeGreaterThan(category.updatedAt.getTime());
  });

  it('rolls back failed interactive transactions', async () => {
    const before = await prisma.category.count();
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.category.create({
          data: { name: 'Rolled back', nameKey: 'rollback', slug: 'rollback' },
        });
        throw new Error('force rollback');
      }),
    ).rejects.toThrow('force rollback');
    expect(await prisma.category.count()).toBe(before);
  });

  it('times out a queued query when a one-connection pool is exhausted', async () => {
    const parsed = new URL(database.url);
    const limited = new PrismaClient({
      adapter: new PrismaMariaDb({
        host: parsed.hostname,
        port: Number.parseInt(parsed.port || '3306', 10),
        user: decodeURIComponent(parsed.username),
        password: decodeURIComponent(parsed.password),
        database: decodeURIComponent(parsed.pathname.slice(1)),
        connectionLimit: 1,
        acquireTimeout: 250,
        allowPublicKeyRetrieval: true,
        timezone: 'Z',
      }),
    });

    try {
      const held = limited.$transaction(async () => {
        await new Promise((resolve) => setTimeout(resolve, 800));
      });
      await new Promise((resolve) => setTimeout(resolve, 50));

      await expect(limited.$queryRaw`SELECT 1`).rejects.toThrow();
      await held;

      const rows = await limited.$queryRaw<Array<{ ok: number }>>`
        SELECT 1 AS ok
      `;
      expect(rows).toHaveLength(1);
    } finally {
      await limited.$disconnect();
    }
  }, 10_000);
});
