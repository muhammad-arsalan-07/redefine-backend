import { randomBytes } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import argon2 from 'argon2';
import request from 'supertest';
import { expect } from 'vitest';
import { ARGON2_OPTIONS } from '../../src/auth/password-policy.js';
import { ApplicationStatus } from '../../src/common/constants/status.js';
import { INSTITUTE_AUTH_COOKIE_NAME } from '../../src/institute-auth/institute-auth.constants.js';
import {
  ProgramSource,
  ProgramStatus,
} from '../../src/programs/programs.constants.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { createTestApp } from '../support/create-test-app.js';
import {
  SqlProgramImageTestModel,
} from '../support/sql-program-image-model.js';
import {
  SQL_PROGRAM_MODEL,
  type SqlProgramTestModel,
} from '../support/sql-program-model.js';
import {
  SQL_CATEGORY_MODEL,
  SQL_LOCATION_MODEL,
  type SqlCategoryTestModel,
  type SqlLocationTestModel,
} from '../support/sql-reference-model.js';
import { SQL_ADMIN_MODEL, type SqlAdminTestModel } from '../support/sql-admin-model.js';
import { SQL_CONTACT_MODEL, type SqlContactTestModel } from '../support/sql-contact-model.js';
import {
  SQL_INSTITUTE_MODEL,
  type SqlInstituteTestModel,
} from '../support/sql-institute-model.js';
import {
  SQL_TRAINER_MODEL,
  type SqlTrainerTestModel,
} from '../support/sql-trainer-model.js';

export const ADMIN_COOKIE = 'rd_admin_token';
export const PUBLIC_CACHE_CONTROL =
  'public, s-maxage=60, stale-while-revalidate=300';
export const IMAGE_CACHE_CONTROL = 'public, max-age=31536000, immutable';
export const PRIVATE_NO_STORE = 'private, no-store';

const ADMIN_PASSWORD = 'ContractAdminPass1!';
const INSTITUTE_PASSWORD = 'ContractInstitutePass1!';

export interface ContractModels {
  admin: SqlAdminTestModel;
  trainer: SqlTrainerTestModel;
  institute: SqlInstituteTestModel;
  contact: SqlContactTestModel;
  program: SqlProgramTestModel;
  category: SqlCategoryTestModel;
  location: SqlLocationTestModel;
  image: SqlProgramImageTestModel;
}

export interface SendOptions {
  ip?: string;
  cookie?: string;
  query?: Record<string, string | number>;
  body?: unknown;
}

export interface SeedReferenceResult {
  id: string;
  name: string;
  slug: string;
}

export interface SeedProgramOptions {
  title?: string;
  slug?: string;
  categoryId: string;
  locationId: string;
  instituteId?: string;
  source?: ProgramSource;
  status?: ProgramStatus;
  isPublished?: boolean;
  startDate?: Date;
  price?: number;
  reviewedBy?: string;
  reviewNote?: string;
  reviewedAt?: Date;
}

export interface SeedInstituteOptions {
  email?: string;
  companyName?: string;
  status?: ApplicationStatus;
  isActive?: boolean;
  mustChangePassword?: boolean;
  passwordHash?: string | null;
  hasPassword?: boolean;
}

export interface ContractHarness {
  app: NestExpressApplication;
  models: ContractModels;
  nextIp(): string;
  send(
    method: 'get' | 'post' | 'patch' | 'put' | 'delete',
    path: string,
    options?: SendOptions,
  ): request.Test;
  getCookie(response: request.Response, name: string): string;
  reset(): Promise<void>;
  seedAdmin(options?: { email?: string; name?: string }): Promise<{
    id: string;
    email: string;
    name: string;
  }>;
  seedInstitute(options?: SeedInstituteOptions): Promise<{
    id: string;
    email: string;
    companyName: string;
  }>;
  seedTrainer(overrides?: Record<string, unknown>): Promise<{ id: string }>;
  seedContact(overrides?: Record<string, unknown>): Promise<{ id: string }>;
  seedCategory(name?: string): Promise<SeedReferenceResult>;
  seedLocation(name?: string): Promise<SeedReferenceResult>;
  seedProgram(options: SeedProgramOptions): Promise<{ id: string; slug: string }>;
  seedProgramImage(programId: string, sha256?: string): Promise<string>;
  loginAdmin(email?: string, password?: string): Promise<string>;
  loginInstitute(email?: string, password?: string): Promise<string>;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('Expected an object response body');
  }
  return value as Record<string, unknown>;
}

export function expectSuccessKeys(body: unknown, keys: string[]): void {
  const record = asRecord(body);
  expect(Object.keys(record).sort()).toEqual(['data', 'success'].sort());
  expect(record.success).toBe(true);
  expectExactKeys(record.data, keys);
}

export function expectSuccessListKeys(body: unknown, itemKeys: string[]): void {
  const record = asRecord(body);
  expect(Object.keys(record).sort()).toEqual(['data', 'success'].sort());
  expect(record.success).toBe(true);
  expect(Array.isArray(record.data)).toBe(true);
  for (const item of record.data as unknown[]) {
    expectExactKeys(item, itemKeys);
  }
}

export function expectPaginatedListKeys(
  body: unknown,
  itemKeys: string[],
): void {
  const record = asRecord(body);
  expect(Object.keys(record).sort()).toEqual(['data', 'meta', 'success'].sort());
  expect(record.success).toBe(true);
  expect(Array.isArray(record.data)).toBe(true);
  for (const item of record.data as unknown[]) {
    expectExactKeys(item, itemKeys);
  }
  expectPaginationMeta(record.meta);
}

export function expectExactKeys(value: unknown, keys: string[]): void {
  expect(Object.keys(asRecord(value)).sort()).toEqual([...keys].sort());
}

export function expectPaginationMeta(value: unknown): void {
  expectExactKeys(value, ['page', 'limit', 'total', 'totalPages']);
  const meta = asRecord(value);
  for (const key of ['page', 'limit', 'total', 'totalPages']) {
    expect(typeof meta[key]).toBe('number');
  }
}

export function expectStringId(value: unknown): void {
  expect(typeof value).toBe('string');
  expect((value as string).length).toBeGreaterThan(0);
}

export function expectIsoDate(value: unknown): void {
  expect(typeof value).toBe('string');
  expect(new Date(value as string).toISOString()).toBe(value);
}

export function expectNumber(value: unknown): void {
  expect(typeof value).toBe('number');
}

export function expectErrorEnvelope(
  body: unknown,
  statusCode: number,
  options: { message?: string; path?: string; hasDetails?: boolean } = {},
): void {
  const record = asRecord(body);
  const keys = [
    'error',
    'message',
    'path',
    'statusCode',
    'success',
    'timestamp',
  ];
  if (options.hasDetails) keys.push('details');
  expect(Object.keys(record).sort()).toEqual(keys.sort());
  expect(record.success).toBe(false);
  expect(record.statusCode).toBe(statusCode);
  expect(typeof record.error).toBe('string');
  expect(typeof record.message).toBe('string');
  expect(typeof record.path).toBe('string');
  expect(IsoPattern.test(record.timestamp as string)).toBe(true);
  if (options.message !== undefined) {
    expect(record.message).toBe(options.message);
  }
  if (options.path !== undefined) {
    expect(record.path).toBe(options.path);
  }
  if (options.hasDetails) {
    expect(Array.isArray(record.details)).toBe(true);
  }
}

const IsoPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

const IdKeys = new Set([
  'id',
  'adminId',
  'institute',
  'instituteId',
  'categoryId',
  'locationId',
  'reviewedBy',
  'statusUpdatedByUserId',
]);

const DateKeys = new Set([
  'createdAt',
  'updatedAt',
  'startDate',
  'reviewedAt',
  'approvedAt',
  'handledAt',
  'statusUpdatedAt',
  'timestamp',
]);

/** Replace volatile values so contract tests compare stable structure. */
export function normalizeVolatile(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => normalizeVolatile(item));
  }
  if (!value || typeof value !== 'object') {
    return value;
  }
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (key === 'imageUrl' && typeof item === 'string' && item.includes('?v=')) {
      result[key] = item.replace(/\?v=[a-f0-9]{8}/, '?v=<version>');
    } else if (DateKeys.has(key) && typeof item === 'string') {
      result[key] = '<date>';
    } else if (IdKeys.has(key) && typeof item === 'string') {
      result[key] = '<id>';
    } else {
      result[key] = normalizeVolatile(item);
    }
  }
  return result;
}

export async function createContractHarness(): Promise<ContractHarness> {
  process.env.JWT_SECRET = 'test-only-jwt-secret-at-least-32-chars';
  process.env.INSTITUTE_JWT_SECRET =
    'test-only-institute-jwt-secret-at-least-32-chars';
  process.env.JWT_EXPIRES_IN = '8h';
  process.env.COOKIE_SECURE = 'false';
  process.env.FRONTEND_ORIGINS = 'http://localhost:3000';
  process.env.TRUST_PROXY_HOPS = '1';

  const app = await createTestApp();
  const models: ContractModels = {
    admin: app.get<SqlAdminTestModel>(SQL_ADMIN_MODEL),
    trainer: app.get<SqlTrainerTestModel>(SQL_TRAINER_MODEL),
    institute: app.get<SqlInstituteTestModel>(SQL_INSTITUTE_MODEL),
    contact: app.get<SqlContactTestModel>(SQL_CONTACT_MODEL),
    program: app.get<SqlProgramTestModel>(SQL_PROGRAM_MODEL),
    category: app.get<SqlCategoryTestModel>(SQL_CATEGORY_MODEL),
    location: app.get<SqlLocationTestModel>(SQL_LOCATION_MODEL),
    image: new SqlProgramImageTestModel(app.get(PrismaService)),
  };

  let ipCounter = 0;
  let defaultReviewerId: string | undefined;

  function nextIp(): string {
    ipCounter += 1;
    return `10.120.${Math.floor(ipCounter / 250) % 250}.${(ipCounter % 250) + 1}`;
  }

  function send(
    method: 'get' | 'post' | 'patch' | 'put' | 'delete',
    path: string,
    options: SendOptions = {},
  ): request.Test {
    const url = `/api/v1${path}`;
    let test = request(app.getHttpServer()).get(url);
    if (method === 'post') test = request(app.getHttpServer()).post(url);
    if (method === 'patch') test = request(app.getHttpServer()).patch(url);
    if (method === 'put') test = request(app.getHttpServer()).put(url);
    if (method === 'delete') test = request(app.getHttpServer()).delete(url);

    test = test.set('X-Forwarded-For', options.ip ?? nextIp());
    if (options.cookie) test = test.set('Cookie', options.cookie);
    if (options.query) {
      const query = Object.fromEntries(
        Object.entries(options.query).map(([key, value]) => [key, String(value)]),
      );
      test = test.query(query);
    }
    if (options.body !== undefined) {
      test = test.send(options.body as object);
    }
    return test;
  }

  function getCookie(response: request.Response, name: string): string {
    const raw = response.headers['set-cookie'];
    const cookies = raw
      ? Array.isArray(raw)
        ? raw
        : [String(raw)]
      : [];
    const cookie = cookies.find((entry) => entry.startsWith(`${name}=`));
    if (!cookie) throw new Error(`Missing cookie ${name}`);
    return cookie.split(';')[0];
  }

  async function reset(): Promise<void> {
    // Programs reference references, institutes and reviewers; institutes,
    // trainers and contacts reference admins. Delete dependents first.
    await models.program.deleteMany({});
    await models.image.deleteMany({});
    await models.trainer.deleteMany({});
    await models.contact.deleteMany({});
    await models.institute.deleteMany({});
    await models.admin.deleteMany({});
    await models.category.deleteMany({});
    await models.location.deleteMany({});
    defaultReviewerId = undefined;
  }

  async function seedAdmin(options: { email?: string; name?: string } = {}) {
    const email = options.email ?? 'contract-admin@example.com';
    const name = options.name ?? 'Contract Admin';
    const doc = await models.admin.create({
      email,
      name,
      passwordHash: await argon2.hash(ADMIN_PASSWORD, ARGON2_OPTIONS),
      isActive: true,
    });
    defaultReviewerId ??= String(doc.id);
    return { id: String(doc.id), email, name };
  }

  async function seedInstitute(options: SeedInstituteOptions = {}) {
    const email = options.email ?? 'contract-institute@example.com';
    const companyName = options.companyName ?? 'Contract Institute Ltd';
    const passwordHash =
      options.passwordHash !== undefined
        ? options.passwordHash
        : options.hasPassword === false
          ? null
          : await argon2.hash(INSTITUTE_PASSWORD, ARGON2_OPTIONS);
    const doc = await models.institute.create({
      companyName,
      contactPersonName: 'Contract Contact',
      email,
      phone: '+92 21 00000000',
      industry: 'Manufacturing',
      requirements:
        'We need leadership training for 200 staff across multiple departments.',
      consentAccepted: true,
      status: options.status ?? ApplicationStatus.Approved,
      isActive: options.isActive ?? true,
      mustChangePassword: options.mustChangePassword ?? false,
      tokenVersion: 0,
      passwordHash: passwordHash ?? undefined,
    });
    return { id: String(doc.id), email, companyName };
  }

  async function seedTrainer(overrides: Record<string, unknown> = {}) {
    const doc = await models.trainer.create({
      registrationType: 'individual',
      fullName: 'Contract Trainer',
      email: 'contract-trainer@example.com',
      phone: '+92 300 0000000',
      city: 'Karachi',
      expertise: 'Leadership',
      yearsOfExperience: 7,
      introduction:
        'I design and deliver interactive leadership workshops for mid-level managers.',
      consentAccepted: true,
      status: ApplicationStatus.Pending,
      ...overrides,
    } as never);
    return { id: String(doc.id) };
  }

  async function seedContact(overrides: Record<string, unknown> = {}) {
    const doc = await models.contact.create({
      name: 'Contract Sender',
      email: 'contract-sender@example.com',
      phone: '+92 321 0000000',
      subject: 'Leadership workshop enquiry',
      message:
        'Hello, we would like to know about customized leadership programs.',
      consentAccepted: true,
      status: 'new',
      ...overrides,
    } as never);
    return { id: String(doc.id) };
  }

  async function seedCategory(
    name = 'Open Enrollment',
  ): Promise<SeedReferenceResult> {
    const slug = slugify(name);
    const doc = await models.category.create({
      name,
      nameKey: name.toLowerCase(),
      slug,
    });
    return { id: doc.id, name: doc.name, slug: doc.slug };
  }

  async function seedLocation(name = 'Lahore'): Promise<SeedReferenceResult> {
    const slug = slugify(name);
    const doc = await models.location.create({
      name,
      nameKey: name.toLowerCase(),
      slug,
    });
    return { id: doc.id, name: doc.name, slug: doc.slug };
  }

  async function seedProgram(options: SeedProgramOptions) {
    const now = new Date();
    const slug = options.slug ?? `contract-${randomBytes(6).toString('hex')}`;
    const result = await models.program.collection.insertOne({
      title: options.title ?? 'Leadership Foundations Workshop',
      slug,
      category: options.categoryId,
      description:
        'A practical leadership development workshop for junior and mid-level managers across corporate teams.',
      shortDescription: 'A practical leadership development workshop.',
      startDate: options.startDate ?? new Date(Date.now() + 7 * 86_400_000),
      startTime: '09:30',
      location: options.locationId,
      totalSeats: 40,
      totalDays: 2,
      price: options.price ?? 45000,
      currency: 'PKR',
      source: options.source ?? ProgramSource.Admin,
      ...(options.instituteId ? { institute: options.instituteId } : {}),
      status: options.status ?? ProgramStatus.Approved,
      isPublished: options.isPublished ?? true,
      reviewNote: options.reviewNote ?? 'Contract fixture review note',
      reviewedAt: options.reviewedAt ?? now,
      reviewedBy: options.reviewedBy ?? defaultReviewerId,
      createdAt: now,
      updatedAt: now,
    });
    return { id: result.insertedId.toString(), slug };
  }

  async function seedProgramImage(
    programId: string,
    sha256 = '0123456789abcdef0123456789abcdef',
  ): Promise<string> {
    const now = new Date();
    const data = Buffer.from('contract-image-bytes', 'utf8');
    await models.image.collection.insertOne({
      program: String(programId),
      contentType: 'image/webp',
      data,
      width: 1200,
      height: 750,
      bytes: data.length,
      sha256,
      createdAt: now,
      updatedAt: now,
    });
    return sha256;
  }

  async function loginAdmin(
    email = 'contract-admin@example.com',
    password = ADMIN_PASSWORD,
  ): Promise<string> {
    const response = await send('post', '/auth/login', {
      body: { email, password },
    }).expect(200);
    return getCookie(response, ADMIN_COOKIE);
  }

  async function loginInstitute(
    email = 'contract-institute@example.com',
    password = INSTITUTE_PASSWORD,
  ): Promise<string> {
    const response = await send('post', '/institute/auth/login', {
      body: { email, password },
    }).expect(200);
    return getCookie(response, INSTITUTE_AUTH_COOKIE_NAME);
  }

  return {
    app,
    models,
    nextIp,
    send,
    getCookie,
    reset,
    seedAdmin,
    seedInstitute,
    seedTrainer,
    seedContact,
    seedCategory,
    seedLocation,
    seedProgram,
    seedProgramImage,
    loginAdmin,
    loginInstitute,
  };
}
