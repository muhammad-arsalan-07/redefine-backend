import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AdminModule } from './admin/admin.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CategoriesModule } from './categories/categories.module.js';
import { LocationsModule } from './locations/locations.module.js';
import { RATE_LIMITS } from './common/constants/rate-limits.js';
import { AppThrottlerGuard } from './common/guards/app-throttler.guard.js';
import { OriginGuard } from './common/guards/origin.guard.js';
import { configuration } from './config/configuration.js';
import { validateEnv } from './config/env.validation.js';
import { HealthModule } from './health/health.module.js';
import { InstituteApplicationsModule } from './institute-applications/institute-applications.module.js';
import { InstituteAuthModule } from './institute-auth/institute-auth.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ProgramsModule } from './programs/programs.module.js';
import { ContactModule } from './contact/contact.module.js';
import { TrainerApplicationsModule } from './trainer-applications/trainer-applications.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: '.env',
      load: [configuration],
      validate: validateEnv,
    }),
    PrismaModule,
    ThrottlerModule.forRoot([
      { name: 'default', ...RATE_LIMITS.default },
      { name: 'form', ...RATE_LIMITS.form },
      { name: 'login', ...RATE_LIMITS.login },
      { name: 'admin', ...RATE_LIMITS.admin },
      { name: 'upload', ...RATE_LIMITS.upload },
    ]),
    HealthModule,
    AdminModule,
    AuthModule,
    CategoriesModule,
    LocationsModule,
    TrainerApplicationsModule,
    InstituteApplicationsModule,
    InstituteAuthModule,
    ProgramsModule,
    ContactModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: OriginGuard,
    },
    {
      provide: APP_GUARD,
      useClass: AppThrottlerGuard,
    },
  ],
})
export class AppModule {}
