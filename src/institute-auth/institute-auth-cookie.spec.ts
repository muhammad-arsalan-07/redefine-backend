import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import {
  INSTITUTE_AUTH_COOKIE_MAX_AGE_MS,
  INSTITUTE_AUTH_COOKIE_NAME,
} from './institute-auth.constants.js';
import {
  clearInstituteAuthCookie,
  setInstituteAuthCookie,
} from './institute-auth-cookie.js';

function createConfigService(secure: boolean): ConfigService {
  return {
    get: (key: string) => (key === 'cookie.secure' ? secure : undefined),
  } as unknown as ConfigService;
}

function createResponse(): Response & {
  cookie: ReturnType<typeof vi.fn>;
  clearCookie: ReturnType<typeof vi.fn>;
} {
  return {
    cookie: vi.fn(),
    clearCookie: vi.fn(),
  } as unknown as Response & {
    cookie: ReturnType<typeof vi.fn>;
    clearCookie: ReturnType<typeof vi.fn>;
  };
}

describe('institute auth cookies', () => {
  it('sets the isolated cookie with the required flags when COOKIE_SECURE is false', () => {
    const response = createResponse();

    setInstituteAuthCookie(response, 'token', createConfigService(false));

    expect(response.cookie).toHaveBeenCalledWith(
      INSTITUTE_AUTH_COOKIE_NAME,
      'token',
      {
        httpOnly: true,
        secure: false,
        sameSite: 'lax',
        path: '/',
        maxAge: INSTITUTE_AUTH_COOKIE_MAX_AGE_MS,
      },
    );
  });

  it('marks the cookie Secure when COOKIE_SECURE is true', () => {
    const response = createResponse();

    setInstituteAuthCookie(response, 'token', createConfigService(true));

    expect(response.cookie).toHaveBeenCalledWith(
      INSTITUTE_AUTH_COOKIE_NAME,
      'token',
      expect.objectContaining({ secure: true }),
    );
  });

  it('clears the isolated cookie with the same flags', () => {
    const response = createResponse();

    clearInstituteAuthCookie(response, createConfigService(true));

    expect(response.clearCookie).toHaveBeenCalledWith(
      INSTITUTE_AUTH_COOKIE_NAME,
      {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/',
      },
    );
  });
});
