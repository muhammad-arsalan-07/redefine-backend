import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  JwtService,
  type JwtSignOptions,
} from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { InstituteApplicationsModule } from '../institute-applications/institute-applications.module.js';
import { InstituteAuthController } from './institute-auth.controller.js';
import {
  DEFAULT_INSTITUTE_JWT_EXPIRES_IN,
  INSTITUTE_JWT_ALGORITHM,
  INSTITUTE_JWT_SERVICE,
} from './institute-auth.constants.js';
import { InstituteAuthService } from './institute-auth.service.js';
import { InstituteJwtAuthGuard } from './guards/institute-jwt-auth.guard.js';
import { InstituteJwtStrategy } from './strategies/institute-jwt.strategy.js';

@Module({
  imports: [InstituteApplicationsModule, PassportModule],
  controllers: [InstituteAuthController],
  providers: [
    InstituteAuthService,
    InstituteJwtStrategy,
    InstituteJwtAuthGuard,
    {
      provide: INSTITUTE_JWT_SERVICE,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): JwtService =>
        new JwtService({
          secret: configService.getOrThrow<string>('instituteJwt.secret'),
          signOptions: {
            algorithm: INSTITUTE_JWT_ALGORITHM,
            expiresIn: DEFAULT_INSTITUTE_JWT_EXPIRES_IN as JwtSignOptions['expiresIn'],
          },
        }),
    },
  ],
  exports: [InstituteJwtAuthGuard],
})
export class InstituteAuthModule {}
