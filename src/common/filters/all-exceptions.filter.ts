import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ValidationErrorDetail } from '../pipes/validation-exception.factory.js';
import { resolvePrismaError } from '../utils/prisma-error.util.js';

export interface ErrorEnvelope {
  success: false;
  statusCode: number;
  error: string;
  message: string;
  details?: ValidationErrorDetail[];
  path: string;
  timestamp: string;
}

const STATUS_ERROR_NAMES: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'Bad Request',
  [HttpStatus.UNAUTHORIZED]: 'Unauthorized',
  [HttpStatus.FORBIDDEN]: 'Forbidden',
  [HttpStatus.NOT_FOUND]: 'Not Found',
  [HttpStatus.METHOD_NOT_ALLOWED]: 'Method Not Allowed',
  [HttpStatus.CONFLICT]: 'Conflict',
  [HttpStatus.UNPROCESSABLE_ENTITY]: 'Unprocessable Entity',
  [HttpStatus.TOO_MANY_REQUESTS]: 'Too Many Requests',
  [HttpStatus.INTERNAL_SERVER_ERROR]: 'Internal Server Error',
  [HttpStatus.SERVICE_UNAVAILABLE]: 'Service Unavailable',
};

interface ResolvedError {
  statusCode: number;
  error: string;
  message: string;
  details?: ValidationErrorDetail[];
}

/**
 * Wraps every unhandled exception in the error envelope from blueprint
 * section 7.1. Stack traces, database error text and other internals never
 * reach the client.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();

    if (response.headersSent) {
      return;
    }

    const resolved = this.resolve(exception);

    if (resolved.statusCode >= HttpStatus.INTERNAL_SERVER_ERROR) {
      const stack =
        exception instanceof Error
          ? (exception.stack ?? exception.message)
          : String(exception);
      this.logger.error(stack);
    }

    const body: ErrorEnvelope = {
      success: false,
      statusCode: resolved.statusCode,
      error: resolved.error,
      message: resolved.message,
      ...(resolved.details && resolved.details.length > 0
        ? { details: resolved.details }
        : {}),
      path: request.originalUrl ?? request.url,
      timestamp: new Date().toISOString(),
    };

    response.status(resolved.statusCode).json(body);
  }

  private resolve(exception: unknown): ResolvedError {
    const sqlError = resolvePrismaError(exception);
    if (sqlError) {
      return sqlError;
    }

    if (exception instanceof HttpException) {
      return this.resolveHttpException(exception);
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: 'Internal Server Error',
      message: 'Internal server error',
    };
  }

  private resolveHttpException(exception: HttpException): ResolvedError {
    const statusCode = exception.getStatus();
    const fallbackError = STATUS_ERROR_NAMES[statusCode] ?? 'Error';
    const payload = exception.getResponse();

    if (typeof payload === 'string') {
      return {
        statusCode,
        error: fallbackError,
        message: payload,
      };
    }

    const record = payload as Record<string, unknown>;
    const rawMessage = record.message;
    const rawDetails = record.details;

    const details = Array.isArray(rawDetails)
      ? (rawDetails as ValidationErrorDetail[])
      : undefined;

    let message: string;
    if (Array.isArray(rawMessage)) {
      message = 'Validation failed';
    } else if (typeof rawMessage === 'string') {
      message = rawMessage;
    } else {
      message = fallbackError;
    }

    const error =
      typeof record.error === 'string' ? record.error : fallbackError;

    return { statusCode, error, message, details };
  }
}
