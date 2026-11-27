import type { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import { AUTH_COOKIE_MAX_AGE_MS } from './auth.constants.js';

function getCookieName(configService: ConfigService): string {
  return configService.get<string>('cookie.name') ?? 'rd_admin_token';
}

function isSecure(configService: ConfigService): boolean {
  return configService.get<boolean>('cookie.secure') ?? false;
}

export function setAuthCookie(
  response: Response,
  token: string,
  configService: ConfigService,
): void {
  response.cookie(getCookieName(configService), token, {
    httpOnly: true,
    secure: isSecure(configService),
    sameSite: 'lax',
    path: '/',
    maxAge: AUTH_COOKIE_MAX_AGE_MS,
  });
}

export function clearAuthCookie(
  response: Response,
  configService: ConfigService,
): void {
  response.clearCookie(getCookieName(configService), {
    httpOnly: true,
    secure: isSecure(configService),
    sameSite: 'lax',
    path: '/',
  });
}
