import { HttpStatus, type ArgumentsHost } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  AllExceptionsFilter,
  type ErrorEnvelope,
} from './all-exceptions.filter.js';

interface MockResponse {
  statusCode?: number;
  body?: ErrorEnvelope;
  status: (status: number) => MockResponse;
  json: (body: ErrorEnvelope) => MockResponse;
}

function createHost(): { host: ArgumentsHost; response: MockResponse } {
  const response: MockResponse = {
    statusCode: undefined,
    body: undefined,
    status(status: number) {
      this.statusCode = status;
      return this;
    },
    json(body: ErrorEnvelope) {
      this.body = body;
      return this;
    },
  };

  return {
    host: {
      switchToHttp: () => ({
        getResponse: () => response,
        getRequest: () => ({
          originalUrl: '/api/v1/programs',
          url: '/api/v1/programs',
        }),
      }),
    } as unknown as ArgumentsHost,
    response,
  };
}

function prismaError(code: string): Error {
  return Object.assign(new Error('constraint failed'), { code });
}

describe('AllExceptionsFilter — Prisma SQL errors', () => {
  const filter = new AllExceptionsFilter();

  it.each([
    ['P2002', HttpStatus.CONFLICT, 'A record with this value already exists'],
    ['P2025', HttpStatus.NOT_FOUND, 'Record not found'],
    ['P2003', HttpStatus.CONFLICT, 'Related record is in use'],
  ])('maps %s into the existing envelope', (code, status, message) => {
    const { host, response } = createHost();

    filter.catch(prismaError(code), host);

    expect(response.statusCode).toBe(status);
    expect(response.body).toMatchObject({
      success: false,
      statusCode: status,
      error: status === HttpStatus.NOT_FOUND ? 'Not Found' : 'Conflict',
      message,
      path: '/api/v1/programs',
    });
  });
});
