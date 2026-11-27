import type { NestExpressApplication } from '@nestjs/platform-express';
import argon2 from 'argon2';
import sharp from 'sharp';
import request from 'supertest';
import { ARGON2_OPTIONS } from '../src/auth/password-policy.js';
import { ApplicationStatus } from '../src/common/constants/status.js';
import { INSTITUTE_AUTH_COOKIE_NAME } from '../src/institute-auth/institute-auth.constants.js';
import {
  ProgramSource,
  ProgramStatus,
} from '../src/programs/programs.constants.js';
import {
  SQL_PROGRAM_MODEL,
  type SqlProgramTestModel,
} from './support/sql-program-model.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { SqlProgramImageTestModel } from './support/sql-program-image-model.js';
import {
  SQL_CATEGORY_MODEL,
  SQL_LOCATION_MODEL,
  type SqlCategoryTestModel,
  type SqlLocationTestModel,
} from './support/sql-reference-model.js';
import { createTestApp, closeTestApp } from './support/create-test-app.js';
import { fixtureToken } from './support/ids.js';
import { SQL_ADMIN_MODEL, type SqlAdminTestModel } from './support/sql-admin-model.js';
import {
  SQL_INSTITUTE_MODEL,
  type SqlInstituteTestDocument,
  type SqlInstituteTestModel,
} from './support/sql-institute-model.js';

const CACHE_PUBLIC = 'public, max-age=31536000, immutable';

async function makeImage(
  width: number,
  height: number,
  format: 'jpeg' | 'png' | 'webp' = 'jpeg',
): Promise<Buffer> {
  let pipeline = sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 120, g: 80, b: 200 },
    },
  });
  if (format === 'jpeg') return pipeline.jpeg({ quality: 90 }).toBuffer();
  if (format === 'png') return pipeline.png().toBuffer();
  return pipeline.webp({ quality: 90 }).toBuffer();
}

async function makeAnimatedWebp(): Promise<Buffer> {
  // Build a minimal RIFF WEBP container with VP8X animation flag set.
  // The processor rejects animated WebP by chunk inspection before decode.
  const chunkType = Buffer.from('VP8X', 'ascii');
  const chunkSize = Buffer.alloc(4);
  chunkSize.writeUInt32LE(10, 0);
  const flags = Buffer.from([0x02, 0x00, 0x00, 0x00]); // animation bit
  const canvasWidthMinus1 = Buffer.from([0x1f, 0x03, 0x00]); // 800 - 1
  const canvasHeightMinus1 = Buffer.from([0xf3, 0x01, 0x00]); // 500 - 1
  const payload = Buffer.concat([chunkType, chunkSize, flags, canvasWidthMinus1, canvasHeightMinus1]);
  const fileSize = Buffer.alloc(4);
  fileSize.writeUInt32LE(4 + payload.length, 0); // 'WEBP' + payload
  return Buffer.concat([Buffer.from('RIFF', 'ascii'), fileSize, Buffer.from('WEBP', 'ascii'), payload]);
}

describe('Program images (e2e)', () => {
  let app: NestExpressApplication | undefined;
  let programModel: SqlProgramTestModel;
  let imageModel: SqlProgramImageTestModel;
  let categoryModel: SqlCategoryTestModel;
  let locationModel: SqlLocationTestModel;
  let instituteModel: SqlInstituteTestModel;
  let adminModel: SqlAdminTestModel;
  let fixtureCategoryId: string;
  let fixtureLocationId: string;
  let adminCookie: string;
  let instituteCookieA: string;
  let instituteCookieB: string;
  let instituteA: SqlInstituteTestDocument;
  let _instituteB: SqlInstituteTestDocument;
  let ipCounter = 0;
  const adminPassword = 'CorrectHorse9!';
  const institutePassword = 'InstitutePass1!';

  function nextIp(): string {
    ipCounter += 1;
    return `10.98.${Math.floor(ipCounter / 250) % 250}.${(ipCounter % 250) + 1}`;
  }

  function getCookie(response: request.Response, name: string): string {
    const setCookie = response.headers['set-cookie'] as string[] | string | undefined;
    const cookies = setCookie ? (Array.isArray(setCookie) ? setCookie : [setCookie]) : [];
    const cookie = cookies.find((entry) => entry.startsWith(`${name}=`));
    if (!cookie) throw new Error(`Cookie ${name} missing`);
    return cookie.split(';')[0];
  }

  function binaryResponse(test: request.Test): request.Test {
    return test.buffer(true).parse((response, callback) => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
      response.on('end', () => callback(null, Buffer.concat(chunks)));
    });
  }

  async function loginAdmin(): Promise<string> {
    const res = await request(app!.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', nextIp())
      .send({ email: 'image-admin@example.com', password: adminPassword })
      .expect(200);
    return getCookie(res, 'rd_admin_token');
  }

  async function loginInstitute(email: string): Promise<string> {
    const res = await request(app!.getHttpServer())
      .post('/api/v1/institute/auth/login')
      .set('X-Forwarded-For', nextIp())
      .send({ email, password: institutePassword })
      .expect(200);
    return getCookie(res, INSTITUTE_AUTH_COOKIE_NAME);
  }

  async function seedInstitute(
    email: string,
    overrides: Record<string, unknown> = {},
  ): Promise<SqlInstituteTestDocument> {
    return instituteModel.create({
      companyName: `Company ${email}`,
      contactPersonName: 'Contact',
      email,
      phone: '+92 21 00000000',
      industry: 'Manufacturing',
      requirements: 'We need leadership training for 200 staff across departments.',
      consentAccepted: true,
      status: ApplicationStatus.Approved,
      isActive: true,
      passwordHash: await argon2.hash(institutePassword, ARGON2_OPTIONS),
      tokenVersion: 0,
      ...overrides,
    });
  }

  async function seedProgram(overrides: Record<string, unknown> = {}) {
    return programModel.create({
      title: 'Image Test Program',
      slug: `img-${fixtureToken()}`,
      category: fixtureCategoryId,
      description:
        'A practical leadership development workshop for junior and mid-level managers across corporate teams.',
      shortDescription: 'A practical leadership development workshop.',
      startDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      startTime: '09:30',
      location: fixtureLocationId,
      totalSeats: 40,
      totalDays: 2,
      price: 45000,
      currency: 'PKR',
      source: ProgramSource.Admin,
      status: ProgramStatus.Approved,
      isPublished: true,
      ...overrides,
    });
  }

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-only-jwt-secret-at-least-32-chars';
    process.env.INSTITUTE_JWT_SECRET =
      'test-only-institute-jwt-secret-at-least-32-chars';
    process.env.JWT_EXPIRES_IN = '8h';
    process.env.COOKIE_SECURE = 'false';
    process.env.FRONTEND_ORIGINS = 'http://localhost:3000';
    process.env.TRUST_PROXY_HOPS = '1';

    app = await createTestApp();
    programModel = app.get<SqlProgramTestModel>(SQL_PROGRAM_MODEL);
    imageModel = new SqlProgramImageTestModel(app.get(PrismaService));
    categoryModel = app.get<SqlCategoryTestModel>(SQL_CATEGORY_MODEL);
    locationModel = app.get<SqlLocationTestModel>(SQL_LOCATION_MODEL);
    instituteModel = app.get<SqlInstituteTestModel>(SQL_INSTITUTE_MODEL);
    adminModel = app.get<SqlAdminTestModel>(SQL_ADMIN_MODEL);
  }, 120_000);

  afterAll(async () => {
    await closeTestApp(app);
  }, 30_000);

  beforeEach(async () => {
    // SQL programs reference categories, locations, institutes and admins.
    await programModel.deleteMany({});
    await imageModel.deleteMany({});
    await categoryModel.deleteMany({});
    await locationModel.deleteMany({});
    await instituteModel.deleteMany({});
    await adminModel.deleteMany({});

    const [cat, loc] = await Promise.all([
      categoryModel.create({ name: 'Open Enrollment', nameKey: 'open enrollment', slug: 'open-enrollment' }),
      locationModel.create({ name: 'Lahore', nameKey: 'lahore', slug: 'lahore' }),
    ]);
    fixtureCategoryId = cat.id;
    fixtureLocationId = loc.id;

    await adminModel.create({
      email: 'image-admin@example.com',
      name: 'Image Admin',
      passwordHash: await argon2.hash(adminPassword, ARGON2_OPTIONS),
      isActive: true,
    });
    adminCookie = await loginAdmin();

    instituteA = await seedInstitute('inst-a@example.com');
    _instituteB = await seedInstitute('inst-b@example.com');
    instituteCookieA = await loginInstitute('inst-a@example.com');
    instituteCookieB = await loginInstitute('inst-b@example.com');
  });

  it('accepts valid JPEG/PNG/WebP and stores as 1200x750 webp within size ceiling', async () => {
    const program = await seedProgram({ source: ProgramSource.Admin });

    for (const format of ['jpeg', 'png', 'webp'] as const) {
      const buf = await makeImage(900, 600, format);
      const res = await request(app!.getHttpServer())
        .put(`/api/v1/admin/programs/${program._id.toString()}/image`)
        .set('Cookie', adminCookie)
        .set('X-Forwarded-For', nextIp())
        .attach('image', buf, { filename: `test.${format}`, contentType: `image/${format}` })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.imageUrl).toMatch(
        new RegExp(`^/api/v1/admin/programs/${program._id.toString()}/image\\?v=[a-f0-9]{8}$`),
      );

      const stored = await imageModel.findOne({ program: program._id.toString() });
      expect(stored).toBeTruthy();
      expect(stored!.contentType).toBe('image/webp');
      expect(stored!.width).toBe(1200);
      expect(stored!.height).toBe(750);
      expect(stored!.bytes).toBeLessThanOrEqual(400 * 1024);
      expect(stored!.data.length).toBeGreaterThan(0);

      const preview = await binaryResponse(
        request(app!.getHttpServer())
          .get(`/api/v1/admin/programs/${program._id.toString()}/image`)
          .set('Cookie', adminCookie)
          .set('X-Forwarded-For', nextIp()),
      ).expect(200);
      expect(Buffer.from(preview.body)).toEqual(stored!.data);

      const meta = await sharp(stored!.data).metadata();
      expect(meta.format).toBe('webp');
      expect(meta.width).toBe(1200);
      expect(meta.height).toBe(750);
    }
  });

  it('rejects files over 5 MB, spoofed extension/MIME, SVG, animated GIF, corrupt, too-small, and decompression-bomb-sized images', async () => {
    const program = await seedProgram({ source: ProgramSource.Admin });
    const id = program._id.toString();
    const endpoint = `/api/v1/admin/programs/${id}/image`;

    const oversized = Buffer.alloc(5 * 1024 * 1024 + 1, 0xff);
    await request(app!.getHttpServer())
      .put(endpoint)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .attach('image', oversized, { filename: 'big.jpg', contentType: 'image/jpeg' })
      .expect(413);

    const textBuf = Buffer.from('not an image at all', 'utf8');
    await request(app!.getHttpServer())
      .put(endpoint)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .attach('image', textBuf, { filename: 'fake.jpg', contentType: 'image/jpeg' })
      .expect(422);

    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>');
    await request(app!.getHttpServer())
      .put(endpoint)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .attach('image', svg, { filename: 'img.svg', contentType: 'image/svg+xml' })
      .expect(422);

    const gif = Buffer.from('GIF89a' + 'x'.repeat(100), 'ascii');
    await request(app!.getHttpServer())
      .put(endpoint)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .attach('image', gif, { filename: 'anim.gif', contentType: 'image/gif' })
      .expect(422);

    const animatedWebp = await makeAnimatedWebp();
    await request(app!.getHttpServer())
      .put(endpoint)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .attach('image', animatedWebp, { filename: 'anim.webp', contentType: 'image/webp' })
      .expect(422);

    const corrupt = Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x01, 0x02, 0x03]);
    await request(app!.getHttpServer())
      .put(endpoint)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .attach('image', corrupt, { filename: 'bad.jpg', contentType: 'image/jpeg' })
      .expect(422);

    const tooSmall = await makeImage(500, 300, 'jpeg');
    await request(app!.getHttpServer())
      .put(endpoint)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .attach('image', tooSmall, { filename: 'small.jpg', contentType: 'image/jpeg' })
      .expect(422);

    // Decompression bomb / pixel limit: solid-color 8000x6000 (48M pixels) compressed small
    // enough to pass the 5 MB upload limit, but rejected by sharp input pixel limit.
    const bomb = await sharp({
      create: { width: 8000, height: 6000, channels: 3, background: { r: 0, g: 0, b: 0 } },
    })
      .jpeg({ quality: 1 })
      .toBuffer();
    await request(app!.getHttpServer())
      .put(endpoint)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .attach('image', bomb, { filename: 'bomb.jpg', contentType: 'image/jpeg' })
      .expect(422);

    expect(await imageModel.countDocuments({ program: program._id.toString() })).toBe(0);
  }, 120_000);

  it('enforces institute ownership and returns 404 for another institute program', async () => {
    const program = await seedProgram({
      source: ProgramSource.Institute,
      institute: instituteA._id,
      status: ProgramStatus.Pending,
      isPublished: false,
    });
    const id = program._id.toString();
    const buf = await makeImage(900, 600, 'jpeg');

    await request(app!.getHttpServer())
      .put(`/api/v1/institute/programs/${id}/image`)
      .set('Cookie', instituteCookieB)
      .set('X-Forwarded-For', nextIp())
      .attach('image', buf, { filename: 'x.jpg', contentType: 'image/jpeg' })
      .expect(404);

    await request(app!.getHttpServer())
      .get(`/api/v1/institute/programs/${id}/image`)
      .set('Cookie', instituteCookieB)
      .set('X-Forwarded-For', nextIp())
      .expect(404);

    await request(app!.getHttpServer())
      .delete(`/api/v1/institute/programs/${id}/image`)
      .set('Cookie', instituteCookieB)
      .set('X-Forwarded-For', nextIp())
      .expect(404);
  });

  it('resets approved/rejected institute program to pending on replace/remove; admin replace keeps status', async () => {
    const instituteProgram = await seedProgram({
      source: ProgramSource.Institute,
      institute: instituteA._id,
      status: ProgramStatus.Approved,
      isPublished: true,
    });
    const iId = instituteProgram._id.toString();
    const img = await makeImage(900, 600, 'png');

    const replaceRes = await request(app!.getHttpServer())
      .put(`/api/v1/institute/programs/${iId}/image`)
      .set('Cookie', instituteCookieA)
      .set('X-Forwarded-For', nextIp())
      .attach('image', img, { filename: 'x.png', contentType: 'image/png' })
      .expect(200);
    expect(replaceRes.body.data.status).toBe(ProgramStatus.Pending);
    expect(replaceRes.body.data.isPublished).toBe(false);

    await programModel.findByIdAndUpdate(iId, {
      status: ProgramStatus.Rejected,
      isPublished: false,
    });
    const removeRes = await request(app!.getHttpServer())
      .delete(`/api/v1/institute/programs/${iId}/image`)
      .set('Cookie', instituteCookieA)
      .set('X-Forwarded-For', nextIp())
      .expect(200);
    expect(removeRes.body.data.status).toBe(ProgramStatus.Pending);
    expect(removeRes.body.data.isPublished).toBe(false);

    const adminProgram = await seedProgram({
      source: ProgramSource.Admin,
      status: ProgramStatus.Approved,
      isPublished: true,
    });
    const aId = adminProgram._id.toString();
    const adminRes = await request(app!.getHttpServer())
      .put(`/api/v1/admin/programs/${aId}/image`)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .attach('image', img, { filename: 'x.png', contentType: 'image/png' })
      .expect(200);
    expect(adminRes.body.data.status).toBe(ProgramStatus.Approved);
    expect(adminRes.body.data.isPublished).toBe(true);
  });

  it('serves public image only for visible programs with correct headers; hidden programs return identical 404', async () => {
    const visible = await seedProgram({
      status: ProgramStatus.Approved,
      isPublished: true,
      source: ProgramSource.Admin,
    });
    const img = await makeImage(900, 600, 'jpeg');
    await request(app!.getHttpServer())
      .put(`/api/v1/admin/programs/${visible._id.toString()}/image`)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .attach('image', img, { filename: 'x.jpg', contentType: 'image/jpeg' })
      .expect(200);

    const ok = await request(app!.getHttpServer())
      .get(`/api/v1/programs/${visible.slug}/image`)
      .set('X-Forwarded-For', nextIp())
      .expect(200);
    expect(ok.headers['content-type']).toContain('image/webp');
    expect(ok.headers['x-content-type-options']).toBe('nosniff');
    expect(ok.headers['cache-control']).toBe(CACHE_PUBLIC);
    expect(ok.headers['etag']).toMatch(/^"[a-f0-9]{64}"$/);

    const hiddenCases = [
      await seedProgram({ status: ProgramStatus.Pending, isPublished: false }),
      await seedProgram({ status: ProgramStatus.Rejected, isPublished: false }),
      await seedProgram({ status: ProgramStatus.Approved, isPublished: false }),
      await seedProgram({
        status: ProgramStatus.Approved,
        isPublished: true,
        source: ProgramSource.Institute,
        institute: (await seedInstitute('ineligible@example.com', { status: ApplicationStatus.Pending }))._id,
      }),
    ];

    for (const p of hiddenCases) {
      await imageModel.create({
        program: p._id.toString(),
        contentType: 'image/webp',
        data: Buffer.from('webp'),
        width: 1200,
        height: 750,
        bytes: 4,
        sha256: 'a'.repeat(64),
      });
      const res = await request(app!.getHttpServer())
        .get(`/api/v1/programs/${p.slug}/image`)
        .set('X-Forwarded-For', nextIp())
        .expect(404);
      expect(res.body).toMatchObject({
        success: false,
        statusCode: 404,
        error: 'Not Found',
        message: 'Program not found',
      });
    }

    const missing = await request(app!.getHttpServer())
      .get('/api/v1/programs/no-such-program/image')
      .set('X-Forwarded-For', nextIp())
      .expect(404);
    expect(missing.body).toMatchObject({
      success: false,
      statusCode: 404,
      error: 'Not Found',
      message: 'Program not found',
    });
  });

  it('cascades image deletion on admin and institute program delete', async () => {
    const adminProgram = await seedProgram({ source: ProgramSource.Admin });
    const img = await makeImage(900, 600, 'jpeg');
    await request(app!.getHttpServer())
      .put(`/api/v1/admin/programs/${adminProgram._id.toString()}/image`)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .attach('image', img, { filename: 'x.jpg', contentType: 'image/jpeg' })
      .expect(200);
    expect(await imageModel.countDocuments({ program: adminProgram._id.toString() })).toBe(1);
    await request(app!.getHttpServer())
      .delete(`/api/v1/admin/programs/${adminProgram._id.toString()}`)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .expect(200);
    expect(await imageModel.countDocuments({ program: adminProgram._id.toString() })).toBe(0);

    const instProgram = await seedProgram({
      source: ProgramSource.Institute,
      institute: instituteA._id,
      status: ProgramStatus.Pending,
      isPublished: false,
    });
    await request(app!.getHttpServer())
      .put(`/api/v1/institute/programs/${instProgram._id.toString()}/image`)
      .set('Cookie', instituteCookieA)
      .set('X-Forwarded-For', nextIp())
      .attach('image', img, { filename: 'x.jpg', contentType: 'image/jpeg' })
      .expect(200);
    expect(await imageModel.countDocuments({ program: instProgram._id.toString() })).toBe(1);
    await request(app!.getHttpServer())
      .delete(`/api/v1/institute/programs/${instProgram._id.toString()}`)
      .set('Cookie', instituteCookieA)
      .set('X-Forwarded-For', nextIp())
      .expect(200);
    expect(await imageModel.countDocuments({ program: instProgram._id.toString() })).toBe(0);
  });

  it('returns imageUrl shapes for admin, institute, and public responses', async () => {
    const adminProgram = await seedProgram({ source: ProgramSource.Admin, status: ProgramStatus.Approved, isPublished: true });
    const img = await makeImage(900, 600, 'jpeg');
    await request(app!.getHttpServer())
      .put(`/api/v1/admin/programs/${adminProgram._id.toString()}/image`)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .attach('image', img, { filename: 'x.jpg', contentType: 'image/jpeg' })
      .expect(200);

    const adminDetail = await request(app!.getHttpServer())
      .get(`/api/v1/admin/programs/${adminProgram._id.toString()}`)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .expect(200);
    expect(adminDetail.body.data.imageUrl).toMatch(
      new RegExp(`^/api/v1/admin/programs/${adminProgram._id.toString()}/image\\?v=[a-f0-9]{8}$`),
    );

    const instProgram = await seedProgram({
      source: ProgramSource.Institute,
      institute: instituteA._id,
      status: ProgramStatus.Pending,
      isPublished: false,
    });
    await request(app!.getHttpServer())
      .put(`/api/v1/institute/programs/${instProgram._id.toString()}/image`)
      .set('Cookie', instituteCookieA)
      .set('X-Forwarded-For', nextIp())
      .attach('image', img, { filename: 'x.jpg', contentType: 'image/jpeg' })
      .expect(200);
    const instDetail = await request(app!.getHttpServer())
      .get(`/api/v1/institute/programs/${instProgram._id.toString()}`)
      .set('Cookie', instituteCookieA)
      .set('X-Forwarded-For', nextIp())
      .expect(200);
    expect(instDetail.body.data.imageUrl).toMatch(
      new RegExp(`^/api/v1/institute/programs/${instProgram._id.toString()}/image\\?v=[a-f0-9]{8}$`),
    );

    const publicDetail = await request(app!.getHttpServer())
      .get(`/api/v1/programs/${adminProgram.slug}`)
      .set('X-Forwarded-For', nextIp())
      .expect(200);
    expect(publicDetail.body.data.imageUrl).toMatch(
      new RegExp(`^/api/v1/programs/${encodeURIComponent(adminProgram.slug)}/image\\?v=[a-f0-9]{8}$`),
    );
  });

  it('admin and institute preview endpoints return private no-store and 404 when missing', async () => {
    const adminProgram = await seedProgram({ source: ProgramSource.Admin });
    const img = await makeImage(900, 600, 'jpeg');
    await request(app!.getHttpServer())
      .put(`/api/v1/admin/programs/${adminProgram._id.toString()}/image`)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .attach('image', img, { filename: 'x.jpg', contentType: 'image/jpeg' })
      .expect(200);

    const adminPreview = await request(app!.getHttpServer())
      .get(`/api/v1/admin/programs/${adminProgram._id.toString()}/image`)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .expect(200);
    expect(adminPreview.headers['cache-control']).toBe('private, no-store');
    expect(adminPreview.headers['x-content-type-options']).toBe('nosniff');
    expect(adminPreview.headers['content-type']).toContain('image/webp');
    expect(adminPreview.headers['etag']).toMatch(/^"[a-f0-9]{64}"$/);

    const instProgram = await seedProgram({
      source: ProgramSource.Institute,
      institute: instituteA._id,
      status: ProgramStatus.Pending,
      isPublished: false,
    });
    await request(app!.getHttpServer())
      .put(`/api/v1/institute/programs/${instProgram._id.toString()}/image`)
      .set('Cookie', instituteCookieA)
      .set('X-Forwarded-For', nextIp())
      .attach('image', img, { filename: 'x.jpg', contentType: 'image/jpeg' })
      .expect(200);
    const instPreview = await request(app!.getHttpServer())
      .get(`/api/v1/institute/programs/${instProgram._id.toString()}/image`)
      .set('Cookie', instituteCookieA)
      .set('X-Forwarded-For', nextIp())
      .expect(200);
    expect(instPreview.headers['cache-control']).toBe('private, no-store');

    const noImg = await seedProgram({ source: ProgramSource.Admin });
    await request(app!.getHttpServer())
      .get(`/api/v1/admin/programs/${noImg._id.toString()}/image`)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', nextIp())
      .expect(404);
  });

  it('rate limits repeated image uploads per client IP', async () => {
    const program = await seedProgram({ source: ProgramSource.Admin });
    const img = await makeImage(900, 600, 'jpeg');
    const ip = nextIp();

    for (let attempt = 0; attempt < 20; attempt += 1) {
      const res = await request(app!.getHttpServer())
        .put(`/api/v1/admin/programs/${program._id.toString()}/image`)
        .set('Cookie', adminCookie)
        .set('X-Forwarded-For', ip)
        .attach('image', img, { filename: 'x.jpg', contentType: 'image/jpeg' });
      expect(res.status).toBe(200);
    }

    const throttled = await request(app!.getHttpServer())
      .put(`/api/v1/admin/programs/${program._id.toString()}/image`)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', ip)
      .attach('image', img, { filename: 'x.jpg', contentType: 'image/jpeg' });
    expect(throttled.status).toBe(429);
  }, 30_000);
});