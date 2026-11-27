import {
  Injectable,
  Logger,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { finalize, type Observable } from 'rxjs';
import type { Request, Response } from 'express';

/**
 * Logs only the HTTP method, URL, response status and duration. Request
 * bodies, passwords, tokens and headers are intentionally never logged.
 */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger(LoggingInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request =
      http.getRequest<Pick<Request, 'method' | 'originalUrl' | 'url'>>();
    const response = http.getResponse<Pick<Response, 'statusCode'>>();
    const startedAt = Date.now();
    const method = request.method;
    const url = request.originalUrl ?? request.url;

    return next.handle().pipe(
      finalize(() => {
        const duration = Date.now() - startedAt;
        this.logger.log(
          `${method} ${url} ${response.statusCode} ${duration}ms`,
        );
      }),
    );
  }
}
