import {
  ForbiddenException,
  Injectable,
  type ExecutionContext,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { Request } from 'express';
import type { CurrentInstituteUser } from '../../common/decorators/current-institute.decorator.js';
import {
  MUST_CHANGE_PASSWORD_ALLOWED_PATHS,
  MUST_CHANGE_PASSWORD_ERROR,
} from '../institute-auth.constants.js';

interface RequestWithInstitute extends Request {
  user?: CurrentInstituteUser;
}

/** Kept in sync with `configureApp()`'s global prefix. */
const GLOBAL_API_PREFIX = '/api/v1';

/**
 * Authenticates every institute route with the isolated `institute-jwt`
 * strategy and loads the current institute on each request. A pending password
 * change blocks all institute routes except `me`, `logout` and
 * `change-password`.
 */
@Injectable()
export class InstituteJwtAuthGuard extends AuthGuard('institute-jwt') {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const authenticated = (await super.canActivate(context)) as boolean;

    if (!authenticated) {
      return false;
    }

    const request = context.switchToHttp().getRequest<RequestWithInstitute>();

    if (
      request.user?.mustChangePassword === true &&
      !this.isPasswordChangeRoute(request)
    ) {
      throw new ForbiddenException(MUST_CHANGE_PASSWORD_ERROR);
    }

    return true;
  }

  private isPasswordChangeRoute(request: Request): boolean {
    const path = (request.originalUrl ?? request.url ?? '').split('?')[0] ?? '';
    const routePath = path.startsWith(GLOBAL_API_PREFIX)
      ? path.slice(GLOBAL_API_PREFIX.length)
      : path;

    return (MUST_CHANGE_PASSWORD_ALLOWED_PATHS as readonly string[]).includes(
      routePath,
    );
  }
}
