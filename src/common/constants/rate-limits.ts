/**
 * Named rate limits from blueprint section 7.2. These can be passed directly
 * to `@Throttle()` on a route, for example:
 *
 * `@Throttle({ form: RATE_LIMITS.form })`
 */
export const RATE_LIMITS = {
  default: { ttl: 15 * 60 * 1000, limit: 100 },
  form: { ttl: 60 * 60 * 1000, limit: 5 },
  login: { ttl: 15 * 60 * 1000, limit: 5 },
  admin: { ttl: 60 * 1000, limit: 120 },
  upload: { ttl: 60 * 60 * 1000, limit: 20 },
} as const;
