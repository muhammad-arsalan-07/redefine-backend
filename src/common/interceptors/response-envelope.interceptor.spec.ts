import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { lastValueFrom, of } from 'rxjs';
import { ResponseEnvelopeInterceptor } from './response-envelope.interceptor.js';

const context = {
  getHandler: () => ({}),
  getClass: () => ({}),
} as unknown as ExecutionContext;

function callHandler(payload: unknown): CallHandler {
  return { handle: () => of(payload) };
}

describe('ResponseEnvelopeInterceptor', () => {
  const reflector = {
    getAllAndOverride: () => false,
  } as unknown as Reflector;
  const interceptor = new ResponseEnvelopeInterceptor(reflector);

  it('wraps plain payloads in a success envelope', async () => {
    const result = await lastValueFrom(
      interceptor.intercept(context, callHandler({ status: 'ok' })),
    );

    expect(result).toEqual({
      success: true,
      data: { status: 'ok' },
    });
  });

  it('unwraps paginated payloads into data and meta', async () => {
    const meta = { page: 1, limit: 10, total: 42, totalPages: 5 };
    const result = await lastValueFrom(
      interceptor.intercept(
        context,
        callHandler({ data: [{ id: '1' }], meta }),
      ),
    );

    expect(result).toEqual({
      success: true,
      data: [{ id: '1' }],
      meta,
    });
  });

  it('does not treat arbitrary objects with a meta key as paginated', async () => {
    const result = await lastValueFrom(
      interceptor.intercept(
        context,
        callHandler({ data: 'value', meta: 'not-an-object' }),
      ),
    );

    expect(result).toEqual({
      success: true,
      data: { data: 'value', meta: 'not-an-object' },
    });
  });
});
