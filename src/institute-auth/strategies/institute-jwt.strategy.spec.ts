import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApplicationStatus } from '../../common/constants/status.js';
import type { InstituteApplication as SqlInstituteApplication } from '../../generated/prisma/client.js';
import { InstituteApplicationsService } from '../../institute-applications/institute-applications.service.js';
import { INSTITUTE_ROLE } from '../institute-auth.constants.js';
import { InstituteJwtStrategy } from './institute-jwt.strategy.js';

const SQL_INSTITUTE_ID = 507;
const LAST_LOGIN_AT = new Date('2026-01-02T03:04:05.000Z');

function createStrategy(findByIdForAuth: ReturnType<typeof vi.fn>) {
  const configService = {
    getOrThrow: vi.fn().mockReturnValue('a'.repeat(32)),
  } as unknown as ConfigService;
  const applicationsService = {
    findByIdForAuth,
  } as unknown as InstituteApplicationsService;

  return new InstituteJwtStrategy(configService, applicationsService);
}

function createInstitute(
  overrides: Partial<SqlInstituteApplication> = {},
): SqlInstituteApplication {
  return {
    id: SQL_INSTITUTE_ID,
    companyName: 'Approved Industries Ltd',
    companyNameKey: 'approved industries ltd',
    contactPersonName: 'Institute Contact',
    email: 'institute@example.com',
    phone: '+92 21 00000000',
    industry: 'Manufacturing',
    requirements:
      'We need leadership training for 200 staff across multiple departments.',
    message: null,
    consentAccepted: true,
    status: ApplicationStatus.Approved,
    adminNotes: null,
    statusUpdatedAt: null,
    statusUpdatedById: null,
    passwordHash: 'argon2id-hash',
    isActive: true,
    mustChangePassword: false,
    tokenVersion: 2,
    failedLoginAttempts: 0,
    lockUntil: null,
    lastLoginAt: LAST_LOGIN_AT,
    approvedAt: null,
    approvedById: null,
    reviewNote: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

describe('InstituteJwtStrategy', () => {
  it('rejects a payload without the institute role', async () => {
    const findByIdForAuth = vi.fn();
    const strategy = createStrategy(findByIdForAuth);

    await expect(
      strategy.validate({ sub: 'id', tv: 2, role: 'admin' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(findByIdForAuth).not.toHaveBeenCalled();
  });

  it('loads the SQL institute and returns the authenticated user', async () => {
    const findByIdForAuth = vi
      .fn()
      .mockResolvedValue(createInstitute({ lastLoginAt: LAST_LOGIN_AT }));
    const strategy = createStrategy(findByIdForAuth);

    await expect(
      strategy.validate({
        sub: String(SQL_INSTITUTE_ID),
        tv: 2,
        role: INSTITUTE_ROLE,
      }),
    ).resolves.toMatchObject({
      id: String(SQL_INSTITUTE_ID),
      companyName: 'Approved Industries Ltd',
      email: 'institute@example.com',
      status: ApplicationStatus.Approved,
      mustChangePassword: false,
      tokenVersion: 2,
      lastLoginAt: LAST_LOGIN_AT,
    });
    expect(findByIdForAuth).toHaveBeenCalledWith(String(SQL_INSTITUTE_ID));
  });

  it.each([
    { label: 'missing institute', institute: null, tokenVersion: 2 },
    {
      label: 'pending institute',
      institute: createInstitute({ status: ApplicationStatus.Pending }),
      tokenVersion: 2,
    },
    {
      label: 'inactive institute',
      institute: createInstitute({ isActive: false }),
      tokenVersion: 2,
    },
    {
      label: 'stale token version',
      institute: createInstitute({ tokenVersion: 3 }),
      tokenVersion: 2,
    },
  ])(
    'rejects a $label',
    async ({
      institute,
      tokenVersion,
    }: {
      institute: SqlInstituteApplication | null;
      tokenVersion: number;
    }) => {
      const strategy = createStrategy(vi.fn().mockResolvedValue(institute));

      await expect(
        strategy.validate({
          sub: String(SQL_INSTITUTE_ID),
          tv: tokenVersion,
          role: INSTITUTE_ROLE,
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    },
  );
});
