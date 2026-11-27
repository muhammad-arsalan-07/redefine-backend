import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AdminsService } from '../admin/admins.service.js';
import type { Admin as AdminRecord } from '../generated/prisma/client.js';
import { AuthService } from './auth.service.js';
import type { ChangePasswordDto } from './dto/change-password.dto.js';
import type { LoginDto } from './dto/login.dto.js';
import { hashPassword } from './password-policy.js';

describe('AuthService', () => {
  let passwordHash: string;

  let adminsService: {
    findByEmailWithPassword: ReturnType<typeof vi.fn>;
    findByIdWithPassword: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
    recordFailedLogin: ReturnType<typeof vi.fn>;
    clearExpiredLock: ReturnType<typeof vi.fn>;
    recordSuccessfulLogin: ReturnType<typeof vi.fn>;
    changePassword: ReturnType<typeof vi.fn>;
  };
  let jwtService: { signAsync: ReturnType<typeof vi.fn> };
  let authService: AuthService;

  beforeAll(async () => {
    adminsService = {
      findByEmailWithPassword: vi.fn(),
      findByIdWithPassword: vi.fn(),
      findById: vi.fn(),
      recordFailedLogin: vi.fn(),
      clearExpiredLock: vi.fn(),
      recordSuccessfulLogin: vi.fn(),
      changePassword: vi.fn(),
    };

    jwtService = {
      signAsync: vi.fn().mockResolvedValue('signed-token'),
    };

    passwordHash = await hashPassword('CorrectHorse9!');

    const configService = {
      get: vi.fn((key: string) => (key === 'jwt.expiresIn' ? '8h' : undefined)),
    };

    authService = new AuthService(
      adminsService as unknown as AdminsService,
      jwtService as unknown as JwtService,
      configService as unknown as ConfigService,
    );
  });

  beforeEach(() => {
    vi.clearAllMocks();
    jwtService.signAsync.mockResolvedValue('signed-token');
    adminsService.recordSuccessfulLogin.mockImplementation(async (admin) => admin);
    adminsService.clearExpiredLock.mockImplementation(async (admin) => admin);
  });

  function makeAdmin(overrides: Record<string, unknown> = {}): AdminRecord {
    const admin = {
      id: 42,
      email: 'admin@example.com',
      name: 'Test Admin',
      passwordHash,
      isActive: true,
      tokenVersion: 0,
      failedLoginAttempts: 0,
      lockUntil: undefined,
      lastLoginAt: undefined,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      ...overrides,
    };

    return admin as unknown as AdminRecord;
  }

  it('returns the token and admin summary for a valid login', async () => {
    adminsService.findByEmailWithPassword.mockResolvedValue(
      makeAdmin({ isActive: true }),
    );

    const result = await authService.login({
      email: 'admin@example.com',
      password: 'CorrectHorse9!',
    } as LoginDto);

    expect(result.admin).toEqual({
      id: '42',
      name: 'Test Admin',
      email: 'admin@example.com',
    });
    expect(result.token).toBe('signed-token');
    expect(adminsService.recordSuccessfulLogin).toHaveBeenCalledTimes(1);
    expect(jwtService.signAsync).toHaveBeenCalledWith(
      { sub: '42', tv: 0 },
      { algorithm: 'HS256', expiresIn: '8h' },
    );
  });

  it('throws the generic error and uses a dummy hash for unknown e-mails', async () => {
    adminsService.findByEmailWithPassword.mockResolvedValue(null);

    await expect(
      authService.login({
        email: 'ghost@example.com',
        password: 'Whatever123!',
      } as LoginDto),
    ).rejects.toThrow('Invalid email or password');

    expect(adminsService.recordFailedLogin).not.toHaveBeenCalled();
  });

  it('throws the locked error while the lock is in the future', async () => {
    adminsService.findByEmailWithPassword.mockResolvedValue(
      makeAdmin({ lockUntil: new Date(Date.now() + 60_000) }),
    );

    await expect(
      authService.login({
        email: 'admin@example.com',
        password: 'CorrectHorse9!',
      } as LoginDto),
    ).rejects.toThrow('Account temporarily locked. Try again later.');
  });

  it('increments the failure counter on a wrong password', async () => {
    adminsService.findByEmailWithPassword.mockResolvedValue(
      makeAdmin({ isActive: true }),
    );

    await expect(
      authService.login({
        email: 'admin@example.com',
        password: 'WrongPassword9!',
      } as LoginDto),
    ).rejects.toThrow('Invalid email or password');

    expect(adminsService.recordFailedLogin).toHaveBeenCalledTimes(1);
  });

  it('does not reset the counters for an inactive admin', async () => {
    adminsService.findByEmailWithPassword.mockResolvedValue(
      makeAdmin({ isActive: false }),
    );

    await expect(
      authService.login({
        email: 'admin@example.com',
        password: 'CorrectHorse9!',
      } as LoginDto),
    ).rejects.toThrow('Invalid email or password');

    expect(adminsService.recordSuccessfulLogin).not.toHaveBeenCalled();
  });

  it('rejects a change of password with a wrong current password', async () => {
    adminsService.findByIdWithPassword.mockResolvedValue(makeAdmin());

    const dto = {
      currentPassword: 'WrongCurrent9!',
      newPassword: 'NewStrongPass!23',
    } as ChangePasswordDto;

    await expect(authService.changePassword('42', dto)).rejects.toThrow(
      'Current password is incorrect',
    );

    expect(adminsService.changePassword).not.toHaveBeenCalled();
  });

  it('rejects a new password equal to the current password', async () => {
    adminsService.findByIdWithPassword.mockResolvedValue(makeAdmin());

    const dto = {
      currentPassword: 'CorrectHorse9!',
      newPassword: 'CorrectHorse9!',
    } as ChangePasswordDto;

    await expect(authService.changePassword('42', dto)).rejects.toThrow(
      'New password must be different from the current password',
    );

    expect(adminsService.changePassword).not.toHaveBeenCalled();
  });

  it('rejects a weak new password', async () => {
    adminsService.findByIdWithPassword.mockResolvedValue(makeAdmin());

    const dto = {
      currentPassword: 'CorrectHorse9!',
      newPassword: 'short',
    } as ChangePasswordDto;

    await expect(authService.changePassword('42', dto)).rejects.toThrow(
      'New password does not meet the password policy',
    );

    expect(adminsService.changePassword).not.toHaveBeenCalled();
  });

  it('hashes the new password and revokes old tokens on success', async () => {
    const updatedAdmin = makeAdmin({ tokenVersion: 1 });
    adminsService.findByIdWithPassword.mockResolvedValue(makeAdmin());
    adminsService.changePassword.mockResolvedValue(updatedAdmin);

    const dto = {
      currentPassword: 'CorrectHorse9!',
      newPassword: 'NewStrongPass!23',
    } as ChangePasswordDto;

    const token = await authService.changePassword('42', dto);

    expect(token).toBe('signed-token');
    expect(adminsService.changePassword).toHaveBeenCalledTimes(1);
    expect(jwtService.signAsync).toHaveBeenCalledWith(
      { sub: '42', tv: 1 },
      { algorithm: 'HS256', expiresIn: '8h' },
    );
  });
});
