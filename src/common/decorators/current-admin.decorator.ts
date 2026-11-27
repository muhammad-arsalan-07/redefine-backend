import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

/**
 * Shape attached to the request by `JwtStrategy` after a valid cookie has
 * been verified and the admin has been loaded.
 */
export interface CurrentAdminUser {
  id: string;
  email: string;
  name: string;
  tokenVersion: number;
  lastLoginAt?: Date;
}

interface RequestWithAdmin {
  user?: CurrentAdminUser;
}

/**
 * Parameter decorator for admin-authenticated routes. `JwtAuthGuard` must run
 * before it; the `@nestjs/passport` guard stores the strategy result on
 * `request.user`.
 */
export const CurrentAdmin = createParamDecorator(
  (data: keyof CurrentAdminUser | undefined, context: ExecutionContext) => {
    const request = context.switchToHttp().getRequest<RequestWithAdmin>();
    const admin = request.user;

    if (!admin) {
      return undefined;
    }

    return data ? admin[data] : admin;
  },
);
