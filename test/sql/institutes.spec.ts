import 'dotenv/config';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { verifyPassword } from '../../src/auth/password-policy.js';
import { ApplicationStatus } from '../../src/common/constants/status.js';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { InstituteApplicationsService } from '../../src/institute-applications/institute-applications.service.js';
import { InstituteAuthService } from '../../src/institute-auth/institute-auth.service.js';
import { INSTITUTE_JWT_ALGORITHM } from '../../src/institute-auth/institute-auth.constants.js';
import {
  InstituteJwtPayload,
  InstituteJwtStrategy,
} from '../../src/institute-auth/strategies/institute-jwt.strategy.js';
import type { PrismaService } from '../../src/prisma/prisma.service.js';
import {
  LOCKOUT_DURATION_MS,
  MAX_FAILED_LOGIN_ATTEMPTS,
} from '../../src/institute-auth/institute-auth.constants.js';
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

const jwtSecret = 'test-only-institute-jwt-secret-at-least-32-chars';
const initialPassword = 'InitialPass1!';
const changedPassword = 'ChangedPass1!';

function instituteBody(overrides: Record<string, unknown> = {}) {
  return {
    companyName: 'SQL Industries Ltd',
    contactPersonName: 'SQL Contact',
    email: 'sql-institute@example.com',
    phone: '+92 21 00000000',
    industry: 'Manufacturing',
    requirements:
      'We need leadership training for 200 staff across multiple departments.',
    consentAccepted: true,
    password: initialPassword,
    ...overrides,
  };
}

describe.each(sqlAdminTargets())('SQL institutes on $label', (target) => {
  let database: SqlTestDatabase;
  let prisma: PrismaClient;
  let institutes: InstituteApplicationsService;
  let auth: InstituteAuthService;
  let jwt: JwtService;
  let strategy: InstituteJwtStrategy;

  beforeAll(async () => {
    database = await createSqlTestDatabase(target.url, target.label);
    prisma = createClient(database.url);
    const servicePrisma = prisma as unknown as PrismaService;
    institutes = new InstituteApplicationsService(servicePrisma);
    jwt = new JwtService({
      secret: jwtSecret,
      signOptions: { algorithm: INSTITUTE_JWT_ALGORITHM },
    });
    auth = new InstituteAuthService(institutes, jwt);
    const configService = {
      getOrThrow: vi.fn().mockReturnValue(jwtSecret),
    } as unknown as ConfigService;
    strategy = new InstituteJwtStrategy(configService, institutes);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await database?.cleanup();
  });

  beforeEach(async () => {
    await prisma.instituteApplication.deleteMany();
    await prisma.admin.deleteMany();
  });

  it('stores an argon2id hash in SQL and never returns it in the create result', async () => {
    const result = await institutes.create(instituteBody() as never);

    expect(result.id).toMatch(/^\d+$/);
    expect(result.message).toBe(
      'Thank you! The RE-DEFINE team will contact you.',
    );
    expect(JSON.stringify(result)).not.toContain(initialPassword);
    expect(JSON.stringify(result)).not.toContain('passwordHash');

    const saved = await prisma.instituteApplication.findUniqueOrThrow({
      where: { id: Number(result.id) },
    });
    expect(saved).toMatchObject({
      companyNameKey: 'sql industries ltd',
      status: 'pending',
      isActive: true,
      mustChangePassword: false,
      tokenVersion: 0,
      failedLoginAttempts: 0,
    });
    expect(saved.passwordHash).toMatch(/^\$argon2id\$/);
    expect(saved.passwordHash).not.toBe(initialPassword);
    expect(await verifyPassword(saved.passwordHash!, initialPassword)).toBe(
      true,
    );
  });

  it('maps a duplicate-email P2002 race to the existing 409 conflict', async () => {
    await institutes.create(instituteBody() as never);

    const duplicate = await institutes
      .create(
        instituteBody({
          companyName: 'Different Company',
          email: 'SQL-INSTITUTE@EXAMPLE.COM',
        }) as never,
      )
      .catch((error: unknown) => error);

    expect(duplicate).toBeInstanceOf(ConflictException);
    expect((duplicate as ConflictException).getStatus()).toBe(409);
    expect((duplicate as ConflictException).getResponse()).toMatchObject({
      message:
        'We already have a registration for this company. Use the Contact page to share additional details.',
    });
    expect(await prisma.instituteApplication.count()).toBe(1);
  });

  it('treats SQL LIKE wildcards in admin search as literal characters', async () => {
    await institutes.create(
      instituteBody({
        companyName: 'Acme %_ Corp',
        email: 'wildcards@example.com',
      }) as never,
    );
    await institutes.create(
      instituteBody({
        companyName: 'Plain Company',
        email: 'plain@example.com',
      }) as never,
    );

    // A literal `%` or `_` matches only the row containing that character;
    // an unescaped LIKE pattern would return both rows for either search.
    for (const search of ['%', '_', '%_']) {
      expect((await institutes.findAll({ search } as never)).meta.total).toBe(1);
    }
    expect(
      (await institutes.findAll({ search: "' OR 1=1 --" } as never)).meta.total,
    ).toBe(0);
  });

  it('keeps the admin list envelope stable when SQL audit columns are null', async () => {
    const created = await institutes.create(instituteBody() as never);
    const baseItem = JSON.parse(
      JSON.stringify((await institutes.findAll({ limit: 10 } as never)).data[0]),
    ) as Record<string, unknown>;

    expect(Object.keys(baseItem).sort()).toEqual(
      [
        'companyName',
        'contactPersonName',
        'createdAt',
        'email',
        'hasPassword',
        'id',
        'industry',
        'isActive',
        'mustChangePassword',
        'status',
      ].sort(),
    );

    const admin = await prisma.admin.create({
      data: {
        email: 'sql-envelope-admin@example.com',
        name: 'SQL Envelope Admin',
        passwordHash: 'hash',
      },
    });
    await institutes.update(
      created.id!,
      { status: ApplicationStatus.Approved, reviewNote: 'Verified documents' },
      String(admin.id),
    );

    const enrichedItem = JSON.parse(
      JSON.stringify(
        (await institutes.findAll({ limit: 10 } as never)).data[0],
      ),
    ) as Record<string, unknown>;
    expect(Object.keys(enrichedItem).sort()).toEqual(
      [...Object.keys(baseItem), 'approvedAt', 'reviewNote'].sort(),
    );
  });

  it('stores approval audit relations transactionally and omits the hash from details', async () => {
    const admin = await prisma.admin.create({
      data: {
        email: 'sql-institute-admin@example.com',
        name: 'SQL Institute Admin',
        passwordHash: 'hash',
      },
    });
    const created = await institutes.create(instituteBody() as never);

    const detail = await institutes.update(
      created.id!,
      { status: ApplicationStatus.Approved, reviewNote: 'Approved by SQL test' },
      String(admin.id),
    );
    expect(detail).toMatchObject({
      id: created.id,
      status: ApplicationStatus.Approved,
      reviewNote: 'Approved by SQL test',
      hasPassword: true,
      statusUpdatedBy: { id: String(admin.id), name: 'SQL Institute Admin' },
    });
    expect(detail.approvedAt).toBeInstanceOf(Date);
    expect(detail.statusUpdatedAt).toBeInstanceOf(Date);
    expect(JSON.stringify(detail)).not.toContain('passwordHash');

    const saved = await prisma.instituteApplication.findUniqueOrThrow({
      where: { id: Number(created.id) },
    });
    expect(saved.approvedById).toBe(admin.id);
    expect(saved.statusUpdatedById).toBe(admin.id);
  });

  it('hashes and reveals a temporary password once while revoking tokens', async () => {
    const created = await institutes.create(instituteBody() as never);
    await prisma.instituteApplication.update({
      where: { id: Number(created.id) },
      data: { tokenVersion: 1 },
    });

    const issued = await institutes.issueTemporaryPassword(created.id!);
    expect(Object.keys(issued)).toEqual(['temporaryPassword']);
    expect(issued.temporaryPassword.length).toBeGreaterThanOrEqual(16);

    const saved = await prisma.instituteApplication.findUniqueOrThrow({
      where: { id: Number(created.id) },
    });
    expect(saved.mustChangePassword).toBe(true);
    expect(saved.tokenVersion).toBe(2);
    expect(saved.passwordHash).toMatch(/^\$argon2id\$/);
    expect(saved.passwordHash).not.toBe(issued.temporaryPassword);
    expect(
      await verifyPassword(saved.passwordHash!, issued.temporaryPassword),
    ).toBe(true);

    const detail = await institutes.findById(created.id!);
    expect(JSON.stringify(detail)).not.toContain(issued.temporaryPassword);
    expect(JSON.stringify(detail)).not.toContain('passwordHash');
  });

  it('increments failed logins atomically and locks on the fifth failure', async () => {
    const created = await institutes.create(instituteBody() as never);
    const now = new Date('2026-01-01T00:00:00.000Z');

    await Promise.all(
      Array.from({ length: MAX_FAILED_LOGIN_ATTEMPTS }, () =>
        institutes.recordFailedLogin(Number(created.id), now),
      ),
    );

    const locked = await prisma.instituteApplication.findUniqueOrThrow({
      where: { id: Number(created.id) },
    });
    expect(locked.failedLoginAttempts).toBe(MAX_FAILED_LOGIN_ATTEMPTS);
    expect(locked.lockUntil?.toISOString()).toBe(
      new Date(now.getTime() + LOCKOUT_DURATION_MS).toISOString(),
    );

    await institutes.clearExpiredLoginLock(Number(created.id));
    const cleared = await prisma.instituteApplication.findUniqueOrThrow({
      where: { id: Number(created.id) },
    });
    expect(cleared.failedLoginAttempts).toBe(0);
    expect(cleared.lockUntil).toBeNull();
  });

  it('revokes an earlier JWT when a password change increments tokenVersion', async () => {
    const admin = await prisma.admin.create({
      data: {
        email: 'sql-token-admin@example.com',
        name: 'SQL Token Admin',
        passwordHash: 'hash',
      },
    });
    const created = await institutes.create(instituteBody() as never);
    await institutes.update(
      created.id!,
      { status: ApplicationStatus.Approved },
      String(admin.id),
    );

    const oldToken = (
      await auth.login({ email: instituteBody().email, password: initialPassword })
    ).token;
    const newToken = await auth.changePassword(created.id!, {
      currentPassword: initialPassword,
      newPassword: changedPassword,
    });

    const oldPayload = jwt.verify<InstituteJwtPayload>(oldToken, {
      algorithms: [INSTITUTE_JWT_ALGORITHM],
    });
    const newPayload = jwt.verify<InstituteJwtPayload>(newToken, {
      algorithms: [INSTITUTE_JWT_ALGORITHM],
    });
    expect(oldPayload.tv).toBe(0);
    expect(newPayload.tv).toBe(1);
    expect(oldPayload.sub).toBe(created.id);

    await expect(strategy.validate(oldPayload)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(strategy.validate(newPayload)).resolves.toMatchObject({
      id: created.id,
      email: instituteBody().email,
      status: ApplicationStatus.Approved,
      tokenVersion: 1,
    });
  });
});
