import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { ResponseEnvelopeInterceptor } from './common/interceptors/response-envelope.interceptor.js';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor.js';
import { validationExceptionFactory } from './common/pipes/validation-exception.factory.js';

/**
 * Applies the global HTTP configuration shared by `main.ts` and the e2e test
 * bootstrap. Keeping this in one place ensures tests exercise the real
 * middleware, pipe, filter and interceptor stack.
 */
export function configureApp(app: NestExpressApplication): void {
  const configService = app.get(ConfigService);
  const origins = configService.getOrThrow<string[]>('cors.origins');
  const trustProxyHops = configService.getOrThrow<number>('app.trustProxyHops');

  app.setGlobalPrefix('api/v1');
  app.use(helmet());
  app.use(cookieParser());
  app.useBodyParser('json', { limit: '100kb' });
  app.enableCors({
    origin: origins,
    credentials: true,
  });
  app.set('trust proxy', trustProxyHops);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      stopAtFirstError: false,
      exceptionFactory: validationExceptionFactory,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(
    new LoggingInterceptor(),
    new ResponseEnvelopeInterceptor(app.get(Reflector)),
  );
}
