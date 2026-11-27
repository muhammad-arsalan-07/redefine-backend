import Joi from 'joi';

const TEST_JWT_SECRET = 'test-only-jwt-secret-at-least-32-chars';
const TEST_INSTITUTE_JWT_SECRET =
  'test-only-institute-jwt-secret-at-least-32-chars';

const validateFrontendOrigins: Joi.CustomValidator<string, string> = (
  value,
  helpers,
) => {
  const origins = value
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  if (origins.length === 0) {
    return helpers.error('string.empty');
  }

  for (const origin of origins) {
    try {
      const url = new URL(origin);
      const isHttp = url.protocol === 'http:' || url.protocol === 'https:';
      if (!isHttp || url.origin !== origin) {
        return helpers.error('any.invalid');
      }
    } catch {
      return helpers.error('any.invalid');
    }
  }

  return value;
};

const envSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),

  PORT: Joi.number().integer().min(1).max(65535).default(4000),

  // SQL is the only runtime source of truth. Test harnesses inject a generated
  // local database URL before the application module is loaded.
  DATABASE_URL: Joi.when('NODE_ENV', {
    is: 'test',
    // oxlint-disable-next-line unicorn/no-thenable
    then: Joi.string().pattern(/^mysql:\/\//).allow('').optional(),
    otherwise: Joi.string().pattern(/^mysql:\/\//).required(),
  }),
  SHADOW_DATABASE_URL: Joi.string()
    .pattern(/^mysql:\/\//)
    .allow('')
    .optional(),
  DATABASE_POOL_CONNECTION_LIMIT: Joi.number()
    .integer()
    .min(1)
    .max(50)
    .default(5),
  DATABASE_POOL_ACQUIRE_TIMEOUT_MS: Joi.number()
    .integer()
    .min(100)
    .max(60_000)
    .default(10_000),
  DATABASE_POOL_IDLE_TIMEOUT_MS: Joi.number()
    .integer()
    .min(0)
    .max(600_000)
    .default(60_000),
  TEST_DATABASE_ADMIN_URL: Joi.string()
    .pattern(/^mysql:\/\//)
    .allow('')
    .optional(),
  TEST_MARIADB_1011_ADMIN_URL: Joi.string()
    .pattern(/^mysql:\/\//)
    .allow('')
    .optional(),
  TEST_MARIADB_114_ADMIN_URL: Joi.string()
    .pattern(/^mysql:\/\//)
    .allow('')
    .optional(),

  JWT_SECRET: Joi.when('NODE_ENV', {
    is: 'test',
    // oxlint-disable-next-line unicorn/no-thenable
    then: Joi.string().allow('').default(TEST_JWT_SECRET),
    otherwise: Joi.string().min(32).required(),
  }),
  JWT_EXPIRES_IN: Joi.string().default('8h'),

  INSTITUTE_JWT_SECRET: Joi.when('NODE_ENV', {
    is: 'test',
    // oxlint-disable-next-line unicorn/no-thenable
    then: Joi.string().allow('').default(TEST_INSTITUTE_JWT_SECRET),
    otherwise: Joi.string().min(32).required(),
  }),

  COOKIE_SECURE: Joi.boolean().truthy('true').falsy('false').default(false),
  COOKIE_NAME: Joi.string().default('rd_admin_token'),

  FRONTEND_ORIGINS: Joi.when('NODE_ENV', {
    is: 'test',
    // oxlint-disable-next-line unicorn/no-thenable
    then: Joi.string().default('http://localhost:3000'),
    otherwise: Joi.string().custom(validateFrontendOrigins).required(),
  }),
  TRUST_PROXY_HOPS: Joi.number().integer().min(0).default(0),

  SEED_ADMIN_EMAIL: Joi.string().allow('').optional(),
  SEED_ADMIN_NAME: Joi.string().allow('').optional(),
  SEED_ADMIN_PASSWORD: Joi.string().allow('').optional(),

  TURNSTILE_ENABLED: Joi.boolean().truthy('true').falsy('false').default(false),
  TURNSTILE_SECRET: Joi.string().allow('').optional(),
}).unknown(true);

/**
 * Validates the environment before the application bootstraps. Requirements
 * are relaxed only for `NODE_ENV=test` so the test suite can run without a
 * real database or production secret.
 */
export function validateEnv(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const { error, value } = envSchema.validate(config, {
    abortEarly: false,
    convert: true,
    allowUnknown: true,
  });

  if (error) {
    throw new Error(`Environment validation failed: ${error.message}`);
  }

  if (value.JWT_SECRET === value.INSTITUTE_JWT_SECRET) {
    throw new Error(
      'Environment validation failed: JWT_SECRET and INSTITUTE_JWT_SECRET must be different',
    );
  }

  return value as Record<string, unknown>;
}
