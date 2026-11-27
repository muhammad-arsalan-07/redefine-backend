import { pathToFileURL } from 'node:url';
import { hashPassword } from '../auth/password-policy.js';
import {
  createSqlClient,
  readEnv,
  redactSecrets,
  requireProductionConfirmation,
  validateAdminEmail,
  validatePassword,
} from './seed-utils.js';

export async function resetAdminPassword(): Promise<void> {
  const emailValue =
    readEnv('ADMIN_RESET_EMAIL') ?? readEnv('SEED_ADMIN_EMAIL');
  const passwordValue =
    readEnv('ADMIN_RESET_PASSWORD') ?? readEnv('SEED_ADMIN_PASSWORD');

  if (!emailValue) {
    throw new Error('ADMIN_RESET_EMAIL (or SEED_ADMIN_EMAIL) is required');
  }

  if (!passwordValue) {
    throw new Error(
      'ADMIN_RESET_PASSWORD (or SEED_ADMIN_PASSWORD) is required',
    );
  }

  const email = validateAdminEmail(emailValue);
  const password = validatePassword(passwordValue, 'ADMIN_RESET_PASSWORD');

  requireProductionConfirmation();

  const prisma = createSqlClient();

  try {
    const admin = await prisma.admin.findUnique({ where: { email } });

    if (!admin) {
      throw new Error(`No admin found for ${email}`);
    }

    await prisma.admin.update({
      where: { id: admin.id },
      data: {
        passwordHash: await hashPassword(password),
        tokenVersion: { increment: 1 },
        failedLoginAttempts: 0,
        lockUntil: null,
      },
    });

    console.log(
      `Reset password for ${email}. All existing sessions have been revoked.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  try {
    await resetAdminPassword();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error(`Password reset failed: ${redactSecrets(message)}`);
    process.exitCode = 1;
  }
}
