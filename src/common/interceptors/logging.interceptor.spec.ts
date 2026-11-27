import {
  Logger,
  type CallHandler,
  type ExecutionContext,
} from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { afterEach, vi } from 'vitest';
import { LoggingInterceptor } from './logging.interceptor.js';

function createContext(): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({
        method: 'GET',
        originalUrl: '/api/v1/health',
        url: '/api/v1/health',
      }),
      getResponse: () => ({ statusCode: 200 }),
    }),
  } as unknown as ExecutionContext;
}

describe('LoggingInterceptor', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('logs method, URL, status and duration only', async () => {
    const log = vi
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
    const interceptor = new LoggingInterceptor();
    const handler: CallHandler = { handle: () => of({ status: 'ok' }) };

    await lastValueFrom(interceptor.intercept(createContext(), handler));

    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(
      expect.stringMatching(/^GET \/api\/v1\/health 200 \d+ms$/),
    );
  });

  it('does not log request bodies or headers', async () => {
    const log = vi
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
    const interceptor = new LoggingInterceptor();
    const handler: CallHandler = {
      handle: () => of({ password: 'secret-token' }),
    };

    await lastValueFrom(interceptor.intercept(createContext(), handler));

    const logged = String(log.mock.calls[0]?.[0]);
    expect(logged).not.toContain('secret-token');
    expect(logged).not.toContain('password');
  });
});
