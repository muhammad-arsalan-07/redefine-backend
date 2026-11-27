import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { configureApp } from '../../src/app.setup.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import {
  createSqlTestDatabase,
  sqlAdminTargets,
  type SqlTestDatabase,
} from './sql-test-db.js';
import { SQL_ADMIN_MODEL, SqlAdminTestModel } from './sql-admin-model.js';
import { SQL_CONTACT_MODEL, SqlContactTestModel } from './sql-contact-model.js';
import {
  SQL_INSTITUTE_MODEL,
  SqlInstituteTestModel,
} from './sql-institute-model.js';
import {
  SQL_CATEGORY_MODEL,
  SQL_LOCATION_MODEL,
  SqlCategoryTestModel,
  SqlLocationTestModel,
} from './sql-reference-model.js';
import {
  SQL_TRAINER_MODEL,
  SqlTrainerTestModel,
} from './sql-trainer-model.js';
import {
  SQL_PROGRAM_MODEL,
  SqlProgramTestModel,
} from './sql-program-model.js';
import { TestInstituteGuardController } from './test-institute-guard.controller.js';
import { TestThrottleController } from './test-throttle.controller.js';
import { TestValidationController } from './test-validation.controller.js';

const testDatabases = new WeakMap<NestExpressApplication, SqlTestDatabase>();

/**
 * Boots the real application module with test-only controllers and applies the
 * same global HTTP configuration used by `main.ts`.
 *
 * A uniquely named SQL test database is created and migrated for every app so
 * admins are SQL-backed without ever touching a non-test database.
 */
export async function createTestApp(): Promise<NestExpressApplication> {
  const target = sqlAdminTargets()[0]!;
  const database = await createSqlTestDatabase(target.url, target.label);
  process.env.DATABASE_URL = database.url;

  const { AppModule } = await import('../../src/app.module.js');
  const { InstituteAuthModule } = await import(
    '../../src/institute-auth/institute-auth.module.js'
  );

  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule, InstituteAuthModule],
    controllers: [
      TestValidationController,
      TestThrottleController,
      TestInstituteGuardController,
    ],
    providers: [
      {
        provide: SQL_ADMIN_MODEL,
        useFactory: (prisma: PrismaService) => new SqlAdminTestModel(prisma),
        inject: [PrismaService],
      },
      {
        provide: SQL_TRAINER_MODEL,
        useFactory: (prisma: PrismaService) => new SqlTrainerTestModel(prisma),
        inject: [PrismaService],
      },
      {
        provide: SQL_CONTACT_MODEL,
        useFactory: (prisma: PrismaService) => new SqlContactTestModel(prisma),
        inject: [PrismaService],
      },
      {
        provide: SQL_CATEGORY_MODEL,
        useFactory: (prisma: PrismaService) => new SqlCategoryTestModel(prisma),
        inject: [PrismaService],
      },
      {
        provide: SQL_LOCATION_MODEL,
        useFactory: (prisma: PrismaService) => new SqlLocationTestModel(prisma),
        inject: [PrismaService],
      },
      {
        provide: SQL_PROGRAM_MODEL,
        useFactory: (prisma: PrismaService) => new SqlProgramTestModel(prisma),
        inject: [PrismaService],
      },
      {
        provide: SQL_INSTITUTE_MODEL,
        useFactory: (prisma: PrismaService) =>
          new SqlInstituteTestModel(prisma),
        inject: [PrismaService],
      },
    ],
  }).compile();

  const app = moduleFixture.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  testDatabases.set(app, database);

  return app;
}

/** Closes the app and drops only its generated SQL test database. */
export async function closeTestApp(
  app: NestExpressApplication | undefined,
): Promise<void> {
  if (!app) {
    return;
  }

  await app.close();
  const database = testDatabases.get(app);

  if (database) {
    await database.cleanup();
    testDatabases.delete(app);
  }
}
