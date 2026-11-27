import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import type { Request } from 'express';
import { Strategy } from 'passport-jwt';
import { AdminsService } from '../../admin/admins.service.js';
import type { CurrentAdminUser } from '../../common/decorators/current-admin.decorator.js';

export interface JwtPayload {
  sub: string;
  tv: number;
  iat?: number;
  exp?: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  private readonly adminsService: AdminsService;

  constructor(configService: ConfigService, adminsService: AdminsService) {
    const cookieName =
      configService.get<string>('cookie.name') ?? 'rd_admin_token';

    super({
      jwtFromRequest: (request: Request): string | null => {
        const cookies = request?.cookies as Record<string, string> | undefined;
        return cookies?.[cookieName] ?? null;
      },
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('jwt.secret'),
      algorithms: ['HS256'],
    });

    this.adminsService = adminsService;
  }

  async validate(payload: JwtPayload): Promise<CurrentAdminUser> {
    if (typeof payload.sub !== 'string' || typeof payload.tv !== 'number') {
      throw new UnauthorizedException();
    }

    const admin = await this.adminsService.findById(payload.sub);

    if (!admin || !admin.isActive || admin.tokenVersion !== payload.tv) {
      throw new UnauthorizedException();
    }

    return {
      id: String(admin.id),
      email: admin.email,
      name: admin.name,
      tokenVersion: admin.tokenVersion,
      lastLoginAt: admin.lastLoginAt ?? undefined,
    };
  }
}
