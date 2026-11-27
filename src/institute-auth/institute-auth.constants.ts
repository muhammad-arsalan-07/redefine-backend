/** Eight hours, matching the institute session lifetime. */
export const INSTITUTE_AUTH_COOKIE_MAX_AGE_MS = 8 * 60 * 60 * 1000;

export const INSTITUTE_AUTH_COOKIE_NAME = 'rd_institute_token';
export const INSTITUTE_JWT_ALGORITHM = 'HS256' as const;
export const DEFAULT_INSTITUTE_JWT_EXPIRES_IN = '8h';
export const INSTITUTE_ROLE = 'institute';
export const INSTITUTE_JWT_SERVICE = Symbol('INSTITUTE_JWT_SERVICE');

export const INSTITUTE_PASSWORD_MIN_LENGTH = 8;
export const INSTITUTE_PASSWORD_MAX_LENGTH = 128;

export const GENERIC_INSTITUTE_LOGIN_ERROR = 'Invalid email or password';
export const LOCKED_INSTITUTE_LOGIN_ERROR =
  'Account temporarily locked. Try again later.';
export const PENDING_APPROVAL_ERROR = 'Your application is pending approval';
export const NOT_APPROVED_ERROR = 'Your application was not approved';
export const SUSPENDED_ERROR = 'Your account is suspended';
export const MUST_CHANGE_PASSWORD_ERROR =
  'You must change your password before continuing';

export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

/**
 * A valid argon2id hash of a throw-away value. Verifying against it when the
 * e-mail or stored hash is unknown keeps login timing similar to a real check.
 */
export const DUMMY_PASSWORD_HASH =
  '$argon2id$v=19$m=65536,t=3,p=4$BUXX9rFZYNWSgNCFc7gv6g$ihiJICU876NeHDN//P1qOpoBCCjn3md5qwtq8LVmtFQ';

/**
 * Routes that remain reachable while an institute must change its password.
 * Paths are relative to the global `/api/v1` prefix and are matched exactly so
 * a suffixed route cannot bypass the password-change block.
 */
export const MUST_CHANGE_PASSWORD_ALLOWED_PATHS = [
  '/institute/auth/me',
  '/institute/auth/logout',
  '/institute/auth/change-password',
] as const;
