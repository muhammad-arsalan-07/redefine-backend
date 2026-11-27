import 'dotenv/config';
import argon2 from 'argon2';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { AdminsService } from '../../src/admin/admins.service.js';
import { ARGON2_OPTIONS } from '../../src/auth/password-policy.js';
import type { PrismaService } from '../../src/prisma/prisma.service.js';
import { resetAdminPassword } from '../../src/seed/reset-admin-password.js';
import { seedAdmin } from '../../src/seed/seed-admin.js';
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

describe.each(sqlAdminTargets())('SQL admins on $label', (target) => {
  let database: SqlTestDatabase;
  let prisma: PrismaClient;
  let admins: AdminsService;

  beforeAll(async () => {
    database = await createSqlTestDatabase(target.url, target.label);
    prisma = createClient(database.url);
    admins = new AdminsService(prisma as unknown as PrismaService);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await database?.cleanup();
  });

  beforeEach(async () => {
    await prisma.admin.deleteMany();
    vi.restoreAllMocks();
  });

  it('creates admins with SQL defaults, numeric string ids and unique emails', async () => {
    const admin = await prisma.admin.create({
      data: {
        email: 'admin@example.com',
        name: 'SQL Admin',
        passwordHash: 'hash',
      },
    });

    expect(Number.isInteger(admin.id)).toBe(true);
    expect(String(admin.id)).toMatch(/^\d+$/);
    expect(admin.isActive).toBe(true);
    expect(admin.tokenVersion).toBe(0);
    expect(admin.failedLoginAttempts).toBe(0);
    expect(admin.lockUntil).toBeNull();

    await expect(
      prisma.admin.create({
        data: {
          email: 'admin@example.com',
          name: 'Duplicate Admin',
          passwordHash: 'hash',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('normalizes email lookup and rejects non-numeric admin ids', async () => {
    const admin = await prisma.admin.create({
      data: {
        email: 'owner@example.com',
        name: 'Owner',
        passwordHash: 'hash',
      },
    });

    await expect(
      admins.findByEmailWithPassword('  OWNER@EXAMPLE.COM  '),
    ).resolves.toMatchObject({ id: admin.id });
    await expect(admins.findById(String(admin.id))).resolves.toMatchObject({
      id: admin.id,
    });

    for (const invalidId of ['', 'abc', '0', '-1', '999999999']) {
      await expect(admins.findById(invalidId)).resolves.toBeNull();
    }
  });

  it('increments failed logins atomically and locks after five attempts', async () => {
    const admin = await prisma.admin.create({
      data: { email: 'lock@example.com', name: 'Lock', passwordHash: 'hash' },
    });
    const now = new Date('2026-01-01T00:00:00.000Z');

    await Promise.all(
      Array.from({ length: 5 }, () => admins.recordFailedLogin(admin, now)),
    );

    const updated = await prisma.admin.findUniqueOrThrow({
      where: { id: admin.id },
    });
    expect(updated.failedLoginAttempts).toBe(5);
    expect(updated.lockUntil).toEqual(new Date('2026-01-01T00:15:00.000Z'));
  });

  it('clears expired locks and records successful logins', async () => {
    const admin = await prisma.admin.create({
      data: {
        email: 'unlock@example.com',
        name: 'Unlock',
        passwordHash: 'hash',
        failedLoginAttempts: 5,
        lockUntil: new Date('2025-12-31T23:50:00.000Z'),
      },
    });
    const now = new Date('2026-01-01T00:00:00.000Z');

    const unlocked = await admins.clearExpiredLock(admin, now);
    expect(unlocked.failedLoginAttempts).toBe(0);
    expect(unlocked.lockUntil).toBeNull();

    const loggedIn = await admins.recordSuccessfulLogin(unlocked, now);
    expect(loggedIn.failedLoginAttempts).toBe(0);
    expect(loggedIn.lockUntil).toBeNull();
    expect(loggedIn.lastLoginAt).toEqual(now);
  });

  it('updates password hashes and increments tokenVersion on change', async () => {
    const originalHash = await argon2.hash('OriginalPass!234', ARGON2_OPTIONS);
    const admin = await prisma.admin.create({
      data: {
        email: 'password@example.com',
        name: 'Password',
        passwordHash: originalHash,
      },
    });
    const replacementHash = await argon2.hash('Replacement!234', ARGON2_OPTIONS);

    const updated = await admins.changePassword(admin, replacementHash);

    expect(updated.passwordHash).toBe(replacementHash);
    expect(updated.tokenVersion).toBe(1);
    expect(updated.passwordHash).not.toBe(originalHash);
    await expect(argon2.verify(originalHash, 'OriginalPass!234')).resolves.toBe(
      true,
    );
    await expect(argon2.verify(replacementHash, 'Replacement!234')).resolves.toBe(
      true,
    );
  });

  it('seeds the first admin idempotently with an argon2id hash', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = database.url;
    process.env.SEED_ADMIN_EMAIL = 'seed@example.com';
    process.env.SEED_ADMIN_NAME = 'Seed Admin';
    process.env.SEED_ADMIN_PASSWORD = 'SeedAdminPass!234';

    await seedAdmin();
    await seedAdmin();

    const adminsInDb = await prisma.admin.findMany();
    expect(adminsInDb).toHaveLength(1);
    expect(adminsInDb[0]).toMatchObject({
      email: 'seed@example.com',
      name: 'Seed Admin',
    });
    expect(adminsInDb[0]?.passwordHash).toMatch(/^\$argon2id\$/);
    await expect(
      argon2.verify(adminsInDb[0]!.passwordHash, 'SeedAdminPass!234'),
    ).resolves.toBe(true);
  });

  it('resets passwords, revokes sessions and clears lockout counters', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = database.url;
    process.env.SEED_ADMIN_EMAIL = 'reset@example.com';
    process.env.SEED_ADMIN_NAME = 'Reset Admin';
    process.env.SEED_ADMIN_PASSWORD = 'OldResetPass!234';
    await seedAdmin();

    const before = await prisma.admin.findUniqueOrThrow({
      where: { email: 'reset@example.com' },
    });
    await prisma.admin.update({
      where: { id: before.id },
      data: { failedLoginAttempts: 5, lockUntil: new Date() },
    });

    process.env.ADMIN_RESET_EMAIL = 'reset@example.com';
    process.env.ADMIN_RESET_PASSWORD = 'NewResetPass!234';
    await resetAdminPassword();

    const after = await prisma.admin.findUniqueOrThrow({
      where: { id: before.id },
    });
    expect(after.tokenVersion).toBe(before.tokenVersion + 1);
    expect(after.failedLoginAttempts).toBe(0);
    expect(after.lockUntil).toBeNull();
    expect(after.passwordHash).not.toBe(before.passwordHash);
    await expect(
      argon2.verify(after.passwordHash, 'NewResetPass!234'),
    ).resolves.toBe(true);
    await expect(
      argon2.verify(after.passwordHash, 'OldResetPass!234'),
    ).resolves.toBe(false);
  });

  it('requires an explicit database confirmation in production', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const originalNodeEnv = process.env.NODE_ENV;
    const originalDatabaseUrl = process.env.DATABASE_URL;
    const originalEmail = process.env.SEED_ADMIN_EMAIL;
    const originalName = process.env.SEED_ADMIN_NAME;
    const originalPassword = process.env.SEED_ADMIN_PASSWORD;
    const originalArgv = [...process.argv];
    const expectedFlag = `--confirm-database=${database.name}`;

    try {
      process.env.NODE_ENV = 'production';
      process.env.DATABASE_URL = database.url;
      process.env.SEED_ADMIN_EMAIL = 'confirm@example.com';
      process.env.SEED_ADMIN_NAME = 'Confirm Admin';
      process.env.SEED_ADMIN_PASSWORD = 'ConfirmAdminPass!234';
      process.argv = [process.argv[0]!, process.argv[1]!];

      await expect(seedAdmin()).rejects.toThrow(expectedFlag);
      expect(await prisma.admin.count()).toBe(0);

      process.argv.push(expectedFlag);
      await seedAdmin();
      expect(await prisma.admin.count()).toBe(1);
    } finally {
      process.argv = originalArgv;
      process.env.NODE_ENV = originalNodeEnv;
      process.env.DATABASE_URL = originalDatabaseUrl;
      process.env.SEED_ADMIN_EMAIL = originalEmail;
      process.env.SEED_ADMIN_NAME = originalName;
      process.env.SEED_ADMIN_PASSWORD = originalPassword;
    }
  });
});
