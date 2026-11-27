import { pathToFileURL } from 'node:url';
import { hashPassword } from '../auth/password-policy.js';
import {
  createSqlClient,
  readEnv,
  redactSecrets,
  requireEnv,
  requireProductionConfirmation,
  validateAdminEmail,
  validateAdminName,
  validatePassword,
} from './seed-utils.js';

export async function seedAdmin(): Promise<void> {
  const email = validateAdminEmail(requireEnv('SEED_ADMIN_EMAIL'));
  const name = validateAdminName(requireEnv('SEED_ADMIN_NAME'));
  const password = validatePassword(
    readEnv('SEED_ADMIN_PASSWORD') ?? '',
    'SEED_ADMIN_PASSWORD',
  );

  requireProductionConfirmation();

  const prisma = createSqlClient();

  try {
    const existing = await prisma.admin.findUnique({ where: { email } });

    if (existing) {
      console.log(`Admin ${email} already exists; no changes made.`);
      return;
    }

    const passwordHash = await hashPassword(password);

    try {
      await prisma.admin.create({ data: { email, name, passwordHash } });
      console.log(`Created admin ${email}.`);
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        console.log(`Admin ${email} already exists; no changes made.`);
        return;
      }

      throw error;
    }
  } finally {
    await prisma.$disconnect();
  }
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  try {
    await seedAdmin();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error(`Seed failed: ${redactSecrets(message)}`);
    process.exitCode = 1;
  }
}
