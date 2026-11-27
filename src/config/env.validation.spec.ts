import { validateEnv } from './env.validation.js';

const VALID_SECRET = 'a'.repeat(32);
const VALID_INSTITUTE_SECRET = 'b'.repeat(32);
const VALID_DATABASE_URL = 'mysql://user:pass@127.0.0.1:3309/redefine_dev';

describe('validateEnv', () => {
  it('accepts a complete non-test environment', () => {
    const result = validateEnv({
      NODE_ENV: 'production',
      PORT: '4000',
      DATABASE_URL: VALID_DATABASE_URL,
      JWT_SECRET: VALID_SECRET,
      INSTITUTE_JWT_SECRET: VALID_INSTITUTE_SECRET,
      FRONTEND_ORIGINS: 'https://example.com, https://www.example.com',
      COOKIE_SECURE: 'true',
      COOKIE_NAME: 'rd_admin_token',
      TRUST_PROXY_HOPS: '1',
    });

    expect(result.NODE_ENV).toBe('production');
    expect(result.PORT).toBe(4000);
    expect(result.DATABASE_URL).toBe(VALID_DATABASE_URL);
    expect(result.JWT_SECRET).toBe(VALID_SECRET);
    expect(result.INSTITUTE_JWT_SECRET).toBe(VALID_INSTITUTE_SECRET);
    expect(result.COOKIE_SECURE).toBe(true);
    expect(result.TRUST_PROXY_HOPS).toBe(1);
  });

  it('ignores unrelated unknown variables', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'development',
        DATABASE_URL: VALID_DATABASE_URL,
        LEGACY_FLAG: 'yes',
        JWT_SECRET: VALID_SECRET,
        INSTITUTE_JWT_SECRET: VALID_INSTITUTE_SECRET,
        FRONTEND_ORIGINS: 'http://localhost:3000',
      }),
    ).not.toThrow();
  });

  it('relaxes secrets and database requirements for tests', () => {
    const result = validateEnv({ NODE_ENV: 'test' });

    expect(result.NODE_ENV).toBe('test');
    expect(result.JWT_SECRET).toEqual(expect.any(String));
    expect((result.JWT_SECRET as string).length).toBeGreaterThanOrEqual(32);
    expect(result.INSTITUTE_JWT_SECRET).toEqual(expect.any(String));
    expect((result.INSTITUTE_JWT_SECRET as string).length).toBeGreaterThanOrEqual(
      32,
    );
    expect(result.INSTITUTE_JWT_SECRET).not.toBe(result.JWT_SECRET);
    expect(result.DATABASE_URL).toBeUndefined();
    expect(result.FRONTEND_ORIGINS).toBe('http://localhost:3000');
  });

  it('rejects a JWT secret shorter than 32 characters', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'development',
        DATABASE_URL: VALID_DATABASE_URL,
        JWT_SECRET: 'too-short',
        INSTITUTE_JWT_SECRET: VALID_INSTITUTE_SECRET,
        FRONTEND_ORIGINS: 'http://localhost:3000',
      }),
    ).toThrow(/JWT_SECRET/);
  });

  it('rejects an institute JWT secret shorter than 32 characters', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'development',
        DATABASE_URL: VALID_DATABASE_URL,
        JWT_SECRET: VALID_SECRET,
        INSTITUTE_JWT_SECRET: 'too-short',
        FRONTEND_ORIGINS: 'http://localhost:3000',
      }),
    ).toThrow(/INSTITUTE_JWT_SECRET/);
  });

  it('rejects identical admin and institute JWT secrets', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'test',
        JWT_SECRET: VALID_SECRET,
        INSTITUTE_JWT_SECRET: VALID_SECRET,
      }),
    ).toThrow(/INSTITUTE_JWT_SECRET.*different/);
  });

  it('rejects a missing SQL database URL outside tests', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'development',
        JWT_SECRET: VALID_SECRET,
        INSTITUTE_JWT_SECRET: VALID_INSTITUTE_SECRET,
        FRONTEND_ORIGINS: 'http://localhost:3000',
      }),
    ).toThrow(/DATABASE_URL/);
  });

  it('rejects wildcard or malformed CORS origins', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'development',
        DATABASE_URL: VALID_DATABASE_URL,
        JWT_SECRET: VALID_SECRET,
        INSTITUTE_JWT_SECRET: VALID_INSTITUTE_SECRET,
        FRONTEND_ORIGINS: '*',
      }),
    ).toThrow(/FRONTEND_ORIGINS/);
  });

  it('rejects origins with a path or trailing slash', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'development',
        DATABASE_URL: VALID_DATABASE_URL,
        JWT_SECRET: VALID_SECRET,
        INSTITUTE_JWT_SECRET: VALID_INSTITUTE_SECRET,
        FRONTEND_ORIGINS: 'https://example.com/',
      }),
    ).toThrow(/FRONTEND_ORIGINS/);
  });
});
