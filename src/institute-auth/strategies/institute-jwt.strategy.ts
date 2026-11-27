import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import type { Request } from 'express';
import { Strategy } from 'passport-jwt';
import { ApplicationStatus } from '../../common/constants/status.js';
import type { CurrentInstituteUser } from '../../common/decorators/current-institute.decorator.js';
import { InstituteApplicationsService } from '../../institute-applications/institute-applications.service.js';
import {
  INSTITUTE_AUTH_COOKIE_NAME,
  INSTITUTE_JWT_ALGORITHM,
  INSTITUTE_ROLE,
} from '../institute-auth.constants.js';

export interface InstituteJwtPayload {
  sub: string;
  tv: number;
  role: string;
  iat?: number;
  exp?: number;
}

@Injectable()
export class InstituteJwtStrategy extends PassportStrategy(
  Strategy,
  'institute-jwt',
) {
  constructor(
    configService: ConfigService,
    private readonly instituteApplicationsService: InstituteApplicationsService,
  ) {
    super({
      jwtFromRequest: (request: Request): string | null => {
        const cookies = request?.cookies as Record<string, string> | undefined;
        return cookies?.[INSTITUTE_AUTH_COOKIE_NAME] ?? null;
      },
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('instituteJwt.secret'),
      algorithms: [INSTITUTE_JWT_ALGORITHM],
    });
  }

  async validate(payload: InstituteJwtPayload): Promise<CurrentInstituteUser> {
    if (
      typeof payload.sub !== 'string' ||
      typeof payload.tv !== 'number' ||
      payload.role !== INSTITUTE_ROLE
    ) {
      throw new UnauthorizedException();
    }

    const institute =
      await this.instituteApplicationsService.findByIdForAuth(payload.sub);

    if (
      !institute ||
      institute.status !== ApplicationStatus.Approved ||
      !institute.isActive ||
      institute.tokenVersion !== payload.tv
    ) {
      throw new UnauthorizedException();
    }

    return {
      id: String(institute.id),
      companyName: institute.companyName,
      email: institute.email,
      status: institute.status as ApplicationStatus,
      mustChangePassword: institute.mustChangePassword === true,
      tokenVersion: institute.tokenVersion,
      lastLoginAt: institute.lastLoginAt ?? undefined,
    };
  }
}
