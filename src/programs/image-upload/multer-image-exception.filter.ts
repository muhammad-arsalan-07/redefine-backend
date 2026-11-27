import {
  ArgumentsHost,
  Catch,
  HttpStatus,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { MulterError } from 'multer';

@Catch(MulterError)
export class MulterImageExceptionFilter implements ExceptionFilter {
  catch(exception: MulterError, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    if (response.headersSent) return;

    const tooLarge = exception.code === 'LIMIT_FILE_SIZE';
    const statusCode = tooLarge
      ? HttpStatus.PAYLOAD_TOO_LARGE
      : HttpStatus.BAD_REQUEST;
    const message = tooLarge
      ? 'Image must be 5 MB or smaller'
      : exception.message || 'Invalid image upload';

    response.status(statusCode).json({
      success: false,
      statusCode,
      error: tooLarge ? 'Payload Too Large' : 'Bad Request',
      message: 'Validation failed',
      details: [{ field: 'image', messages: [message] }],
      path: request.originalUrl ?? request.url,
      timestamp: new Date().toISOString(),
    });
  }
}
