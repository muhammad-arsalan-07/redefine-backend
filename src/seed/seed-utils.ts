import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../generated/prisma/client.js';
import { EMAIL_REGEX } from '../common/constants/regex.js';
import {
  isStrongPassword,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '../auth/password-policy.js';

export function readEnv(name: string): string | undefined {
  const value = process.env[name];
  return value === undefined || value.length === 0 ? undefined : value;
}

export function requireEnv(name: string): string {
  const value = readEnv(name);

  if (!value) {
    throw new Error(`${name} is required`);
  }

  return value;
}

export function validateAdminEmail(email: string): string {
  const normalized = email.trim().toLowerCase();

  if (normalized.length > 254 || !EMAIL_REGEX.test(normalized)) {
    throw new Error('SEED_ADMIN_EMAIL must be a valid e-mail address');
  }

  return normalized;
}

export function validateAdminName(name: string): string {
  const trimmed = name.trim();

  if (trimmed.length < 2 || trimmed.length > 100) {
    throw new Error('SEED_ADMIN_NAME must be between 2 and 100 characters');
  }

  return trimmed;
}

export function validatePassword(
  password: string,
  variableName: string,
): string {
  if (!isStrongPassword(password)) {
    throw new Error(
      `${variableName} must be ${PASSWORD_MIN_LENGTH}-${PASSWORD_MAX_LENGTH} characters and contain at least 3 of: lowercase, uppercase, digit, symbol`,
    );
  }

  return password;
}

/** Creates a standalone SQL client for one-shot admin bootstrap scripts. */
export function createSqlClient(): PrismaClient {
  const url = requireEnv('DATABASE_URL').trim();
  const parsed = new URL(url);

  return new PrismaClient({
    adapter: new PrismaMariaDb({
      host: parsed.hostname,
      port: Number.parseInt(parsed.port || '3306', 10),
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database: decodeURIComponent(parsed.pathname.slice(1)),
      connectionLimit: 1,
      acquireTimeout: 10_000,
      allowPublicKeyRetrieval: true,
      timezone: 'Z',
    }),
  });
}

/**
 * Production bootstrap must name the exact target database. The flag is a
 * deliberate safety step and never contains credentials.
 */
export function requireProductionConfirmation(): void {
  if ((process.env.NODE_ENV ?? '').trim() !== 'production') {
    return;
  }

  const database = decodeURIComponent(
    new URL(requireEnv('DATABASE_URL')).pathname.slice(1),
  );
  const requiredFlag = `--confirm-database=${database}`;

  if (!process.argv.includes(requiredFlag)) {
    throw new Error(`Production requires the explicit flag ${requiredFlag}`);
  }
}

/** Removes configured secrets from an error message before it is printed. */
export function redactSecrets(message: string): string {
  let redacted = message;

  for (const name of [
    'DATABASE_URL',
    'SEED_ADMIN_PASSWORD',
    'ADMIN_RESET_PASSWORD',
  ]) {
    const value = process.env[name];

    if (value) {
      redacted = redacted.replaceAll(value, '[redacted]');
    }
  }

  return redacted;
}
