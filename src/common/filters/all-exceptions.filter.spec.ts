import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Logger,
  UnprocessableEntityException,
  type ArgumentsHost,
} from '@nestjs/common';
import { afterEach, vi } from 'vitest';
import {
  AllExceptionsFilter,
  type ErrorEnvelope,
} from './all-exceptions.filter.js';

interface MockResponse {
  headersSent: boolean;
  statusCode?: number;
  body?: ErrorEnvelope;
  status: (statusCode: number) => MockResponse;
  json: (body: ErrorEnvelope) => MockResponse;
}

function createHost(url = '/api/v1/contact-messages'): {
  host: ArgumentsHost;
  response: MockResponse;
} {
  const response: MockResponse = {
    headersSent: false,
    status(statusCode: number) {
      this.statusCode = statusCode;
      return this;
    },
    json(body: ErrorEnvelope) {
      this.body = body;
      return this;
    },
  };

  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => ({ originalUrl: url, url }),
    }),
  } as unknown as ArgumentsHost;

  return { host, response };
}

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('wraps validation errors in the section 7.1 envelope', () => {
    const { host, response } = createHost();
    const exception = new UnprocessableEntityException({
      message: 'Validation failed',
      error: 'Unprocessable Entity',
      details: [
        { field: 'email', messages: ['email must be a valid email address'] },
      ],
    });

    filter.catch(exception, host);

    expect(response.statusCode).toBe(HttpStatus.UNPROCESSABLE_ENTITY);
    expect(response.body).toMatchObject({
      success: false,
      statusCode: 422,
      error: 'Unprocessable Entity',
      message: 'Validation failed',
      details: [
        { field: 'email', messages: ['email must be a valid email address'] },
      ],
      path: '/api/v1/contact-messages',
    });
    expect(response.body?.timestamp).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
    );
  });

  it('maps a built-in HTTP exception without leaking internals', () => {
    const { host, response } = createHost('/api/v1/missing');

    filter.catch(new BadRequestException('Invalid request'), host);

    expect(response.body).toMatchObject({
      success: false,
      statusCode: 400,
      error: 'Bad Request',
      message: 'Invalid request',
      path: '/api/v1/missing',
    });
    expect(response.body?.details).toBeUndefined();
  });

  it('returns a generic 500 response for unexpected errors', () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { host, response } = createHost();

    filter.catch(new Error('database connection string leaked here'), host);

    expect(response.body).toMatchObject({
      success: false,
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Internal server error',
    });
    expect(JSON.stringify(response.body)).not.toContain(
      'database connection string leaked here',
    );
  });

  it('maps SQL unique-constraint errors to 409', () => {
    const { host, response } = createHost();
    const duplicate = Object.assign(new Error('Unique constraint failed'), {
      code: 'P2002',
    });

    filter.catch(duplicate, host);

    expect(response.body).toMatchObject({
      success: false,
      statusCode: 409,
      error: 'Conflict',
      message: 'A record with this value already exists',
    });
  });

  it('maps SQL invalid-identifier errors to 400', () => {
    const { host, response } = createHost();
    const invalidId = Object.assign(new Error('Invalid input syntax'), {
      code: 'P2023',
    });

    filter.catch(invalidId, host);

    expect(response.body).toMatchObject({
      success: false,
      statusCode: 400,
      error: 'Bad Request',
      message: 'Invalid identifier',
    });
  });

  it('handles string HTTP exception payloads', () => {
    const { host, response } = createHost();
    const exception = new HttpException('Teapot', HttpStatus.I_AM_A_TEAPOT);

    filter.catch(exception, host);

    expect(response.body).toMatchObject({
      success: false,
      statusCode: 418,
      message: 'Teapot',
    });
  });
});
