import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { ApplicationStatus } from '../constants/status.js';

/**
 * Shape attached to the request by `InstituteJwtStrategy` after a valid
 * institute cookie has been verified and the institute has been loaded.
 */
export interface CurrentInstituteUser {
  id: string;
  companyName: string;
  email: string;
  status: ApplicationStatus;
  mustChangePassword: boolean;
  tokenVersion: number;
  lastLoginAt?: Date;
}

interface RequestWithInstitute {
  user?: CurrentInstituteUser;
}

/**
 * Parameter decorator for institute-authenticated routes. The
 * `InstituteJwtAuthGuard` must run before it.
 */
export const CurrentInstitute = createParamDecorator(
  (data: keyof CurrentInstituteUser | undefined, context: ExecutionContext) => {
    const request = context
      .switchToHttp()
      .getRequest<RequestWithInstitute>();
    const institute = request.user;

    if (!institute) {
      return undefined;
    }

    return data ? institute[data] : institute;
  },
);
