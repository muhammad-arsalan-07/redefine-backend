export interface AppConfiguration {
  app: {
    nodeEnv: string;
    port: number;
    trustProxyHops: number;
  };
  cors: {
    origins: string[];
  };
  jwt: {
    secret: string;
    expiresIn: string;
  };
  instituteJwt: {
    secret: string;
  };
  cookie: {
    secure: boolean;
    name: string;
  };
  database: {
    url: string;
    pool: {
      connectionLimit: number;
      acquireTimeoutMs: number;
      idleTimeoutMs: number;
    };
  };
  seed: {
    adminEmail: string;
    adminName: string;
    adminPassword: string;
  };
  turnstile: {
    enabled: boolean;
    secret: string;
  };
}

function parseInteger(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function parseBoolean(value: string | undefined, fallback = false): boolean {
  if (value === undefined) {
    return fallback;
  }
  return value === 'true';
}

function parseOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

/**
 * Typed configuration factory. Environment variables have already been
 * validated by `validateEnv` when this runs, so the values here are safe to
 * consume directly.
 */
export function configuration(): AppConfiguration {
  return {
    app: {
      nodeEnv: process.env.NODE_ENV ?? 'development',
      port: parseInteger(process.env.PORT, 4000),
      trustProxyHops: parseInteger(process.env.TRUST_PROXY_HOPS, 0),
    },
    cors: {
      origins: parseOrigins(process.env.FRONTEND_ORIGINS),
    },
    jwt: {
      secret: process.env.JWT_SECRET ?? '',
      expiresIn: process.env.JWT_EXPIRES_IN ?? '8h',
    },
    instituteJwt: {
      secret: process.env.INSTITUTE_JWT_SECRET ?? '',
    },
    cookie: {
      secure: parseBoolean(process.env.COOKIE_SECURE),
      name: process.env.COOKIE_NAME ?? 'rd_admin_token',
    },
    database: {
      url: process.env.DATABASE_URL ?? '',
      pool: {
        connectionLimit: parseInteger(
          process.env.DATABASE_POOL_CONNECTION_LIMIT,
          5,
        ),
        acquireTimeoutMs: parseInteger(
          process.env.DATABASE_POOL_ACQUIRE_TIMEOUT_MS,
          10_000,
        ),
        idleTimeoutMs: parseInteger(
          process.env.DATABASE_POOL_IDLE_TIMEOUT_MS,
          60_000,
        ),
      },
    },
    seed: {
      adminEmail: process.env.SEED_ADMIN_EMAIL ?? '',
      adminName: process.env.SEED_ADMIN_NAME ?? '',
      adminPassword: process.env.SEED_ADMIN_PASSWORD ?? '',
    },
    turnstile: {
      enabled: parseBoolean(process.env.TURNSTILE_ENABLED),
      secret: process.env.TURNSTILE_SECRET ?? '',
    },
  };
}

export default configuration;
