import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OriginGuard } from './origin.guard.js';

function createContext(
  method: string,
  path: string,
  origin?: string,
): ExecutionContext {
  const request = {
    method,
    originalUrl: path,
    url: path,
    headers: origin === undefined ? {} : { origin },
  };

  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

function createConfigService(origins: string[]): ConfigService {
  return {
    get: (key: string) => (key === 'cors.origins' ? origins : undefined),
  } as unknown as ConfigService;
}

describe('OriginGuard', () => {
  const ALLOWED_ORIGINS = ['http://localhost:3000'];

  it('allows a state-changing request from an allowed origin', () => {
    const guard = new OriginGuard(createConfigService(ALLOWED_ORIGINS));

    expect(
      guard.canActivate(
        createContext('POST', '/api/v1/auth/login', 'http://localhost:3000'),
      ),
    ).toBe(true);
  });

  it('rejects a state-changing request from a disallowed origin', () => {
    const guard = new OriginGuard(createConfigService(ALLOWED_ORIGINS));

    expect(() =>
      guard.canActivate(
        createContext('POST', '/api/v1/auth/login', 'https://evil.example'),
      ),
    ).toThrow(ForbiddenException);
  });

  it('rejects a state-changing institute auth request from a disallowed origin', () => {
    const guard = new OriginGuard(createConfigService(ALLOWED_ORIGINS));

    expect(() =>
      guard.canActivate(
        createContext(
          'POST',
          '/api/v1/institute/auth/login',
          'https://evil.example',
        ),
      ),
    ).toThrow(ForbiddenException);
  });

  it('allows a state-changing institute auth request from an allowed origin', () => {
    const guard = new OriginGuard(createConfigService(ALLOWED_ORIGINS));

    expect(
      guard.canActivate(
        createContext(
          'POST',
          '/api/v1/institute/auth/change-password',
          'http://localhost:3000',
        ),
      ),
    ).toBe(true);
  });

  it('allows state-changing requests without an Origin header', () => {
    const guard = new OriginGuard(createConfigService(ALLOWED_ORIGINS));

    expect(guard.canActivate(createContext('POST', '/api/v1/auth/login'))).toBe(
      true,
    );
  });

  it('allows safe (GET) requests from any origin', () => {
    const guard = new OriginGuard(createConfigService(ALLOWED_ORIGINS));

    expect(
      guard.canActivate(
        createContext('GET', '/api/v1/auth/me', 'https://evil.example'),
      ),
    ).toBe(true);
  });

  it('allows state-changing requests outside the auth/admin paths', () => {
    const guard = new OriginGuard(createConfigService(ALLOWED_ORIGINS));

    expect(
      guard.canActivate(
        createContext(
          'POST',
          '/api/v1/contact-messages',
          'https://evil.example',
        ),
      ),
    ).toBe(true);
  });
});
