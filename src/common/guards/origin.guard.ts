import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';

const STATE_CHANGING_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);
const PROTECTED_PREFIXES = [
  '/api/v1/auth',
  '/api/v1/admin',
  '/api/v1/institute',
];

/**
 * CSRF defence-in-depth for auth, institute auth and admin routes. SameSite=Lax already
 * prevents most cross-site state-changing requests; this guard additionally
 * rejects a request whose Origin header is present but not in the configured
 * frontend allow-list.
 */
@Injectable()
export class OriginGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const method = request.method.toUpperCase();

    if (!STATE_CHANGING_METHODS.has(method)) {
      return true;
    }

    const path = (request.originalUrl ?? request.url ?? '').split('?')[0];
    if (!PROTECTED_PREFIXES.some((prefix) => path.startsWith(prefix))) {
      return true;
    }

    const origin = request.headers.origin;
    if (!origin) {
      return true;
    }

    const allowedOrigins =
      this.configService.get<string[]>('cors.origins') ?? [];

    if (allowedOrigins.includes(origin)) {
      return true;
    }

    throw new ForbiddenException('Origin not allowed');
  }
}
