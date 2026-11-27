import 'dotenv/config';
import { ConflictException } from '@nestjs/common';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import {
  OrganizationSize,
  RegistrationType,
} from '../../src/common/constants/registration.js';
import { ContactService } from '../../src/contact/contact.service.js';
import { TrainerApplicationsService } from '../../src/trainer-applications/trainer-applications.service.js';
import type { PrismaService } from '../../src/prisma/prisma.service.js';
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

const trainerBody = {
  registrationType: RegistrationType.Individual,
  fullName: 'SQL Applicant',
  email: 'sql-trainer@example.com',
  phone: '+92 300 0000000',
  city: 'Karachi',
  expertise: 'Leadership',
  yearsOfExperience: 7,
  keySkills: ['Leadership', 'Facilitation'],
  introduction:
    'I design and deliver interactive leadership workshops for mid-level managers.',
  consentAccepted: true,
};

const contactBody = {
  name: 'SQL Sender',
  email: 'sql-contact@example.com',
  phone: '+92 321 0000000',
  subject: 'Leadership workshop enquiry',
  message:
    'Hello, we would like to know about customized leadership programs.',
  consentAccepted: true,
};

describe.each(sqlAdminTargets())('SQL trainer/contact on $label', (target) => {
  let database: SqlTestDatabase;
  let prisma: PrismaClient;
  let trainers: TrainerApplicationsService;
  let contacts: ContactService;

  beforeAll(async () => {
    database = await createSqlTestDatabase(target.url, target.label);
    prisma = createClient(database.url);
    const servicePrisma = prisma as unknown as PrismaService;
    trainers = new TrainerApplicationsService(servicePrisma);
    contacts = new ContactService(servicePrisma);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await database?.cleanup();
  });

  beforeEach(async () => {
    await prisma.trainerApplicationSkill.deleteMany();
    await prisma.contactMessage.deleteMany();
    await prisma.trainerApplication.deleteMany();
    await prisma.admin.deleteMany();
  });

  it('writes the parent and skills atomically and keeps composite email uniqueness', async () => {
    const first = await trainers.create(trainerBody);
    expect(first.id).toMatch(/^\d+$/);

    const saved = await prisma.trainerApplication.findUniqueOrThrow({
      where: { id: Number(first.id) },
      include: { keySkills: { orderBy: { position: 'asc' } } },
    });
    expect(saved.registrationType).toBe('individual');
    expect(saved.keySkills.map((skill) => skill.skill)).toEqual([
      'Leadership',
      'Facilitation',
    ]);

    const duplicate = await trainers
      .create(trainerBody)
      .catch((error: unknown) => error);
    expect(duplicate).toBeInstanceOf(ConflictException);
    expect((duplicate as ConflictException).getStatus()).toBe(409);
    expect((duplicate as ConflictException).getResponse()).toMatchObject({
      message:
        "We've already received an application from this email. Our team will be in touch.",
    });
    await expect(
      trainers.create({
        registrationType: RegistrationType.Institute,
        organizationName: 'SQL Institute',
        email: 'sql-trainer@example.com',
        phone: '+92 21 00000000',
        city: 'Lahore',
        industryFocus: 'Corporate training',
        organizationSize: OrganizationSize.ElevenToFifty,
        registrationNumber: 'SECP-SQL',
        introduction:
          'We design and deliver practical corporate training programs across Pakistan.',
        consentAccepted: true,
      }),
    ).resolves.toMatchObject({ id: expect.any(String) });
    expect(await prisma.trainerApplication.count()).toBe(2);
  });

  it('rolls the application back when a skill insert fails', async () => {
    await expect(
      trainers.create({
        ...trainerBody,
        keySkills: ['x'.repeat(51)],
      }),
    ).rejects.toThrow();
    expect(await prisma.trainerApplication.count()).toBe(0);
    expect(await prisma.trainerApplicationSkill.count()).toBe(0);
  });

  it('keeps LIKE wildcards and injection strings literal in both searches', async () => {
    await trainers.create(trainerBody);
    await contacts.create(contactBody);

    for (const search of ['%', '_', "' OR 1=1 --"]) {
      const trainerResults = await trainers.findAll({ search } as never);
      expect(trainerResults.meta.total).toBe(0);
      const contactResults = await contacts.findAll({ search } as never);
      expect(contactResults.meta.total).toBe(0);
    }

    expect((await trainers.findAll({} as never)).meta.total).toBe(1);
    expect((await contacts.findAll({} as never)).meta.total).toBe(1);
  });

  it('applies contact handled/reopen audit transitions in one transaction', async () => {
    const admin = await prisma.admin.create({
      data: { email: 'sql-admin@example.com', name: 'SQL Admin', passwordHash: 'hash' },
    });
    const created = await contacts.create(contactBody);

    const handled = await contacts.update(
      created.id!,
      { status: 'handled' as never },
      String(admin.id),
    );
    expect(handled.status).toBe('handled');
    expect(handled.handledAt).toBeInstanceOf(Date);
    expect(handled.handledBy).toEqual({ id: String(admin.id), name: 'SQL Admin' });

    const saved = await prisma.contactMessage.findUniqueOrThrow({
      where: { id: Number(created.id) },
    });
    expect(saved.handledById).toBe(admin.id);

    const reopened = await contacts.update(
      created.id!,
      { status: 'new' as never },
      String(admin.id),
    );
    expect(reopened.status).toBe('new');
    expect(reopened.handledAt).toBeUndefined();
    expect(reopened.handledBy).toBeUndefined();

    const after = await prisma.contactMessage.findUniqueOrThrow({
      where: { id: Number(created.id) },
    });
    expect(after.handledById).toBeNull();
    expect(after.handledAt).toBeNull();
  });
});
