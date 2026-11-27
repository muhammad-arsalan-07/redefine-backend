/** Eight hours, matching the JWT lifetime from blueprint section 6.5. */
export const AUTH_COOKIE_MAX_AGE_MS = 8 * 60 * 60 * 1000;

export const JWT_ALGORITHM = 'HS256' as const;

export const DEFAULT_JWT_EXPIRES_IN = '8h';

export const GENERIC_LOGIN_ERROR = 'Invalid email or password';
export const LOCKED_LOGIN_ERROR =
  'Account temporarily locked. Try again later.';

/**
 * A valid argon2id hash of a throw-away value. Verifying against it when the
 * e-mail is unknown keeps login timing similar to a real password check.
 */
export const DUMMY_PASSWORD_HASH =
  '$argon2id$v=19$m=65536,t=3,p=4$BUXX9rFZYNWSgNCFc7gv6g$ihiJICU876NeHDN//P1qOpoBCCjn3md5qwtq8LVmtFQ';
