import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * Reusable guard for every admin route and for `auth/me` and
 * `auth/change-password`. It relies on `JwtStrategy`, which validates the
 * cookie, loads the admin and checks `isActive` plus `tokenVersion`.
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}
