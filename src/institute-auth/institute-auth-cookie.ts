import type { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import {
  INSTITUTE_AUTH_COOKIE_MAX_AGE_MS,
  INSTITUTE_AUTH_COOKIE_NAME,
} from './institute-auth.constants.js';

function isSecure(configService: ConfigService): boolean {
  return configService.get<boolean>('cookie.secure') ?? false;
}

export function setInstituteAuthCookie(
  response: Response,
  token: string,
  configService: ConfigService,
): void {
  response.cookie(INSTITUTE_AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isSecure(configService),
    sameSite: 'lax',
    path: '/',
    maxAge: INSTITUTE_AUTH_COOKIE_MAX_AGE_MS,
  });
}

export function clearInstituteAuthCookie(
  response: Response,
  configService: ConfigService,
): void {
  response.clearCookie(INSTITUTE_AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: isSecure(configService),
    sameSite: 'lax',
    path: '/',
  });
}
